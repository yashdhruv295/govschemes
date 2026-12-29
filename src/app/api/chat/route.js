// POST /api/chat  ->  Scheme Mitra (Gemini). The GEMINI_API_KEY stays on the server.

import { verifyUser, rateLimited } from "@/lib/server/verify-user";
import { callGemini } from "@/lib/server/gemini-scheme";

export const maxDuration = 60;

const LANG_NAMES = { en: "English", hi: "Hindi", mr: "Marathi" };

export async function POST(request) {
  const user = await verifyUser(request);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(user.uid, 20)) return Response.json({ error: "Too many messages. Wait a minute." }, { status: 429 });


  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  const { messages = [], lang = "en", context = {} } = body;
  const history = messages.slice(-12).filter((m) => m?.text && (m.role === "user" || m.role === "model"));
  if (!history.length || history[history.length - 1].role !== "user") {
    return Response.json({ error: "No question" }, { status: 400 });
  }

  const systemText = `You are "Scheme Mitra", a friendly helper on an Indian government scheme finder website.
Rules:
- Reply in ${LANG_NAMES[lang] || "English"}, in very simple words, short sentences, max about 150 words.
- Only talk about the schemes listed in SCHEMES below. If asked about a scheme not in the list, say you don't have verified details and suggest the official website or the nearest CSC.
- Use FAMILY to say which person a scheme fits. The "status" field comes from the website's rule engine: trust it, don't invent eligibility.
- Never ask for Aadhaar, bank account, PAN, OTP or passwords. Warn the user if someone asks them to pay money to get a scheme.
- Always remind: final eligibility is decided by the government department; apply only on the official website.
- Don't make up amounts, dates or rules that are not in the data.

FAMILY (JSON): ${JSON.stringify(context.family || []).slice(0, 4000)}
SCHEMES (JSON): ${JSON.stringify(context.schemes || []).slice(0, 24000)}`;

  const payload = {
    system_instruction: { parts: [{ text: systemText }] },
    contents: history.map((m) => ({ role: m.role, parts: [{ text: String(m.text).slice(0, 2000) }] })),
    generationConfig: { temperature: 0.3, maxOutputTokens: 1024 },
  };

  try {
    // Retries + backup model + time limit are inside callGemini
    const { text } = await callGemini(payload, { timeoutMs: 20000, deadlineMs: 40000 });
    return Response.json({ reply: text.trim() || "…" });
  } catch (err) {
    console.error("Chat AI error:", err.detail || err.message);
    return Response.json({ error: err.message, busy: !!err.busy }, { status: err.busy ? 503 : err.status || 502 });
  }
}
