// SERVER ONLY. The daily AI scheme bot ("human-in-the-loop").
//
// What it does, once a day (Vercel Cron) or when the admin clicks "Find new schemes now":
//   1. Finds possible new schemes. Two ways (choose with BOT_SOURCE in .env.local):
//      - "feeds"  (default, FREE): reads official RSS feeds (PIB press releases), picks the posts that
//                 announce a new or changed scheme, opens each official page, and lets Gemini fill our
//                 scheme format from that page. No Google Search needed, works on the free Gemini key.
//      - "search" (needs billing on the Gemini key): Gemini + Google Search over .gov.in / .nic.in sites.
//   2. Cleans every answer into our scheme format (same code as "Fill with AI").
//   3. Skips schemes we already have (same duplicate check as the admin form) and ones the admin
//      already approved or rejected before.
//   4. Saves the rest in Firestore "schemeSuggestions" with status "pending".
//   5. Writes a short report in "botRuns".
// Nothing goes live here. A scheme is shown to users only after the admin presses Approve.

import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebase-admin";
import { RULES_SPEC, SCHEME_SHAPE, callGemini, extractPrompt, normalise, parseJson } from "./gemini-scheme";
import { findDuplicate } from "@/components/admin/scheme-utils";
import { mergeSchemes } from "@/lib/scheme-source";
import { SCHEME_CATEGORIES, STATES } from "@/lib/options";
import { htmlToText, isBotAllowedUrl, isOfficialUrl, parseRss } from "./feed-utils.js";

export { isOfficialUrl };

const SCHEME_CATEGORIES_SET = new Set(SCHEME_CATEGORIES);
const MAX_NEW = 3;
const TIME_BUDGET = 48000; // stop opening new pages after ~48 s, so a run never hits Vercel's 60 s limit // at most 3 suggestions per run, so the admin can review them quickly
const DAYS = 7;

// PIB (Press Information Bureau, Govt of India) press releases.
// PIB sometimes redirects the English feed to Hindi, so both languages are handled below.
const DEFAULT_FEEDS = ["https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3"];

// Only these words in a title make a post worth a closer look
const SCHEME_WORDS = /(yojana|yojna|scheme|abhiyan|mission|scholarship|pension|subsidy|welfare|beneficiar|insurance|loan|stipend|assistance|launch|योजना|स्कीम|अभियान|मिशन|छात्रवृत्ति|पेंशन|सब्सिडी|लाभार्थ|बीमा|ऋण|सहायता)/i;

const today = () => new Date().toISOString().slice(0, 10);
const linkId = (url) => createHash("sha1").update(url).digest("hex").slice(0, 24);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        // A normal browser User-Agent: the PIB site refuses requests that look like bots
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Accept-Language": "en-IN,en;q=0.9",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(res.url || url).hostname}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function loadKnown(db) {
  const [schemesSnap, suggSnap] = await Promise.all([db.collection("schemes").get(), db.collection("schemeSuggestions").get()]);
  const schemes = mergeSchemes(schemesSnap.docs.map((d) => ({ id: d.id, ...d.data() })), { includeHidden: true });
  const suggestions = suggSnap.docs.map((d) => ({ id: d.id, name: d.data().scheme?.name || "", status: d.data().status }));
  return { schemes, suggestions };
}

// ---------- Way 1: official RSS feeds (free) ----------
async function candidatesFromFeeds(db, report) {
  const started = Date.now();
  const feeds = (process.env.BOT_FEEDS || DEFAULT_FEEDS.join(",")).split(",").map((s) => s.trim()).filter(Boolean);
  const since = Date.now() - DAYS * 86400000;
  let posts = [];
  for (const url of feeds) {
    try {
      posts.push(...parseRss(await fetchText(url)));
    } catch (err) {
      const why = err.name === "AbortError" ? "the site took too long to answer" : `${err.message}${err.cause?.code ? ` (${err.cause.code})` : ""}`;
      report.skipped.push({ name: url, reason: `Could not read feed: ${why}` });
    }
  }
  if (!posts.length) {
    const why = report.skipped.map((x) => x.reason).join(" | ") || "the feed had no items";
    throw new Error(`Could not read any official feed. Reason: ${why}`);
  }

  // recent + looks like a scheme + official link + not looked at before
  posts = posts.filter((p) => {
    const t = Date.parse(p.date);
    return (Number.isNaN(t) || t >= since) && SCHEME_WORDS.test(p.title) && isOfficialUrl(p.link);
  });
  const seenRefs = posts.map((p) => db.collection("botSeenLinks").doc(linkId(p.link)));
  const seen = seenRefs.length ? await db.getAll(...seenRefs) : [];
  posts = posts.filter((_, i) => !seen[i]?.exists).slice(0, 12);
  report.checkedPosts = posts.length;
  if (!posts.length) return [];

  const model = process.env.GEMINI_MODEL || undefined; // plain model, no search needed
  // Gemini call 1: which titles announce a NEW or CHANGED scheme for citizens?
  const { text } = await callGemini(
    {
      contents: [{ role: "user", parts: [{ text:
`These are official Government of India press release titles (English or Hindi) from the last ${DAYS} days.
Pick at most ${MAX_NEW} that announce a NEW welfare scheme for citizens, or a CHANGE to an existing scheme's
benefits or eligibility (amount, age, income limit, last date). Skip meetings, visits, speeches, statistics and events.
Return ONLY JSON: {"picks":[{"i": <number>, "whatIsNew": "1 short sentence in simple English"}]}

${posts.map((p, i) => `${i}. ${p.title}`).join("\n")}` }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    },
    { model, timeoutMs: 15000, deadlineMs: 20000 },
  );
  let picks = [];
  try {
    picks = (parseJson(text).picks || []).filter((p) => Number.isInteger(p.i) && posts[p.i]).slice(0, MAX_NEW);
  } catch {
    picks = [];
  }

  // Remember every post we looked at, so tomorrow's run does not check them again
  const batch = db.batch();
  posts.forEach((p) => batch.set(db.collection("botSeenLinks").doc(linkId(p.link)), { link: p.link, title: p.title, at: FieldValue.serverTimestamp() }));
  await batch.commit();

  // Open the picked official pages at the same time, then let Gemini fill our scheme format
  const pickedPosts = picks.map((p) => posts[p.i]);
  const pages = await Promise.allSettled(pickedPosts.map((post) => fetchText(post.link, 9000)));
  const out = [];
  for (let k = 0; k < pickedPosts.length; k++) {
    const post = pickedPosts[k];
    if (Date.now() - started > TIME_BUDGET) {
      report.skipped.push({ name: post.title, reason: "Time limit reached, will try next run" });
      continue;
    }
    try {
      if (pages[k].status === "rejected") throw pages[k].reason;
      const pageText = htmlToText(pages[k].value);
      if (pageText.length < 300) throw new Error("page too short");
      const { text: answer } = await callGemini(
        { contents: [{ role: "user", parts: [{ text: extractPrompt(`${post.title}\n\n${pageText}`) + "\n\nWrite every text field in simple English, even if the source is in Hindi." }] }], generationConfig: { temperature: 0.1, responseMimeType: "application/json" } },
        { model, timeoutMs: 15000, deadlineMs: Math.max(5000, TIME_BUDGET - (Date.now() - started)) },
      );
      const raw = parseJson(answer);
      if (!raw?.name) {
        report.skipped.push({ name: post.title, reason: "Not about a citizen scheme" });
        continue;
      }
      if (!isOfficialUrl(raw.officialLink)) raw.officialLink = post.link; // the PIB page itself is official
      out.push({ raw, sourceUrl: post.link, whatIsNew: picks[k].whatIsNew || post.title });
    } catch (err) {
      const why = err?.busy ? "AI was busy, will try next run" : err?.name === "AbortError" ? "page took too long to open" : `Could not read the page (${err?.message})`;
      report.skipped.push({ name: post.title, reason: why });
    }
  }
  return out;
}

// ---------- Way 2: Gemini + Google Search (needs billing) ----------
async function candidatesFromSearch(knownNames) {
  const states = (process.env.BOT_STATES || "Maharashtra").split(",").map((s) => s.trim()).filter(Boolean);
  const { text, grounding } = await callGemini({
    contents: [{ role: "user", parts: [{ text:
`You are helping an Indian government-scheme website stay up to date.
Use Google Search to find Indian government welfare schemes that were LAUNCHED, ANNOUNCED or had their rules CHANGED in the last ${DAYS} days (today is ${today()}).
Look for: central government schemes, and state schemes of: ${states.join(", ")}.

Strict rules:
- Use ONLY official sources: websites ending in .gov.in or .nic.in (ministries, PIB pib.gov.in, myscheme.gov.in, state portals).
- "officialLink" MUST be an official .gov.in or .nic.in page about that scheme. If you can't find one, skip the scheme.
- Do NOT invent amounts, dates or rules. If a rule is not clearly written in the source, leave it out of "rules" and put it in "checkAlso".
- Skip schemes that are closed, and skip these schemes we ALREADY have: ${knownNames.join("; ")}.
- Return at most ${MAX_NEW} schemes. If you find nothing new, return an empty list.

Return ONLY this JSON, nothing else:
{ "schemes": [ ${SCHEME_SHAPE.replace(/\n}$/, ',\n  "sourceUrl": "the official page where you read this",\n  "whatIsNew": "1 sentence: what was announced or changed, and when"\n}')} ] }

${RULES_SPEC}` }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.1 },
  });
  let raw = [];
  try {
    raw = parseJson(text).schemes || [];
  } catch {
    raw = [];
  }
  const sources = (grounding?.groundingChunks || []).map((c) => c.web).filter((w) => w?.uri).map((w) => ({ title: w.title || w.uri, uri: w.uri })).slice(0, 10);
  return raw.map((r) => ({ raw: r, sourceUrl: r.sourceUrl, whatIsNew: r.whatIsNew, sources }));
}


// ---------- Way 3: schemes that already run but are MISSING from our website (free) ----------
// Gemini only names schemes + their official page. Every detail is then read from that official page,
// so nothing comes from the AI's memory. If the page doesn't open, the scheme is skipped.
async function candidatesMissing(db, report, { category, state, existing, knownNames }) {
  const started = Date.now();
  const model = process.env.GEMINI_MODEL || undefined;
  const where = state ? `state schemes of ${state} (run by the ${state} government)` : "central government schemes (run by Government of India ministries)";
  const { text } = await callGemini(
    {
      contents: [{ role: "user", parts: [{ text:
`List up to 8 CURRENTLY RUNNING Indian government welfare schemes in the category "${category}" that are ${where}.
Only list schemes you are sure exist today and are open to citizens. Skip closed, merged or renamed schemes.
Do NOT list any of these, we already have them: ${knownNames.join("; ")}.
For each one give the official web page that describes it: it MUST be on a .gov.in or .nic.in website of the ministry, department or state portal. Do NOT give myscheme.gov.in links.
Return ONLY JSON: {"schemes":[{"name":"official scheme name","officialLink":"https://...gov.in/...","why":"1 short sentence: who it helps"}]}` }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    },
    { model, timeoutMs: 15000, deadlineMs: 20000 },
  );
  let list = [];
  try {
    list = parseJson(text).schemes || [];
  } catch {
    list = [];
  }

  // Drop names we already have BEFORE opening any page (saves time and free requests)
  const fresh = [];
  for (const item of list) {
    const name = String(item?.name || "").trim();
    if (!name) continue;
    if (!isBotAllowedUrl(item.officialLink)) {
      report.skipped.push({ name, reason: /myscheme/i.test(item.officialLink || "") ? "Only a myScheme link (bots may not read myScheme)" : "No official .gov.in / .nic.in link" });
      continue;
    }
    const dup = findDuplicate("", name, existing, null);
    if (dup?.type === "exact") {
      report.skipped.push({ name, reason: dup.scheme.status ? `already ${dup.scheme.status} in AI suggestions` : "already on the website" });
      continue;
    }
    fresh.push(item);
  }
  report.checkedPosts = fresh.length;

  // Open up to 5 official pages AT THE SAME TIME (much faster than one by one)
  const pages = await Promise.allSettled(fresh.slice(0, 5).map((item) => fetchText(item.officialLink, 9000)));
  const out = [];
  for (let i = 0; i < pages.length && out.length < MAX_NEW; i++) {
    const item = fresh[i];
    if (Date.now() - started > TIME_BUDGET) {
      report.skipped.push({ name: item.name, reason: "Time limit reached, will try next run" });
      continue;
    }
    if (pages[i].status === "rejected") {
      const err = pages[i].reason;
      report.skipped.push({ name: item.name, reason: err?.name === "AbortError" ? "Official page took too long to open" : `Official page did not open (${err?.message})` });
      continue;
    }
    try {
      const pageText = htmlToText(pages[i].value);
      if (pageText.length < 300) throw new Error("page has too little text");
      const { text: answer } = await callGemini(
        { contents: [{ role: "user", parts: [{ text: extractPrompt(`Scheme: ${item.name}\n\n${pageText}`) + "\n\nWrite every text field in simple English." }] }], generationConfig: { temperature: 0.1, responseMimeType: "application/json" } },
        { model, timeoutMs: 15000, deadlineMs: Math.max(5000, TIME_BUDGET - (Date.now() - started)) },
      );
      const raw = parseJson(answer);
      if (!raw?.name) {
        report.skipped.push({ name: item.name, reason: "Official page did not describe this scheme" });
        continue;
      }
      if (!isOfficialUrl(raw.officialLink)) raw.officialLink = item.officialLink;
      if (!SCHEME_CATEGORIES_SET.has(raw.category)) raw.category = category;
      if (state) {
        raw.level = "state";
        raw.state = state;
      }
      out.push({ raw, sourceUrl: item.officialLink, whatIsNew: `Missing from our website: ${item.why || item.name}`, kind: "missing" });
    } catch (err) {
      report.skipped.push({ name: item.name, reason: err.busy ? "AI was busy, will try next run" : `Could not read the page (${err.message})` });
    }
  }
  return out;
}

/**
 * Runs the bot once.
 * task "news"    = new or changed schemes from official announcements
 * task "missing" = schemes that already run but are not on our website (one category at a time)
 * task "auto"    = the daily cron: news on even days, missing schemes on odd days (category changes every time)
 * @param {{ trigger?: "cron" | "admin", by?: string, task?: "news" | "missing" | "auto", category?: string, state?: string }} opts
 */
export async function runSchemeBot({ trigger = "cron", by = "", task = "auto", category = "", state = "" } = {}) {
  const db = adminDb();
  const runRef = db.collection("botRuns").doc();
  const day = Math.floor(Date.now() / 86400000);
  if (task === "auto") task = day % 2 === 0 ? "news" : "missing";
  if (task === "missing") {
    const states = (process.env.BOT_STATES || "Maharashtra").split(",").map((x) => x.trim()).filter((x) => STATES.includes(x));
    if (!SCHEME_CATEGORIES_SET.has(category)) category = SCHEME_CATEGORIES[Math.floor(day / 2) % SCHEME_CATEGORIES.length];
    if (trigger === "cron") state = [""].concat(states)[Math.floor(day / 2 / SCHEME_CATEGORIES.length) % (states.length + 1)] || "";
    if (state && !STATES.includes(state)) state = "";
  }
  const mode = task === "missing" ? "missing" : process.env.BOT_SOURCE === "search" ? "search" : "feeds";
  const report = { trigger, by, task, mode, category: task === "missing" ? category : null, state: task === "missing" ? state || "Central" : null, found: 0, added: 0, addedNames: [], skipped: [], error: null };

  try {
    const { schemes, suggestions } = await loadKnown(db);
    const knownNames = [...new Set([...schemes.map((s) => s.name), ...suggestions.map((s) => s.name)])].filter(Boolean).slice(0, 250);

    const existing = [...schemes, ...suggestions];
    const candidates =
      mode === "missing"
        ? await candidatesMissing(db, report, { category, state, existing, knownNames })
        : mode === "search"
          ? await candidatesFromSearch(knownNames)
          : await candidatesFromFeeds(db, report);
    report.found = candidates.length;

    for (const c of candidates) {
      if (report.added >= MAX_NEW) break;
      const scheme = normalise(c.raw);
      const name = scheme?.name || c.raw?.name || "(no name)";
      if (!scheme) {
        report.skipped.push({ name, reason: "AI answer was incomplete" });
        continue;
      }
      if (!isOfficialUrl(scheme.officialLink)) {
        report.skipped.push({ name, reason: "No official .gov.in / .nic.in link" });
        continue;
      }
      const dup = findDuplicate(scheme.id, scheme.name, existing, null);
      if (dup?.type === "exact") {
        report.skipped.push({ name, reason: dup.scheme.status ? `already ${dup.scheme.status} in AI suggestions` : "already on the website" });
        continue;
      }
      const ref = db.collection("schemeSuggestions").doc(scheme.id);
      if ((await ref.get()).exists) {
        report.skipped.push({ name, reason: "already suggested before" });
        continue;
      }
      await ref.set({
        status: "pending",
        scheme,
        whatIsNew: String(c.whatIsNew || "").trim().slice(0, 300),
        sourceUrl: isOfficialUrl(c.sourceUrl) ? c.sourceUrl : scheme.officialLink,
        sources: c.sources || [],
        similarTo: dup?.type === "similar" ? { id: dup.scheme.id, name: dup.scheme.name } : null,
        kind: c.kind || "news",
        trigger,
        mode,
        runId: runRef.id,
        foundAt: FieldValue.serverTimestamp(),
      });
      existing.push({ id: scheme.id, name: scheme.name, status: "pending" });
      report.added += 1;
      report.addedNames.push(scheme.name);
    }
  } catch (err) {
    console.error("Scheme bot error:", err.message);
    const msg = String(err.message || "").toLowerCase();
    report.error =
      mode === "search" && /search|ground|billing|quota|exhausted|not (available|supported)/.test(msg)
        ? `Google Search through Gemini is not available for this API key (it needs billing). Set BOT_SOURCE=feeds to use the free official-feed mode. Details: ${err.message}`
        : err.busy
          ? "The AI is busy right now (high demand on the free Gemini key). Nothing was lost; please try again in a few minutes."
          : /quota|exhausted|rate/.test(msg)
          ? `Gemini free-tier limit reached for today. The bot will try again tomorrow. Details: ${err.message}`
          : err.message;
  }

  await runRef.set({ ...report, at: FieldValue.serverTimestamp() });
  return { ...report, at: new Date().toISOString() };
}
