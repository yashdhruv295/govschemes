"use client";

// Admin tab "AI suggestions": schemes the AI bot found, waiting for a human check.
// Two kinds: "New announcement" (official press releases) and "Missing scheme" (running schemes not on our site).
// Approve  -> the scheme is saved in "schemes" and users see it at once (with a "New" badge).
// Edit     -> open the normal scheme form first, then approve.
// Reject   -> stays in the list as "rejected" so the bot never suggests it again.
// "Idea" cards (needsDetails): the bot knows the name + link but could not read the official page yet.
//   "Read details" tries again (you can paste a better link or upload the scheme's PDF first).
// "Add from official link or PDF": the most reliable way - you give the page, AI fills everything.

import { useEffect, useState } from "react";
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch, updateDoc } from "firebase/firestore";
import Icon from "@/components/Icon";
import SchemeForm from "@/components/admin/SchemeForm";
import { findDuplicate, formToScheme, schemeToForm } from "@/components/admin/scheme-utils";
import { db } from "@/lib/firebase";
import { getIdToken, useApp } from "@/lib/app-context";
import { mergeSchemes } from "@/lib/scheme-source";
import { translate, formatDate } from "@/lib/i18n";
import { SCHEME_CATEGORIES, STATES } from "@/lib/options";
import documentsInfo from "@data/documents.json";

const DOC_IDS = Object.keys(documentsInfo);
const en = (key) => translate("en", key);

async function loadAll() {
  const snap = await getDocs(collection(db(), "schemes"));
  return mergeSchemes(snap.docs.map((d) => ({ id: d.id, ...d.data() })), { includeHidden: true });
}

// Short, readable list of the eligibility rules, so the admin can check them fast
function rulesText(rules = {}) {
  const out = [];
  if (rules.minAge !== undefined || rules.maxAge !== undefined) out.push(`Age ${rules.minAge ?? 0}–${rules.maxAge ?? "any"}`);
  if (rules.maxIncome) out.push(`Income up to ₹${Number(rules.maxIncome).toLocaleString("en-IN")}/year`);
  if (rules.states) out.push(`State: ${rules.states.join(", ")}`);
  for (const [key, prefix] of [["genders", "gender."], ["categories", "cat."], ["occupations", "occ."], ["areas", "area."]]) {
    if (rules[key]?.length) out.push(rules[key].map((v) => en(prefix + v)).join(" / "));
  }
  for (const flag of ["minority", "disability", "noPuccaHouse", "ownsLand", "excludeTaxPayer", "excludeGovtEmployee"]) {
    if (rules[flag]) out.push(flag.replace(/([A-Z])/g, " $1").toLowerCase());
  }
  if (rules.anyOf) out.push(`any one of ${rules.anyOf.length} groups`);
  return out;
}

export default function AiSuggestions({ pending }) {
  const { user } = useApp();
  const [lastRun, setLastRun] = useState(null);
  const [msg, setMsg] = useState(null); // { type, text }
  const [busyId, setBusyId] = useState("");
  const [editing, setEditing] = useState(null); // { sugg, existing }
  const [running, setRunning] = useState(""); // "" | "news" | "missing"
  const [category, setCategory] = useState("farmers");
  const [level, setLevel] = useState(""); // "" = central, else a state name
  const [addUrl, setAddUrl] = useState("");
  const [addFile, setAddFile] = useState(null);
  const [adding, setAdding] = useState(false);
  const [links, setLinks] = useState({}); // better links typed on idea cards, by suggestion id

  useEffect(() => {
    const q = query(collection(db(), "botRuns"), orderBy("at", "desc"), limit(1));
    return onSnapshot(q, (snap) => setLastRun(snap.docs[0]?.data() || null), () => setLastRun(null));
  }, []);

  const runBot = async (task) => {
    setRunning(task);
    setMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/scheme-bot/run", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(task === "missing" ? { task, category, state: level } : { task }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      if (data.error) throw new Error(data.error);
      const what = task === "missing" ? `missing ${en(`scat.${category}`)} schemes (${level || "Central"})` : "new announcements";
      const parts = [];
      if (data.added) parts.push(`${data.added} fully read`);
      if (data.ideas) parts.push(`${data.ideas} idea${data.ideas > 1 ? "s" : ""} whose page could not be read yet (press "Read details" on them)`);
      setMsg({
        type: "ok",
        text: parts.length
          ? `Bot found ${what}: ${parts.join(", ")}. Please check them below.`
          : `Bot finished. Nothing new for ${what}. ${data.note || `${data.skipped?.length || 0} skipped – see "Why were they skipped?" below.`}`,
      });
    } catch (err) {
      setMsg({ type: "bad", text: err.message });
    }
    setRunning("");
  };

  const callRead = async (body) => {
    const token = await getIdToken();
    const res = await fetch("/api/scheme-bot/read", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  };

  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("Could not open the file"));
      reader.readAsDataURL(file);
    });

  // "Read details" on an idea card (optionally with a better link the admin pasted)
  const readDetails = async (sugg, file) => {
    setBusyId(sugg.id);
    setMsg(null);
    try {
      const url = (links[sugg.id] || "").trim();
      const body = file ? { suggestionId: sugg.id, pdfBase64: await fileToBase64(file), fileName: file.name } : { suggestionId: sugg.id, ...(url ? { url } : {}) };
      const data = await callRead(body);
      setMsg({ type: "ok", text: `Details of "${data.name}" were read. Please check them, then approve.` });
    } catch (err) {
      setMsg({ type: "bad", text: err.message });
    }
    setBusyId("");
  };

  // "Add from official link or PDF"
  const addFromSource = async () => {
    setAdding(true);
    setMsg(null);
    try {
      if (addFile && addFile.size > 4 * 1024 * 1024) throw new Error("The PDF is too big. Please use a PDF under 4 MB.");
      const body = addFile ? { pdfBase64: await fileToBase64(addFile), fileName: addFile.name } : { url: addUrl.trim() };
      const data = await callRead(body);
      setMsg({ type: "ok", text: `"${data.name}" was read and added below. Please check it, then approve.` });
      setAddUrl("");
      setAddFile(null);
    } catch (err) {
      setMsg({ type: "bad", text: err.message });
    }
    setAdding(false);
  };

  // Saves the scheme as live + marks the suggestion approved, in one batch
  const publish = async (sugg, id, data) => {
    const latest = await loadAll();
    const dup = findDuplicate(id, data.name, latest, null);
    if (dup?.type === "exact") throw new Error(`Already on the website: ${dup.scheme.name}. You can reject this suggestion.`);
    const batch = writeBatch(db());
    batch.set(doc(db(), "schemes", id), {
      ...data,
      aiGenerated: true,
      reviewed: true,
      suggestionId: sugg.id,
      createdAt: serverTimestamp(), // -> "New" badge on users' dashboards
      updatedAt: serverTimestamp(),
      updatedBy: user?.email || user?.uid || "",
    });
    batch.update(doc(db(), "schemeSuggestions", sugg.id), {
      status: "approved",
      schemeId: id,
      reviewedAt: serverTimestamp(),
      reviewedBy: user?.email || user?.uid || "",
    });
    await batch.commit();
    setMsg({ type: "ok", text: `"${data.name}" approved. Users can see it now.` });
  };

  const approve = async (sugg) => {
    setBusyId(sugg.id);
    setMsg(null);
    try {
      // Same checks as the admin form (name, category, official link, benefits…)
      const out = formToScheme(schemeToForm({ ...sugg.scheme, id: "", isActive: true }, DOC_IDS));
      await publish(sugg, out.id, out.data);
    } catch (err) {
      setMsg({ type: "bad", text: `${err.message} Use "Edit" to fix it first.` });
    }
    setBusyId("");
  };

  const reject = async (sugg) => {
    if (!confirm(`Reject "${sugg.scheme?.name}"? The bot will not suggest it again.`)) return;
    setBusyId(sugg.id);
    try {
      await updateDoc(doc(db(), "schemeSuggestions", sugg.id), {
        status: "rejected",
        reviewedAt: serverTimestamp(),
        reviewedBy: user?.email || user?.uid || "",
      });
      setMsg({ type: "ok", text: `"${sugg.scheme?.name}" rejected.` });
    } catch (err) {
      setMsg({ type: "bad", text: err.message });
    }
    setBusyId("");
  };

  const openEdit = async (sugg) => setEditing({ sugg, existing: await loadAll() });

  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        <p className="rounded-xl bg-[#F4EBFF] p-3 text-sm font-semibold text-[#6941C6]">
          Editing an AI suggestion. Saving will approve it and make it live.
        </p>
        <SchemeForm
          key={editing.sugg.id}
          initial={{ ...editing.sugg.scheme, id: "", isActive: true }}
          existing={editing.existing}
          onSave={async (id, data) => {
            await publish(editing.sugg, id, data);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
          onEditExisting={() => setEditing(null)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">AI suggestions</h1>
        <p className="text-muted">
          The AI bot runs once a day by itself. It only suggests. Nothing goes live until you approve it.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card flex flex-col gap-3">
          <div>
            <h2 className="font-bold">New announcements</h2>
            <p className="text-sm text-muted">New or changed schemes from official Government of India press releases (last 7 days).</p>
          </div>
          <button className="btn btn-primary self-start" onClick={() => runBot("news")} disabled={!!running}>
            <Icon name="sparkle" size={18} /> {running === "news" ? "Searching… (up to 1 min)" : "Find new announcements"}
          </button>
        </div>

        <div className="card flex flex-col gap-3">
          <div>
            <h2 className="font-bold">Missing schemes</h2>
            <p className="text-sm text-muted">Schemes that are already running but are not on our website. Details are read from the official page.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>
              <span className="label">Category</span>
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {SCHEME_CATEGORIES.map((c) => <option key={c} value={c}>{en(`scat.${c}`)}</option>)}
              </select>
            </label>
            <label>
              <span className="label">Level</span>
              <select className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">Central (all India)</option>
                {STATES.map((st) => <option key={st} value={st}>State: {st}</option>)}
              </select>
            </label>
          </div>
          <button className="btn btn-primary self-start" onClick={() => runBot("missing")} disabled={!!running}>
            <Icon name="search" size={18} /> {running === "missing" ? "Searching… (up to 1 min)" : "Find missing schemes"}
          </button>
        </div>

        <div className="card flex flex-col gap-3 lg:col-span-2">
          <div>
            <h2 className="font-bold">Add from official link or PDF <span className="pill bg-ok-soft text-ok">most reliable</span></h2>
            <p className="text-sm text-muted">
              Know a scheme that is missing? Paste its official .gov.in / .nic.in page, or upload its guidelines PDF (under 4 MB).
              AI reads it and fills every field. You still check it before it goes live.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <label>
              <span className="label">Official link</span>
              <input className="input" type="url" value={addUrl} disabled={!!addFile} onChange={(e) => setAddUrl(e.target.value)} placeholder="https://pmkisan.gov.in/" />
            </label>
            <label className="btn cursor-pointer">
              <Icon name="plus" size={18} /> {addFile ? addFile.name.slice(0, 24) : "or choose PDF"}
              <input type="file" accept="application/pdf" className="hidden" onChange={(e) => setAddFile(e.target.files?.[0] || null)} />
            </label>
            <button className="btn btn-primary" onClick={addFromSource} disabled={adding || (!addFile && !addUrl.trim())}>
              <Icon name="sparkle" size={18} /> {adding ? "Reading… (up to 1 min)" : "Read with AI"}
            </button>
          </div>
          {addFile && <button className="self-start text-sm text-brand underline" onClick={() => setAddFile(null)}>Remove PDF</button>}
        </div>
      </div>

      {lastRun && (
        <div className={`rounded-xl p-3 text-sm ${lastRun.error ? "bg-warn-soft text-warn" : "bg-page text-muted"}`}>
          <b>Last run:</b> {lastRun.at?.toDate ? lastRun.at.toDate().toLocaleString("en-IN") : "just now"}
          {" · "}{lastRun.trigger === "cron" ? "automatic" : "by admin"}
          {" · "}{lastRun.mode === "missing"
            ? `missing schemes: ${en(`scat.${lastRun.category}`)} (${lastRun.state || "Central"})`
            : lastRun.mode === "search" ? "Google Search" : `official feeds${lastRun.checkedPosts !== undefined ? ` (${lastRun.checkedPosts} new posts checked)` : ""}`}
          {" · "}{lastRun.added || 0} added{lastRun.ideas ? `, ${lastRun.ideas} ideas` : ""}, {lastRun.skipped?.length || 0} skipped
          {lastRun.note && <><br />{lastRun.note}</>}
          {lastRun.error && <><br />Problem: {lastRun.error}</>}
          {lastRun.skipped?.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer font-semibold">Why were {lastRun.skipped.length} skipped?</summary>
              <ul className="mt-1 list-disc pl-5">
                {lastRun.skipped.slice(0, 12).map((x, i) => (
                  <li key={i}><b>{x.name}</b>: {x.reason}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {msg && <p className={`rounded-xl p-3 text-sm font-semibold ${msg.type === "ok" ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{msg.text}</p>}

      {pending.length === 0 && (
        <div className="card text-muted">No suggestions waiting. Use one of the buttons above, or wait for tomorrow&apos;s automatic run.</div>
      )}

      {pending.map((sugg) => {
        const s = sugg.scheme || {};
        const rules = rulesText(s.rules);
        if (sugg.needsDetails) {
          const busy = busyId === sugg.id;
          return (
            <article key={sugg.id} className="card flex flex-col gap-3 border-dashed">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{s.name}</h2>
                <span className="pill bg-page text-muted">Idea – details not read yet</span>
                {sugg.kind === "missing" && <span className="pill bg-warn-soft text-warn">Missing scheme</span>}
                {sugg.kind === "missing" && <span className="pill bg-page text-muted">{s.level === "state" ? `State (${s.rules?.states?.[0] || "?"})` : "Central"}</span>}
              </div>
              {sugg.whatIsNew && <p className="text-sm"><b>{sugg.kind === "missing" ? "Why suggested:" : "What's new:"}</b> {sugg.whatIsNew.replace(/^Missing from our website: /, "")}</p>}
              {sugg.readError && <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn"><b>Why not read:</b> {sugg.readError}</p>}
              {sugg.similarTo && <p className="text-sm text-warn">Looks similar to &quot;{sugg.similarTo.name}&quot; (already on the website).</p>}
              {(s.officialLink || sugg.sourceUrl) && (
                <a className="text-sm text-brand underline break-all" href={s.officialLink || sugg.sourceUrl} target="_blank" rel="noreferrer">
                  Open the link yourself: {s.officialLink || sugg.sourceUrl}
                </a>
              )}
              <label>
                <span className="label">Better official link (optional)</span>
                <input className="input" type="url" value={links[sugg.id] || ""} onChange={(e) => setLinks({ ...links, [sugg.id]: e.target.value })} placeholder="Paste the correct .gov.in / .nic.in page" />
              </label>
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <button className="btn btn-primary" disabled={busy} onClick={() => readDetails(sugg)}>
                  <Icon name="refresh" size={18} /> {busy ? "Reading… (up to 1 min)" : "Read details"}
                </button>
                <label className={`btn cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
                  <Icon name="plus" size={18} /> Upload PDF
                  <input type="file" accept="application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { if (f.size > 4 * 1024 * 1024) setMsg({ type: "bad", text: "The PDF is too big. Please use a PDF under 4 MB." }); else readDetails(sugg, f); } }} />
                </label>
                <button className="btn" disabled={busy} onClick={() => openEdit(sugg)}>Fill by hand</button>
                <button className="btn" disabled={busy} onClick={() => reject(sugg)}>
                  <Icon name="cross" size={18} /> Reject
                </button>
              </div>
            </article>
          );
        }
        return (
          <article key={sugg.id} className="card flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold">{s.name}</h2>
                  <span className="pill bg-[#F4EBFF] text-[#6941C6]">AI – needs check</span>
                  {sugg.kind === "missing"
                    ? <span className="pill bg-warn-soft text-warn">Missing scheme</span>
                    : sugg.kind === "manual"
                      ? <span className="pill bg-page text-muted">Added by admin</span>
                      : <span className="pill bg-ok-soft text-ok">New announcement</span>}
                  {sugg.readVia === "google" && <span className="pill bg-page text-muted">read by Google</span>}
                  {sugg.readVia === "pdf" && <span className="pill bg-page text-muted">read from PDF</span>}
                  <span className="pill bg-page text-muted">{s.level === "state" ? `State (${s.rules?.states?.[0] || "?"})` : "Central"}</span>
                  <span className="pill bg-brand-soft text-brand">{en(`scat.${s.category}`)}</span>
                </div>
                {s.ministry && <p className="text-sm text-muted">{s.ministry}</p>}
              </div>
              <span className="text-xs text-muted">Found {sugg.foundAt?.toDate ? formatDate(sugg.foundAt.toDate()) : "today"}</span>
            </div>

            {sugg.whatIsNew && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm"><b>{sugg.kind === "missing" ? "Why suggested:" : sugg.kind === "manual" ? "Note:" : "What's new:"}</b> {sugg.whatIsNew.replace(/^Missing from our website: /, "")}</p>}
            {sugg.similarTo && (
              <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
                <b>Looks similar to</b> &quot;{sugg.similarTo.name}&quot; (already on the website). Check it is really a different scheme.
              </p>
            )}

            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold">Benefits</dt><dd className="text-muted">{s.benefits || "—"}</dd></div>
              <div><dt className="font-semibold">Who can apply (rules)</dt><dd className="text-muted">{rules.length ? rules.join(" · ") : "No rules found – please add them with Edit"}</dd></div>
              <div><dt className="font-semibold">Documents</dt><dd className="text-muted">{s.documents?.length ? s.documents.join(", ") : "—"}</dd></div>
              <div><dt className="font-semibold">Last date</dt><dd className="text-muted">{s.deadline ? formatDate(s.deadline) : "—"}</dd></div>
            </dl>

            <div className="flex flex-col gap-1 text-sm">
              <span className="font-semibold">Sources</span>
              {s.officialLink && <a className="text-brand underline break-all" href={s.officialLink} target="_blank" rel="noreferrer">Official link: {s.officialLink}</a>}
              {sugg.sourceUrl && sugg.sourceUrl !== s.officialLink && (
                <a className="text-brand underline break-all" href={sugg.sourceUrl} target="_blank" rel="noreferrer">Source page: {sugg.sourceUrl}</a>
              )}
              {(sugg.sources || []).slice(0, 4).map((src) => (
                <a key={src.uri} className="text-muted underline break-all" href={src.uri} target="_blank" rel="noreferrer">Searched: {src.title}</a>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <button className="btn btn-primary" disabled={busyId === sugg.id} onClick={() => approve(sugg)}>
                <Icon name="check" size={18} /> Approve
              </button>
              <button className="btn" disabled={busyId === sugg.id} onClick={() => openEdit(sugg)}>Edit</button>
              <button className="btn" disabled={busyId === sugg.id} onClick={() => reject(sugg)}>
                <Icon name="cross" size={18} /> Reject
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
