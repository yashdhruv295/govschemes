// POST /api/ai-scheme
//   { mode: "search", query, state }  -> Gemini + Google Search finds matching schemes on the web
//   { mode: "extract", text }         -> Gemini turns pasted official text into one scheme (for the admin panel)
// Both return schemes in the SAME format as data/schemes.json, so the eligibility engine can check them.

import { verifyUser, rateLimited } from "@/lib/server/verify-user";
import { cleanRules } from "@/lib/eligibility";
import { SCHEME_CATEGORIES, STATES } from "@/lib/options";

const RULES_SPEC = `"rules" object - use ONLY these fields, and only when the official source clearly states them:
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

const SCHEME_SHAPE = `{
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

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON in AI answer");
  return JSON.parse(text.slice(start, end + 1));
}

// Make sure whatever the AI returned is safe and in our format
function normalise(raw) {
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

async function callGemini(body) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw Object.assign(new Error("GEMINI_API_KEY is missing in .env.local"), { status: 500 });
  const model = process.env.GEMINI_SEARCH_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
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

export async function POST(request) {
  const user = await verifyUser(request);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`ai-${user.uid}`, 6)) return Response.json({ error: "Too many searches. Wait a minute." }, { status: 429 });

  const { mode = "search", query = "", state = "", text = "" } = await request.json().catch(() => ({}));

  try {
    if (mode === "extract") {
      if (!text.trim()) return Response.json({ error: "Paste the scheme text first." }, { status: 400 });
      const { text: answer } = await callGemini({
        contents: [{ role: "user", parts: [{ text:
`Read this official information about an Indian government scheme and convert it to ONE JSON object in this shape:
${SCHEME_SHAPE}

${RULES_SPEC}

Use only facts from the text. Return ONLY the JSON object.

TEXT:
${text.slice(0, 20000)}` }] }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
      });
      const scheme = normalise(parseJson(answer));
      if (!scheme) return Response.json({ error: "Could not read a scheme from this text." }, { status: 422 });
      return Response.json({ scheme });
    }

    // mode === "search": Gemini with Google Search grounding
    const q = String(query).trim().slice(0, 200);
    if (!q) return Response.json({ error: "Type what you are looking for." }, { status: 400 });

    const { text: answer, grounding } = await callGemini({
      contents: [{ role: "user", parts: [{ text:
`Use Google Search to find up to 3 CURRENT Indian government schemes (central, or for the state "${state || "any"}") that match this search: "${q}".
Prefer official sources (.gov.in, .nic.in, myscheme.gov.in, ministry websites). Skip schemes that have been closed or merged.
Do not invent amounts, dates or rules. If unsure about a rule, leave it out of "rules" and write it in "checkAlso".

Return ONLY this JSON, nothing else:
{ "schemes": [ ${SCHEME_SHAPE} ] }

${RULES_SPEC}` }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.2 },
    });

    let list = [];
    try {
      list = (parseJson(answer).schemes || []).map(normalise).filter(Boolean).slice(0, 3);
    } catch {
      list = [];
    }
    const sources = (grounding?.groundingChunks || [])
      .map((c) => c.web)
      .filter((w) => w?.uri)
      .map((w) => ({ title: w.title || w.uri, uri: w.uri }))
      .slice(0, 8);

    return Response.json({ schemes: list, sources });
  } catch (err) {
    console.error("AI scheme error:", err.message);
    const msg = err.message.toLowerCase();
    // Free-tier keys often can't use Google Search grounding
    if ([400, 403, 429].includes(err.status) && /search|ground|billing|quota|not (available|supported)|exhausted/.test(msg)) {
      return Response.json({ error: "unavailable", detail: err.message }, { status: 503 });
    }
    return Response.json({ error: err.message }, { status: err.status || 502 });
  }
}
