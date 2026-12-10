// POST /api/translate  { texts: string[], target: "hi" | "mr" }  ->  { texts: string[] }
// Translates scheme text into Hindi / Marathi.
// Uses Bhashini if BHASHINI_USER_ID + BHASHINI_API_KEY are set, otherwise uses Gemini (same GEMINI_API_KEY as the chat).
// Keys stay on the server.

import { verifyUser, rateLimited } from "@/lib/server/verify-user";

const LANG_NAMES = { hi: "Hindi", mr: "Marathi", en: "English" };

// ---------------- Gemini ----------------
async function translateWithGemini(texts, source, target) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY missing");
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const prompt = `Translate each item of this JSON array from ${LANG_NAMES[source]} to ${LANG_NAMES[target]}.
Use simple, everyday words that village and small-town families understand.
Keep scheme names, numbers, ₹ amounts, dates, website names and abbreviations (PM-KISAN, CSC, OTP, PAN, BPL, SC, ST, OBC) as they are.
Return ONLY a JSON array of strings, same length and same order.

${JSON.stringify(texts)}`;

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: { type: "ARRAY", items: { type: "STRING" } },
      },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Gemini ${res.status}`);
  const raw = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
  const out = JSON.parse(raw);
  if (!Array.isArray(out) || out.length !== texts.length) throw new Error("Gemini returned a wrong number of items");
  return out.map((x, i) => (typeof x === "string" && x.trim() ? x : texts[i]));
}

// ---------------- Bhashini (optional) ----------------
const CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline";
const PIPELINE_ID = "64392f96daac500b55c543cd";
const configCache = new Map();

async function bhashiniConfig(source, target) {
  const key = `${source}-${target}`;
  const hit = configCache.get(key);
  if (hit && hit.expires > Date.now()) return hit;
  const res = await fetch(CONFIG_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      userID: process.env.BHASHINI_USER_ID,
      ulcaApiKey: process.env.BHASHINI_API_KEY,
    },
    body: JSON.stringify({
      pipelineTasks: [{ taskType: "translation", config: { language: { sourceLanguage: source, targetLanguage: target } } }],
      pipelineRequestConfig: { pipelineId: PIPELINE_ID },
    }),
  });
  if (!res.ok) throw new Error(`Bhashini config failed (${res.status})`);
  const data = await res.json();
  const endpoint = data.pipelineInferenceAPIEndPoint;
  const cfg = {
    expires: Date.now() + 60 * 60 * 1000,
    callbackUrl: endpoint.callbackUrl,
    authName: endpoint.inferenceApiKey.name,
    authValue: endpoint.inferenceApiKey.value,
    serviceId: data.pipelineResponseConfig[0].config[0].serviceId,
  };
  configCache.set(key, cfg);
  return cfg;
}

async function translateWithBhashini(texts, source, target) {
  const cfg = await bhashiniConfig(source, target);
  const res = await fetch(cfg.callbackUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", [cfg.authName]: cfg.authValue },
    body: JSON.stringify({
      pipelineTasks: [{ taskType: "translation", config: { language: { sourceLanguage: source, targetLanguage: target }, serviceId: cfg.serviceId } }],
      inputData: { input: texts.map((s) => ({ source: s })) },
    }),
  });
  if (!res.ok) throw new Error(`Bhashini compute failed (${res.status})`);
  const data = await res.json();
  const output = data.pipelineResponse?.[0]?.output || [];
  return texts.map((orig, i) => output[i]?.target || orig);
}

// ---------------- Route ----------------
export async function POST(request) {
  const user = await verifyUser(request);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`tr-${user.uid}`, 40)) return Response.json({ error: "Too many requests" }, { status: 429 });

  const { texts = [], target = "hi", source = "en" } = await request.json().catch(() => ({}));
  const clean = texts.filter((x) => typeof x === "string").map((x) => x.slice(0, 1500)).slice(0, 25);
  if (!clean.length || target === source || !LANG_NAMES[target]) return Response.json({ texts: clean });

  const useBhashini = process.env.BHASHINI_USER_ID && process.env.BHASHINI_API_KEY;
  try {
    const out = useBhashini ? await translateWithBhashini(clean, source, target) : await translateWithGemini(clean, source, target);
    return Response.json({ texts: out });
  } catch (err) {
    console.error("Translate error:", err.message);
    configCache.clear();
    // Fall back to English so the page still works
    return Response.json({ texts: clean, untranslated: true });
  }
}
