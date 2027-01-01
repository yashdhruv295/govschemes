// POST /api/ai-scheme
//   { mode: "search", query, state }  -> Gemini + Google Search finds matching schemes on the web
//   { mode: "extract", text }         -> Gemini turns pasted official text into one scheme (for the admin panel)
//                                        If the text is just an official .gov.in / .nic.in link, the page (or PDF) is read instead.
// Both return schemes in the SAME format as data/schemes.json, so the eligibility engine can check them.

import { verifyUser, rateLimited } from "@/lib/server/verify-user";
import { RULES_SPEC, SCHEME_SHAPE, callGemini, extractPrompt, normalise, parseJson } from "@/lib/server/gemini-scheme";
import { readOfficialPage } from "@/lib/server/read-page";

export const maxDuration = 60;

export async function POST(request) {
  const user = await verifyUser(request);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`ai-${user.uid}`, 6)) return Response.json({ error: "Too many searches. Wait a minute." }, { status: 429 });

  const { mode = "search", query = "", state = "", text = "" } = await request.json().catch(() => ({}));

  try {
    if (mode === "extract") {
      if (!text.trim()) return Response.json({ error: "Paste the scheme text first." }, { status: 400 });
      const onlyLink = text.trim().match(/^https?:\/\/\S+$/);
      if (onlyLink) {
        try {
          const { raw } = await readOfficialPage(onlyLink[0], { deadlineMs: 50000 });
          if (!raw.officialLink) raw.officialLink = onlyLink[0];
          const scheme = normalise(raw);
          if (!scheme) return Response.json({ error: "Could not read a scheme from this page." }, { status: 422 });
          return Response.json({ scheme });
        } catch (err) {
          return Response.json({ error: `Could not read the link: ${err.reason || err.message}` }, { status: err.busy ? 503 : 422 });
        }
      }
      const { text: answer } = await callGemini({
        contents: [{ role: "user", parts: [{ text: extractPrompt(text) }] }],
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
