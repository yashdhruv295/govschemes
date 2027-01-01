// POST /api/scheme-bot/read  (ADMINS only)
// Reads ONE official scheme page or PDF with AI and saves it as an AI suggestion (status "pending").
//   { suggestionId, url? }   -> "Read details" on an idea card (url = a better link the admin pasted)
//   { url }                  -> "Add from official link"
//   { pdfBase64, fileName }  -> "Add from PDF" (scheme guidelines, max ~4 MB)
// Nothing goes live here: the admin still has to press Approve.

import { FieldValue } from "firebase-admin/firestore";
import { verifyUser, rateLimited } from "@/lib/server/verify-user";
import { adminDb, isAdminUid } from "@/lib/server/firebase-admin";
import { normalise } from "@/lib/server/gemini-scheme";
import { extractFromPdf, readOfficialPage } from "@/lib/server/read-page";
import { isBotAllowedUrl, isOfficialUrl } from "@/lib/server/feed-utils";
import { findDuplicate } from "@/components/admin/scheme-utils";
import { mergeSchemes } from "@/lib/scheme-source";
import { SCHEME_CATEGORIES } from "@/lib/options";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const preferredRegion = "bom1";

const MAX_PDF_BASE64 = 5_600_000; // about 4 MB of PDF (Vercel refuses request bodies over 4.5 MB)

export async function POST(request) {
  const user = await verifyUser(request);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`bot-read-${user.uid}`, 6)) return Response.json({ error: "Too many reads in a minute. Please wait a little." }, { status: 429 });

  try {
    if (!(await isAdminUid(user.uid))) return Response.json({ error: "Only admins can do this." }, { status: 403 });
    const body = await request.json().catch(() => ({}));
    const url = String(body.url || "").trim();
    const pdf = typeof body.pdfBase64 === "string" ? body.pdfBase64.replace(/^data:[^,]*,/, "") : "";
    const db = adminDb();

    // The idea card being completed (if any)
    let suggRef = null;
    let old = null;
    if (body.suggestionId) {
      suggRef = db.collection("schemeSuggestions").doc(String(body.suggestionId));
      const snap = await suggRef.get();
      if (!snap.exists) return Response.json({ error: "This suggestion does not exist any more." }, { status: 404 });
      old = snap.data();
    }
    const hint = old?.scheme?.name || "";
    const link = url || old?.scheme?.officialLink || old?.sourceUrl || "";

    // 1. Read the page / PDF
    let raw;
    let via;
    try {
      if (pdf) {
        if (pdf.length > MAX_PDF_BASE64) return Response.json({ error: "The PDF is too big. Please use a PDF under 4 MB." }, { status: 413 });
        raw = await extractFromPdf(pdf, hint, 50000);
        via = "pdf";
      } else {
        if (!link) return Response.json({ error: "Paste the official .gov.in / .nic.in link of the scheme first." }, { status: 400 });
        if (!isBotAllowedUrl(link)) return Response.json({ error: /myscheme/i.test(link) ? "myScheme pages may not be read by bots. Paste the ministry's or state portal's own page." : "Please use an official link ending in .gov.in or .nic.in." }, { status: 400 });
        ({ raw, via } = await readOfficialPage(link, { hint, deadlineMs: 50000 }));
      }
    } catch (err) {
      const reason = err.reason || err.message;
      if (suggRef) await suggRef.update({ readError: String(reason).slice(0, 300), ...(url ? { "scheme.officialLink": url } : {}) });
      return Response.json({ error: `Could not read it: ${reason}`, busy: !!err.busy }, { status: err.busy ? 503 : 422 });
    }

    // 2. Clean it into our scheme format
    const oldScheme = old?.scheme || {};
    if (!raw.category || !SCHEME_CATEGORIES.includes(raw.category)) raw.category = oldScheme.category;
    if (!raw.level && oldScheme.level) raw.level = oldScheme.level;
    if (!raw.state && oldScheme.level === "state") raw.state = oldScheme.rules?.states?.[0];
    if (!isOfficialUrl(raw.officialLink)) raw.officialLink = isOfficialUrl(link) ? link : "";
    const scheme = normalise(raw);
    if (!scheme) return Response.json({ error: "The AI could not find a scheme name in it." }, { status: 422 });

    // 3. Duplicate check (same check as the admin form)
    const [schemesSnap, suggSnap] = await Promise.all([db.collection("schemes").get(), db.collection("schemeSuggestions").get()]);
    const live = mergeSchemes(schemesSnap.docs.map((d) => ({ id: d.id, ...d.data() })), { includeHidden: true });
    const suggs = suggSnap.docs
      .filter((d) => d.id !== suggRef?.id && d.data().status !== "rejected")
      .map((d) => ({ id: d.id, name: d.data().scheme?.name || "", status: d.data().status }));
    const dup = findDuplicate(scheme.id, scheme.name, [...live, ...suggs], suggRef?.id || null);
    if (dup?.type === "exact") {
      const where = dup.scheme.status === "pending" ? "is already waiting in AI suggestions" : "is already on the website";
      return Response.json({ error: `"${dup.scheme.name}" ${where}.` }, { status: 409 });
    }

    const data = {
      status: "pending",
      needsDetails: false,
      readError: FieldValue.delete(),
      readVia: via,
      scheme,
      sourceUrl: via === "pdf" ? old?.sourceUrl || scheme.officialLink : link,
      similarTo: dup?.type === "similar" ? { id: dup.scheme.id, name: dup.scheme.name } : null,
    };

    if (suggRef) {
      await suggRef.update(data);
      return Response.json({ ok: true, suggestionId: suggRef.id, name: scheme.name });
    }

    // New suggestion added by the admin from a link or PDF
    const ref = db.collection("schemeSuggestions").doc(scheme.id);
    await ref.set({
      ...data,
      readError: null,
      whatIsNew: via === "pdf" ? `Added by admin from PDF${body.fileName ? `: ${String(body.fileName).slice(0, 80)}` : ""}` : "Added by admin from an official link",
      sources: [],
      kind: "manual",
      trigger: "admin",
      mode: via,
      by: user.uid,
      foundAt: FieldValue.serverTimestamp(),
    });
    return Response.json({ ok: true, suggestionId: ref.id, name: scheme.name });
  } catch (err) {
    console.error("Scheme read error:", err.message);
    return Response.json({ error: err.message }, { status: err.status || 500 });
  }
}
