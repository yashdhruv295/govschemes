"use client";

// Admin panel: manage schemes and help centres.
// The list shows ALL schemes users can see: built-in ones (data/schemes.json) + ones added here.
// Every change appears on users' dashboards straight away (live Firestore listener).

import { useEffect, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import Icon from "@/components/Icon";
import SchemeForm from "@/components/admin/SchemeForm";
import AiSuggestions from "@/components/admin/AiSuggestions";
import { findDuplicate } from "@/components/admin/scheme-utils";
import { db } from "@/lib/firebase";
import { useApp } from "@/lib/app-context";
import { mergeSchemes } from "@/lib/scheme-source";
import { translate, formatDate } from "@/lib/i18n";

export default function AdminPage() {
  const [tab, setTab] = useState("schemes");
  const [pending, setPending] = useState([]);

  // Live list of AI suggestions waiting for review (for the tab count and the tab itself)
  useEffect(() => {
    const q = query(collection(db(), "schemeSuggestions"), where("status", "==", "pending"));
    return onSnapshot(
      q,
      (snap) => setPending(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.foundAt?.toMillis?.() || 0) - (a.foundAt?.toMillis?.() || 0))),
      () => setPending([]),
    );
  }, []);

  return (
    <div className="fade-up flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <button className={`btn ${tab === "schemes" ? "btn-primary" : ""}`} onClick={() => setTab("schemes")}>
          <Icon name="grid" size={18} /> Schemes
        </button>
        <button className={`btn ${tab === "ai" ? "btn-primary" : ""}`} onClick={() => setTab("ai")}>
          <Icon name="sparkle" size={18} /> AI suggestions
          {pending.length > 0 && <span className="pill bg-bad text-white">{pending.length}</span>}
        </button>
        <button className={`btn ${tab === "centres" ? "btn-primary" : ""}`} onClick={() => setTab("centres")}>
          <Icon name="pin" size={18} /> Help centres
        </button>
      </div>
      {tab === "schemes" ? <SchemesAdmin /> : tab === "ai" ? <AiSuggestions pending={pending} /> : <CentresAdmin />}
    </div>
  );
}

const SOURCE_LABEL = {
  "built-in": { text: "Built-in", cls: "bg-page text-muted" },
  edited: { text: "Built-in (edited)", cls: "bg-brand-soft text-brand" },
  admin: { text: "Added by admin", cls: "bg-ok-soft text-ok" },
};

async function loadAll() {
  const snap = await getDocs(collection(db(), "schemes"));
  return mergeSchemes(snap.docs.map((d) => ({ id: d.id, ...d.data() })), { includeHidden: true });
}

function SchemesAdmin() {
  const { user } = useApp();
  const [list, setList] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(null); // null | "new" | scheme
  const [msg, setMsg] = useState(null); // { type: "ok" | "bad", text }
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");

  const refresh = async () => {
    try {
      const all = await loadAll();
      setList(all.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0) || (a.name || "").localeCompare(b.name || "")));
    } catch (err) {
      setMsg({ type: "bad", text: `Could not load schemes: ${err.message}` });
    }
    setLoaded(true);
  };

  useEffect(() => {
    refresh();
  }, []);

  const counts = useMemo(() => ({
    all: list.length,
    active: list.filter((s) => s.isActive !== false).length,
    admin: list.filter((s) => s.source === "admin").length,
    hidden: list.filter((s) => s.isActive === false).length,
  }), [list]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().trim();
    return list
      .filter((s) => filter === "all" || (filter === "admin" ? s.source === "admin" : filter === "hidden" ? s.isActive === false : s.isActive !== false))
      .filter((s) => !words || `${s.name} ${s.category} ${s.id}`.toLowerCase().includes(words));
  }, [list, q, filter]);

  const save = async (id, data, form) => {
    // Check again against the latest list, in case someone else added it meanwhile
    const latest = await loadAll();
    const dup = findDuplicate(id, data.name, latest, form.isNew ? null : form.id);
    if (dup?.type === "exact") throw new Error(`This scheme is already present: ${dup.scheme.name} (ID: ${dup.scheme.id})`);

    const payload = {
      ...data,
      reviewed: true,
      updatedAt: serverTimestamp(),
      updatedBy: user?.email || user?.uid || "",
    };
    // Only brand-new schemes get createdAt -> they show as "New" on users' dashboards
    if (form.isNew) payload.createdAt = serverTimestamp();
    else if (form.createdAt) payload.createdAt = form.createdAt;

    await setDoc(doc(db(), "schemes", id), payload);
    setMsg({ type: "ok", text: form.isNew ? `"${data.name}" added. Users can see it now.` : `"${data.name}" updated. Users see the change now.` });
    setEditing(null);
    refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Built-in schemes can't be deleted from the code, so they are hidden instead
  const hide = async (s) => {
    if (!confirm(`Hide "${s.name}"? Users will no longer see it. You can show it again later.`)) return;
    const { source, createdAtMs, id, ...data } = s;
    await setDoc(doc(db(), "schemes", id), { ...data, isActive: false, updatedAt: serverTimestamp() });
    setMsg({ type: "ok", text: `"${s.name}" hidden.` });
    refresh();
  };

  const show = async (s) => {
    const { source, createdAtMs, id, ...data } = s;
    await setDoc(doc(db(), "schemes", id), { ...data, isActive: true, updatedAt: serverTimestamp() });
    setMsg({ type: "ok", text: `"${s.name}" is visible again.` });
    refresh();
  };

  const remove = async (s) => {
    if (!confirm(`Delete "${s.name}" permanently? Users will no longer see it.`)) return;
    await deleteDoc(doc(db(), "schemes", s.id));
    setMsg({ type: "ok", text: `"${s.name}" deleted.` });
    refresh();
  };

  const undoEdit = async (s) => {
    if (!confirm(`Undo your changes to "${s.name}" and go back to the built-in version?`)) return;
    await deleteDoc(doc(db(), "schemes", s.id));
    setMsg({ type: "ok", text: `"${s.name}" is back to the built-in version.` });
    refresh();
  };

  if (editing) {
    return (
      <SchemeForm
        key={editing === "new" ? "new" : editing.id}
        initial={editing === "new" ? null : editing}
        existing={list}
        onSave={save}
        onCancel={() => setEditing(null)}
        onEditExisting={(s) => setEditing(s)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Schemes</h1>
          <p className="text-muted">{counts.active} schemes visible to users · {counts.admin} added by admin</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setMsg(null); setEditing("new"); }}>
          <Icon name="plus" size={18} /> Add new scheme
        </button>
      </div>

      {msg && <p className={`rounded-xl p-3 text-sm font-semibold ${msg.type === "ok" ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{msg.text}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {[["all", "All"], ["active", "Visible"], ["admin", "Added by admin"], ["hidden", "Hidden"]].map(([key, label]) => (
          <button key={key} className={`btn rounded-full ${filter === key ? "border-brand bg-brand-soft text-brand" : ""}`} onClick={() => setFilter(key)}>
            {label} <span className="text-xs opacity-70">({counts[key]})</span>
          </button>
        ))}
        <label className="ml-auto min-w-[220px] flex-1">
          <span className="sr-only">Search schemes</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, category or ID…" />
        </label>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="p-3">Name</th><th className="p-3">Category</th><th className="p-3">Level</th>
              <th className="p-3">Last date</th><th className="p-3">Source</th><th className="p-3">Status</th><th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {loaded && shown.length === 0 && (
              <tr><td className="p-4 text-muted" colSpan={7}>No schemes match.</td></tr>
            )}
            {shown.map((s) => (
              <tr key={s.id} className="border-b border-line transition-colors last:border-0 hover:bg-page/60">
                <td className="p-3">
                  <div className="font-semibold">{s.name}</div>
                  <div className="text-xs text-muted">{s.id}{s.createdAtMs ? ` · added ${formatDate(new Date(s.createdAtMs))}` : ""}</div>
                  {s.aiGenerated && !s.reviewed && <span className="pill mt-1 bg-[#F4EBFF] text-[#6941C6]">AI – check</span>}
                </td>
                <td className="p-3">{translate("en", `scat.${s.category}`)}</td>
                <td className="p-3">{s.level === "state" ? `State (${s.rules?.states?.[0] || "?"})` : "Central"}</td>
                <td className="p-3">{s.deadline ? formatDate(s.deadline) : "—"}</td>
                <td className="p-3"><span className={`pill ${SOURCE_LABEL[s.source].cls}`}>{SOURCE_LABEL[s.source].text}</span></td>
                <td className="p-3">
                  {s.isActive === false ? <span className="pill bg-bad-soft text-bad">Hidden</span> : <span className="pill bg-ok-soft text-ok">Visible</span>}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    <button className="btn" onClick={() => { setMsg(null); setEditing(s); }}>Edit</button>
                    {s.isActive === false ? (
                      <button className="btn" onClick={() => show(s)}>Show</button>
                    ) : s.source === "admin" ? (
                      <button className="btn" onClick={() => remove(s)}>Delete</button>
                    ) : (
                      <button className="btn" onClick={() => hide(s)}>Hide</button>
                    )}
                    {s.source === "edited" && s.isActive !== false && (
                      <button className="btn" onClick={() => undoEdit(s)} title="Go back to the built-in version">Undo edits</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CentresAdmin() {
  const blank = { name: "", type: "CSC", address: "", district: "", lat: "", lng: "", phone: "", timings: "" };
  const [list, setList] = useState([]);
  const [form, setForm] = useState(blank);
  const [msg, setMsg] = useState("");

  const refresh = async () => {
    try {
      const snap = await getDocs(collection(db(), "helpCenters"));
      setList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch {
      setList([]);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    const same = list.find((c) => c.name.trim().toLowerCase() === form.name.trim().toLowerCase() && (c.district || "") === form.district);
    if (same) return setMsg(`This help centre is already present: ${same.name}, ${same.district}`);
    await addDoc(collection(db(), "helpCenters"), { ...form, lat: Number(form.lat), lng: Number(form.lng) });
    setForm(blank);
    setMsg("Help centre added.");
    refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Help centres</h1>
      <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
        <p className="text-sm text-muted sm:col-span-2">Tip: right-click a place in Google Maps to copy its latitude and longitude.</p>
        {Object.keys(blank).map((k) => (
          <label key={k}><span className="label capitalize">{k === "lat" ? "Latitude" : k === "lng" ? "Longitude" : k}</span>
            <input className="input" value={form[k]} onChange={(e) => { setForm({ ...form, [k]: e.target.value }); setMsg(""); }}
              required={["name", "address", "lat", "lng"].includes(k)} inputMode={k === "lat" || k === "lng" ? "decimal" : undefined} />
          </label>
        ))}
        {msg && <p className="text-sm font-semibold sm:col-span-2">{msg}</p>}
        <button className="btn btn-primary sm:col-span-2">Add help centre</button>
      </form>
      <div className="flex flex-col gap-2">
        {list.map((c) => (
          <div key={c.id} className="card flex items-center justify-between gap-3 p-4">
            <div><b>{c.name}</b> <span className="text-sm text-muted">· {c.district} · {c.address}</span></div>
            <button className="btn" onClick={async () => { await deleteDoc(doc(db(), "helpCenters", c.id)); refresh(); }}>Delete</button>
          </div>
        ))}
      </div>
    </div>
  );
}
