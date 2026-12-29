"use client";

// Admin tab "AI suggestions": schemes the AI bot found, waiting for a human check.
// Two kinds: "New announcement" (official press releases) and "Missing scheme" (running schemes not on our site).
// Approve  -> the scheme is saved in "schemes" and users see it at once (with a "New" badge).
// Edit     -> open the normal scheme form first, then approve.
// Reject   -> stays in the list as "rejected" so the bot never suggests it again.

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
      setMsg({
        type: "ok",
        text: data.added
          ? `Bot found ${data.added} ${what}. Please check them below.`
          : `Bot finished. Nothing new found for ${what} (${data.skipped?.length || 0} skipped: already on the website, already suggested, or the official page did not open).`,
      });
    } catch (err) {
      setMsg({ type: "bad", text: err.message });
    }
    setRunning("");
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
      const out = formToScheme(schemeToForm({ ...sugg.scheme, id: "" }, DOC_IDS));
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
          initial={{ ...editing.sugg.scheme, id: "" }}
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
      </div>

      {lastRun && (
        <div className={`rounded-xl p-3 text-sm ${lastRun.error ? "bg-warn-soft text-warn" : "bg-page text-muted"}`}>
          <b>Last run:</b> {lastRun.at?.toDate ? lastRun.at.toDate().toLocaleString("en-IN") : "just now"}
          {" · "}{lastRun.trigger === "cron" ? "automatic" : "by admin"}
          {" · "}{lastRun.mode === "missing"
            ? `missing schemes: ${en(`scat.${lastRun.category}`)} (${lastRun.state || "Central"})`
            : lastRun.mode === "search" ? "Google Search" : `official feeds${lastRun.checkedPosts !== undefined ? ` (${lastRun.checkedPosts} new posts checked)` : ""}`}
          {" · "}{lastRun.added || 0} added, {lastRun.skipped?.length || 0} skipped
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
        return (
          <article key={sugg.id} className="card flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold">{s.name}</h2>
                  <span className="pill bg-[#F4EBFF] text-[#6941C6]">AI – needs check</span>
                  {sugg.kind === "missing"
                    ? <span className="pill bg-warn-soft text-warn">Missing scheme</span>
                    : <span className="pill bg-ok-soft text-ok">New announcement</span>}
                  <span className="pill bg-page text-muted">{s.level === "state" ? `State (${s.rules?.states?.[0] || "?"})` : "Central"}</span>
                  <span className="pill bg-brand-soft text-brand">{en(`scat.${s.category}`)}</span>
                </div>
                {s.ministry && <p className="text-sm text-muted">{s.ministry}</p>}
              </div>
              <span className="text-xs text-muted">Found {sugg.foundAt?.toDate ? formatDate(sugg.foundAt.toDate()) : "today"}</span>
            </div>

            {sugg.whatIsNew && <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm"><b>{sugg.kind === "missing" ? "Why suggested:" : "What's new:"}</b> {sugg.whatIsNew.replace(/^Missing from our website: /, "")}</p>}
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
