// SERVER ONLY. Shared Gemini helpers for schemes:
//  - used by /api/ai-scheme ("Search with AI" and "Fill with AI")
//  - used by the daily AI scheme bot (src/lib/server/scheme-bot.js)
// Every scheme the AI returns is cleaned by normalise() into the SAME format as data/schemes.json.

import { cleanRules } from "@/lib/eligibility";
import { SCHEME_CATEGORIES, STATES } from "@/lib/options";

export const RULES_SPEC = `"rules" object - use ONLY these fields, and only when the official source clearly states them:
minAge, maxAge (numbers, years)
genders: ["male","female","transgender"]
states: ["<full state name>"]  (only for state schemes)
areas: ["rural","urban"]
categories: ["general","obc","sc","st","ews"]
minority: true
maritalStatus: ["single","married","widow","divorced"]
disability: true, minDisabilityPercent: number
maxIncome: number (yearly family income limit in rupees, e.g. 250000)
rationCards: ["aay","phh","normal","none"]  (aay = Antyodaya, phh = Priority/BPL)
noPuccaHouse: true, daughterUnder10: true, ownsLand: true
excludeTaxPayer: true (if income-tax payer families are excluded)
excludeGovtEmployee: true (if families with a government employee are excluded)
occupations: ["student","farmer","labourer","street_vendor","artisan","business","unemployed","homemaker","salaried","retired"]
studentLevels: ["school","11-12","diploma","ug","pg"]
special: ["pregnant","senior_alone","ex_serviceman","orphan","single_parent","disaster"]
anyOf: [ {rules}, {rules} ]  (when ANY one group is enough, e.g. SC/ST OR women)
If a condition does not fit these fields, put it in "checkAlso" in simple words instead.`;

export const SCHEME_SHAPE = `{
  "name": "official scheme name",
  "ministry": "ministry or department",
  "level": "central" or "state",
  "state": "state name if state scheme, else null",
  "category": one of ${JSON.stringify(SCHEME_CATEGORIES)},
  "benefits": "1-2 simple sentences with the main amounts",
  "description": "1-2 simple sentences: what it is and who it is for",
  "documents": ["document names"],
  "howToApply": ["step 1", "step 2", "..."],
  "checkAlso": ["important conditions not covered by rules"],
  "officialLink": "official .gov.in / .nic.in URL",
  "deadline": "YYYY-MM-DD if there is a current last date, else null",
  "rules": { ... }
}`;

/** Instructions that turn official information about ONE scheme into our JSON format. */
export function extractInstructions(what = "this official information") {
  return `Read ${what} about an Indian government scheme and convert it to ONE JSON object in this shape:
${SCHEME_SHAPE}

${RULES_SPEC}

Use only facts from the source. Do NOT add facts from your own memory.
If the source is not about a scheme that citizens can benefit from or apply for, return {"name": null}.
Write every text field in simple English, even if the source is in Hindi or another language.
Return ONLY the JSON object.`;
}

/** Prompt that turns official text about ONE scheme into our JSON format ("Fill with AI" + the bot). */
export function extractPrompt(text) {
  return `${extractInstructions("this official text")}

TEXT:
${String(text).slice(0, 20000)}`;
}

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON in AI answer");
  return JSON.parse(text.slice(start, end + 1));
}

// Make sure whatever the AI returned is safe and in our format
export function normalise(raw) {
  if (!raw || typeof raw.name !== "string" || !raw.name.trim()) return null;
  const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()).slice(0, 15) : []);
  const level = raw.level === "state" ? "state" : "central";
  const rules = cleanRules(raw.rules);
  const state = STATES.find((s) => s.toLowerCase() === String(raw.state || "").toLowerCase());
  if (level === "state" && state && !rules.states) rules.states = [state];
  const link = typeof raw.officialLink === "string" && /^https?:\/\//.test(raw.officialLink) ? raw.officialLink : "";
  return {
    id: `ai-${slug(raw.name)}`,
    name: raw.name.trim(),
    ministry: String(raw.ministry || "").trim(),
    level,
    category: SCHEME_CATEGORIES.includes(raw.category) ? raw.category : "education",
    benefits: String(raw.benefits || "").trim(),
    description: String(raw.description || "").trim(),
    documents: strList(raw.documents),
    howToApply: strList(raw.howToApply),
    checkAlso: strList(raw.checkAlso),
    officialLink: link,
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(raw.deadline || "") ? raw.deadline : null,
    isActive: true,
    aiGenerated: true,
    lastVerified: new Date().toISOString().slice(0, 10),
    rules,
  };
}

// ---------------------------------------------------------------------------
// callGemini: ONE safe way to call Gemini, used by chat, translate, Fill with AI and the bot.
// Why: on the free tier Google often answers "503 model overloaded" or "429 too many requests"
// when many people use it at once. Instead of failing at once we:
//   1. retry the same model a few times, waiting a little longer each time (1s, 2.5s…)
//   2. then try the backup models in GEMINI_FALLBACK_MODELS (comma separated)
//   3. stop each request after `timeoutMs`, and stop everything after `deadlineMs`,
//      so the page never hangs and Vercel's time limit is never hit.
// If everything fails, the error has busy=true, so pages can show "AI is busy, try again".
// ---------------------------------------------------------------------------
const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function modelList(forceModel) {
  const first = forceModel || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const backups = (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-2.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
  return [...new Set([first, ...backups])];
}

export async function callGemini(body, { model: forceModel, timeoutMs = 25000, deadlineMs = 45000, tries = 3 } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw Object.assign(new Error("GEMINI_API_KEY is missing in .env.local"), { status: 500 });
  // Google Search needs a model that supports it, so search calls keep their own model and get no backups
  const usesSearch = Array.isArray(body?.tools) && body.tools.some((t) => t.google_search);
  const models = usesSearch ? [forceModel || process.env.GEMINI_SEARCH_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"] : modelList(forceModel);
  const started = Date.now();
  let lastErr = null;

  for (const model of models) {
    for (let attempt = 1; attempt <= tries; attempt++) {
      const left = deadlineMs - (Date.now() - started);
      if (left < 3000) break;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), Math.min(timeoutMs, left));
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const candidate = data.candidates?.[0] || {};
          const text = (candidate.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
          return { text, grounding: candidate.groundingMetadata, urlMeta: candidate.urlContextMetadata || candidate.url_context_metadata, model };
        }
        const msg = data?.error?.message || `Gemini ${res.status}`;
        lastErr = Object.assign(new Error(msg), { status: res.status });
        if (res.status === 404 || res.status === 400 && /model/i.test(msg)) break; // model not available -> next model
        if (!RETRY_STATUS.has(res.status)) throw lastErr; // real error (bad key, bad request): don't retry
        if (res.status === 429 && /per day|daily|PerDay/i.test(msg)) break; // daily quota of this model is used up
        // Google sometimes says how long to wait, e.g. "retryDelay": "7s"
        const hint = data?.error?.details?.find?.((d) => d.retryDelay)?.retryDelay;
        const hintMs = hint ? parseFloat(hint) * 1000 : 0;
        const backoff = Math.min(hintMs || 1000 * 2.5 ** (attempt - 1), 8000) + Math.random() * 400;
        if (attempt < tries) await wait(Math.min(backoff, Math.max(0, deadlineMs - (Date.now() - started) - 3000)));
      } catch (err) {
        if (err === lastErr && !RETRY_STATUS.has(err.status)) throw err;
        lastErr = err.name === "AbortError" ? Object.assign(new Error("Gemini took too long to answer"), { status: 504 }) : err;
        if (attempt < tries) await wait(800 * attempt);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  const busy = !lastErr || RETRY_STATUS.has(lastErr.status) || lastErr.status === 404;
  throw Object.assign(new Error(busy ? "The AI is busy right now (too many people are using it). Please try again in a minute." : lastErr.message), {
    status: busy ? 503 : lastErr.status || 502,
    busy,
    detail: lastErr?.message,
  });
}
