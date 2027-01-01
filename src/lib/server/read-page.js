// SERVER ONLY. Reads ONE official scheme page (a web page or a PDF) and turns it into our scheme format.
//
// Why this file exists: the old bot opened government pages itself, and that often failed:
//   - many .gov.in pages build their text with JavaScript, so our server got an almost empty page
//   - many scheme details are only in PDF guidelines, which the old code could not read
//   - some government sites are slow, block cloud servers, or have broken HTTPS certificates
// So now we try two ways, one after the other:
//   1. Gemini "URL context" tool: Google opens the page (or PDF) for us and Gemini reads it.
//   2. If that fails: our server opens the page itself. HTML -> plain text, PDF -> sent to Gemini as a file.
// Either way, every detail comes from the official page, never from the AI's memory.

import { callGemini, extractInstructions, extractPrompt, parseJson } from "./gemini-scheme.js";
import { htmlToText, isBotAllowedUrl, isOfficialUrl } from "./feed-utils.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const MAX_PDF_BYTES = 12 * 1024 * 1024; // bigger PDFs are skipped (too slow to send)

/** An error with a short, simple reason the admin can read. */
export function readError(reason, extra = {}) {
  return Object.assign(new Error(reason), { reason, ...extra });
}

function niceFetchError(err, url) {
  let host = url;
  try {
    host = new URL(url).hostname;
  } catch {}
  if (err?.name === "AbortError") return `${host} took too long to answer`;
  const code = err?.cause?.code || "";
  if (/CERT|SSL|TLS|SIGNATURE/i.test(code)) return `${host} has a broken HTTPS certificate`;
  if (/ENOTFOUND|EAI_AGAIN/i.test(code)) return `${host} does not exist (wrong link?)`;
  if (/ECONNREFUSED|ECONNRESET|ETIMEDOUT|UND_ERR/i.test(code)) return `${host} refused the connection`;
  return err?.message || "could not open the page";
}

/** Opens a page ourselves. Returns { kind: "html", text } or { kind: "pdf", base64 }. */
export async function fetchPage(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      cache: "no-store",
      headers: { "User-Agent": UA, "Accept-Language": "en-IN,en;q=0.9", Accept: "text/html,application/pdf,application/xhtml+xml,*/*;q=0.8" },
    });
    if (res.url && res.url !== url && !isOfficialUrl(res.url)) throw readError("The official link redirects to a non-government website");
    if (res.status === 404 || res.status === 410) throw readError("Official page not found (404). The link may be old – paste the correct link.");
    if (!res.ok) throw readError(`Official site answered with error ${res.status}`);
    const type = res.headers.get("content-type") || "";
    const buf = Buffer.from(await res.arrayBuffer());
    const isPdf = /pdf/i.test(type) || buf.subarray(0, 5).toString("latin1") === "%PDF-";
    if (isPdf) {
      if (buf.length > MAX_PDF_BYTES) throw readError("The PDF is too big to read (over 12 MB)");
      return { kind: "pdf", base64: buf.toString("base64") };
    }
    return { kind: "html", text: htmlToText(buf.toString("utf8")) };
  } catch (err) {
    if (err.reason) throw err;
    throw readError(niceFetchError(err, url));
  } finally {
    clearTimeout(timer);
  }
}

function pickJson(text, hint) {
  let raw;
  try {
    raw = parseJson(text || "");
  } catch {
    throw readError("The AI answer could not be read");
  }
  if (!raw?.name) throw readError(hint ? `The page did not describe "${hint}"` : "The page does not describe a scheme for citizens", { notScheme: true });
  return raw;
}

/** Way 1: Google opens the URL for Gemini (works for JavaScript pages and PDFs too). */
async function readViaUrlContext(url, hint, deadlineMs) {
  const { text, urlMeta } = await callGemini(
    {
      contents: [{ role: "user", parts: [{ text:
`Open and read this official page: ${url}
${hint ? `It should be about the scheme: "${hint}".\n` : ""}
${extractInstructions("that page")}` }] }],
      tools: [{ url_context: {} }],
      // no responseMimeType here: some models refuse JSON mode together with tools
      generationConfig: { temperature: 0.1 },
    },
    { timeoutMs: Math.min(30000, deadlineMs), deadlineMs, tries: 2 },
  );
  const list = urlMeta?.urlMetadata || urlMeta?.url_metadata || [];
  const opened = list.some((m) => /SUCCESS/i.test(m.urlRetrievalStatus || m.url_retrieval_status || ""));
  // If Google could not open the page, we don't trust the answer (it could come from memory)
  if (!opened) throw readError(list.length ? `Google could not open the page (${list.map((m) => m.urlRetrievalStatus || m.url_retrieval_status).join(", ")})` : "Google did not open the page");
  return pickJson(text, hint);
}

/** Sends a PDF (base64) to Gemini and returns the scheme JSON. Used by the bot and by "Add from PDF". */
export async function extractFromPdf(base64, hint = "", deadlineMs = 40000) {
  const { text } = await callGemini(
    {
      contents: [{ role: "user", parts: [
        { inline_data: { mime_type: "application/pdf", data: base64 } },
        { text: `${hint ? `This PDF should be about the scheme: "${hint}".\n` : ""}${extractInstructions("the attached official PDF")}` },
      ] }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
    },
    { timeoutMs: Math.min(35000, deadlineMs), deadlineMs, tries: 2 },
  );
  return pickJson(text, hint);
}

/** Way 2: our own server opens the page. */
async function readDirect(url, hint, deadlineMs) {
  const started = Date.now();
  const page = await fetchPage(url, Math.min(10000, Math.max(3000, deadlineMs - 8000)));
  const left = deadlineMs - (Date.now() - started);
  if (left < 5000) throw readError("Time limit reached, try again");
  if (page.kind === "pdf") return extractFromPdf(page.base64, hint, left);
  if (page.text.length < 300) throw readError("The page has almost no text (it is probably built with JavaScript). Paste the scheme's PDF or text instead.");
  const { text } = await callGemini(
    {
      contents: [{ role: "user", parts: [{ text: extractPrompt(`${hint ? `Scheme: ${hint}\n\n` : ""}${page.text}`) }] }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
    },
    { timeoutMs: Math.min(20000, left), deadlineMs: left },
  );
  return pickJson(text, hint);
}

/**
 * Reads one official page with both ways. Returns { raw, via }.
 * Throws an error with a simple `reason` if both ways fail.
 * @param {string} url  must be a .gov.in / .nic.in page (not myScheme)
 * @param {{ hint?: string, deadlineMs?: number, useUrlContext?: boolean }} opts
 */
export async function readOfficialPage(url, { hint = "", deadlineMs = 45000, useUrlContext = process.env.BOT_URL_CONTEXT !== "off" } = {}) {
  if (!isBotAllowedUrl(url)) {
    throw readError(/myscheme/i.test(String(url)) ? "myScheme pages may not be read by bots. Give the ministry's own page." : "Not an official .gov.in / .nic.in link");
  }
  const started = Date.now();
  const left = () => deadlineMs - (Date.now() - started);
  const reasons = [];

  if (useUrlContext) {
    try {
      return { raw: await readViaUrlContext(url, hint, Math.min(28000, Math.round(left() * 0.6))), via: "google" };
    } catch (err) {
      if (err.notScheme) throw err; // Google read it fine, it's just not a scheme page
      if (err.busy && left() < 15000) throw readError("AI was busy, try again in a few minutes", { busy: true });
      reasons.push(err.reason || err.message);
    }
  }
  if (left() < 8000) throw readError(`Time limit reached (${reasons.join("; ")})`);
  try {
    return { raw: await readDirect(url, hint, left()), via: "direct" };
  } catch (err) {
    if (err.notScheme) throw err;
    if (err.busy) throw readError("AI was busy, try again in a few minutes", { busy: true });
    reasons.push(err.reason || err.message);
  }
  throw readError(reasons.filter(Boolean).join(" · ") || "Could not read the page");
}
