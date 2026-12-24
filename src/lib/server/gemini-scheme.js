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

/** Prompt that turns official text about ONE scheme into our JSON format ("Fill with AI" + the bot). */
export function extractPrompt(text) {
  return `Read this official information about an Indian government scheme and convert it to ONE JSON object in this shape:
${SCHEME_SHAPE}

${RULES_SPEC}

Use only facts from the text. If the text is not about a scheme that citizens can benefit from or apply for,
return {"name": null}. Return ONLY the JSON object.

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

export async function callGemini(body, { model: forceModel } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw Object.assign(new Error("GEMINI_API_KEY is missing in .env.local"), { status: 500 });
  const model = forceModel || process.env.GEMINI_SEARCH_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `Gemini ${res.status}`), { status: res.status });
  const candidate = data.candidates?.[0] || {};
  const text = (candidate.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
  return { text, grounding: candidate.groundingMetadata };
}
