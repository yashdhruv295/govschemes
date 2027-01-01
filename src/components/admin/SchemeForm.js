"use client";

// Admin form to add or edit a scheme. Every field is a normal input or checkbox (no JSON needed).

import { useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { getIdToken } from "@/lib/app-context";
import { translate } from "@/lib/i18n";
import { matchScheme } from "@/lib/eligibility";
import {
  STATES, SCHEME_CATEGORIES, GENDERS, AREAS, CATEGORIES, MARITAL, RATION_CARDS, OCCUPATIONS, STUDENT_LEVELS, SPECIAL,
} from "@/lib/options";
import documentsInfo from "@data/documents.json";
import { EMPTY_FORM, findDuplicate, formToScheme, schemeToForm } from "./scheme-utils";

const DOC_IDS = Object.keys(documentsInfo);
const en = (key) => translate("en", key);

export default function SchemeForm({ initial, existing, onSave, onCancel, onEditExisting }) {
  const [f, setF] = useState(() => (initial ? schemeToForm(initial, DOC_IDS) : { ...EMPTY_FORM }));
  const [error, setError] = useState("");
  const [dup, setDup] = useState(null);
  const [saving, setSaving] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");

  const set = (key, value) => {
    setF((x) => ({ ...x, [key]: value }));
    setDup(null);
  };
  const toggle = (key, value) => set(key, f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value]);

  // Live summary of "who can apply", built with the same text the users see
  const preview = useMemo(() => {
    try {
      const { data } = formToScheme({ ...f, name: f.name || "x", category: f.category || "education", officialLink: f.officialLink || "https://x.in", benefits: f.benefits || "x", state: f.state || (f.level === "state" ? "Maharashtra" : "") });
      const m = matchScheme({ ...data, isActive: true }, {}); // empty person -> nothing known
      const rules = data.rules;
      return { count: Object.keys(rules).length, rules, unknown: m.unknown };
    } catch {
      return null;
    }
  }, [f]);

  const fillWithAi = async () => {
    setAiBusy(true);
    setAiMsg("");
    try {
      const token = await getIdToken();
      const res = await fetch("/api/ai-scheme", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: "extract", text: aiText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      const filled = schemeToForm({ ...data.scheme, id: "" }, DOC_IDS);
      setF((x) => ({ ...filled, id: x.isNew ? "" : x.id, isNew: x.isNew, createdAt: x.createdAt }));
      setAiMsg("Form filled by AI. Please check every field before saving.");
    } catch (err) {
      setAiMsg(`AI could not read it: ${err.message}`);
    }
    setAiBusy(false);
  };

  const submit = async (e, force = false) => {
    e?.preventDefault();
    setError("");
    let out;
    try {
      out = formToScheme(f);
    } catch (err) {
      setError(err.message);
      return;
    }
    const found = findDuplicate(out.id, out.data.name, existing, f.isNew ? null : f.id);
    if (found && (found.type === "exact" || !force)) {
      setDup(found);
      return;
    }
    setSaving(true);
    try {
      await onSave(out.id, out.data, f);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{f.isNew ? "Add new scheme" : `Edit: ${f.name}`}</h2>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>

      {/* Fill with AI */}
      <section className="flex flex-col gap-2 rounded-xl bg-brand-soft p-4">
        <span className="font-semibold">Fill with AI (optional)</span>
        <p className="text-sm text-muted">Open the scheme&apos;s official page, select all text (Ctrl + A), copy, paste here and click Fill. Then check every field.</p>
        <textarea className="input min-h-24 py-2 text-sm" value={aiText} onChange={(e) => setAiText(e.target.value)} placeholder="Paste official scheme text, or just an official .gov.in / .nic.in link (web page or PDF)…" />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={fillWithAi} disabled={aiBusy || !aiText.trim()}>{aiBusy ? "Reading…" : "Fill with AI"}</button>
          {aiMsg && <span className="text-sm">{aiMsg}</span>}
        </div>
      </section>

      {/* 1. Basic details */}
      <Section title="1. Basic details">
        <Field label="Scheme name *"><input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. PM-KISAN Samman Nidhi" /></Field>
        <Field label="Ministry / department"><input className="input" value={f.ministry} onChange={(e) => set("ministry", e.target.value)} placeholder="e.g. Ministry of Agriculture" /></Field>
        <Field label="Level *">
          <div className="grid grid-cols-2 gap-2">
            {["central", "state"].map((l) => (
              <label key={l} className="choice"><input type="radio" className="sr-only-input" checked={f.level === l} onChange={() => set("level", l)} name="level" />{l === "central" ? "Central" : "State"}</label>
            ))}
          </div>
        </Field>
        {f.level === "state" && (
          <Field label="State *">
            <select className="input" value={f.state} onChange={(e) => set("state", e.target.value)}>
              <option value="">Select…</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        )}
        <Field label="Category *">
          <select className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>
            <option value="">Select…</option>
            {SCHEME_CATEGORIES.map((c) => <option key={c} value={c}>{en(`scat.${c}`)}</option>)}
          </select>
        </Field>
        <Field label="Official website link *"><input className="input" type="url" value={f.officialLink} onChange={(e) => set("officialLink", e.target.value)} placeholder="https://…gov.in" /></Field>
        <Field label="Last date (leave empty if open all year)"><input className="input" type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} /></Field>
        <Field label="Information checked on"><input className="input" type="date" value={f.lastVerified} onChange={(e) => set("lastVerified", e.target.value)} /></Field>
        {f.isNew && (
          <Field label="ID (optional – made from the name)"><input className="input" value={f.id} onChange={(e) => set("id", e.target.value)} placeholder="e.g. pm-kisan" /></Field>
        )}
        <label className="flex min-h-11 items-center gap-2 self-end">
          <input type="checkbox" className="h-5 w-5 accent-brand" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          Active (show to users)
        </label>
      </Section>

      {/* 2. Scheme information */}
      <Section title="2. Scheme information" full>
        <Field label="Benefits * (1–2 lines: what people get)"><textarea className="input min-h-20 py-2" value={f.benefits} onChange={(e) => set("benefits", e.target.value)} /></Field>
        <Field label="Description (who it is for)"><textarea className="input min-h-20 py-2" value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <Field label="How to apply (one step per line)"><textarea className="input min-h-28 py-2" value={f.howToApply} onChange={(e) => set("howToApply", e.target.value)} placeholder={"Visit the official website\nFill the form\nUpload documents"} /></Field>
        <Field label="Also check (conditions the form can't check, one per line)"><textarea className="input min-h-20 py-2" value={f.checkAlso} onChange={(e) => set("checkAlso", e.target.value)} placeholder="e.g. Families with a four-wheeler are not eligible" /></Field>
      </Section>

      {/* 3. Documents */}
      <Section title="3. Documents needed" full>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DOC_IDS.map((d) => (
            <label key={d} className="choice"><input type="checkbox" className="h-5 w-5 accent-brand" checked={f.docs.includes(d)} onChange={() => toggle("docs", d)} />{documentsInfo[d].name}</label>
          ))}
        </div>
        <Field label="Other documents (comma separated)"><input className="input" value={f.otherDocs} onChange={(e) => set("otherDocs", e.target.value)} placeholder="e.g. Ration shop receipt, Self declaration" /></Field>
      </Section>

      {/* 4. Eligibility */}
      <Section title="4. Who can apply (eligibility rules)" full>
        <p className="-mt-2 text-sm text-muted">Leave a field empty if the scheme has no limit for it. If nothing is ticked in a group, everyone in that group can apply.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Minimum age"><input className="input" type="number" min="0" value={f.minAge} onChange={(e) => set("minAge", e.target.value)} /></Field>
          <Field label="Maximum age"><input className="input" type="number" min="0" value={f.maxAge} onChange={(e) => set("maxAge", e.target.value)} /></Field>
          <Field label="Max yearly family income (₹)"><input className="input" type="number" min="0" step="1000" value={f.maxIncome} onChange={(e) => set("maxIncome", e.target.value)} placeholder="e.g. 250000" /></Field>
        </div>
        <Checks label="Gender" list={GENDERS} prefix="gender." value={f.genders} onToggle={(v) => toggle("genders", v)} />
        <Checks label="Area" list={AREAS} prefix="area." value={f.areas} onToggle={(v) => toggle("areas", v)} />
        <Checks label="Category (caste)" list={CATEGORIES} prefix="cat." value={f.categories} onToggle={(v) => toggle("categories", v)} />
        <Checks label="Marital status" list={MARITAL} prefix="marital." value={f.maritalStatus} onToggle={(v) => toggle("maritalStatus", v)} />
        <Checks label="Ration card" list={RATION_CARDS} prefix="ration." value={f.rationCards} onToggle={(v) => toggle("rationCards", v)} />
        <Checks label="Occupation" list={OCCUPATIONS} prefix="occ." value={f.occupations} onToggle={(v) => toggle("occupations", v)} />
        {(f.occupations.length === 0 || f.occupations.includes("student")) && (
          <Checks label="Students studying (only for student schemes)" list={STUDENT_LEVELS} prefix="slevel." value={f.studentLevels} onToggle={(v) => toggle("studentLevels", v)} />
        )}
        <Checks label="Special situation (person must have one of these)" list={SPECIAL} prefix="special." value={f.special} onToggle={(v) => toggle("special", v)} />

        <fieldset>
          <legend className="label">Other conditions</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ["excludeTaxPayer", "Not for families that pay income tax"],
              ["excludeGovtEmployee", "Not for families with a government employee"],
              ["noPuccaHouse", "Only for families without a pucca house"],
              ["ownsLand", "Only for people who own farm land"],
              ["daughterUnder10", "Only for families with a daughter under 10"],
              ["minority", "Only for minority communities"],
              ["disability", "Only for persons with disability"],
            ].map(([key, label]) => (
              <label key={key} className="choice"><input type="checkbox" className="h-5 w-5 accent-brand" checked={f[key]} onChange={(e) => set(key, e.target.checked)} />{label}</label>
            ))}
          </div>
        </fieldset>
        {f.disability && (
          <Field label="Minimum disability %"><input className="input sm:w-48" type="number" min="0" max="100" value={f.minDisabilityPercent} onChange={(e) => set("minDisabilityPercent", e.target.value)} /></Field>
        )}

        <details className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer font-semibold">Advanced: &quot;any one of&quot; rules (optional)</summary>
          <p className="my-2 text-sm text-muted">Use when ANY one condition is enough. Example for &quot;SC/ST or women&quot;:</p>
          <pre className="mb-2 rounded bg-page p-2 text-xs">{'[ { "categories": ["sc", "st"] }, { "genders": ["female"] } ]'}</pre>
          <textarea className="input min-h-24 py-2 font-mono text-sm" value={f.anyOfText} onChange={(e) => set("anyOfText", e.target.value)} />
        </details>

        {preview && (
          <div className="rounded-xl bg-page p-3 text-sm">
            <strong>Users will be asked about:</strong>{" "}
            {preview.count === 0 ? "nothing — everyone can apply" : preview.unknown.map((k) => en(`f.${k}`)).join(", ")}
          </div>
        )}
      </Section>

      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 font-semibold text-bad">{error}</p>}

      {dup && (
        <div role="alert" className={`flex flex-col gap-2 rounded-xl p-4 ${dup.type === "exact" ? "bg-bad-soft text-[#7A271A]" : "bg-warn-soft text-[#93370D]"}`}>
          <p className="flex items-center gap-2 font-bold">
            <Icon name="shield" /> {dup.type === "exact" ? "This scheme is already present!" : "A similar scheme is already present"}
          </p>
          <p>Existing scheme: <strong>{dup.scheme.name}</strong> (ID: {dup.scheme.id})</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => onEditExisting(dup.scheme)}>Edit the existing scheme</button>
            {dup.type === "similar" && <button type="button" className="btn" onClick={() => submit(null, true)}>It&apos;s different – save anyway</button>}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary min-w-40" disabled={saving}>{saving ? "Saving…" : f.isNew ? "Add scheme" : "Save changes"}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function Section({ title, children, full }) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="border-b border-line pb-2 text-lg font-bold">{title}</h3>
      <div className={full ? "flex flex-col gap-4" : "grid gap-4 sm:grid-cols-2"}>{children}</div>
    </section>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function Checks({ label, list, prefix, value, onToggle }) {
  return (
    <fieldset>
      <legend className="label">{label} <span className="font-normal text-muted">{value.length === 0 ? "(all)" : ""}</span></legend>
      <div className="flex flex-wrap gap-2">
        {list.map((v) => (
          <label key={v} className="choice">
            <input type="checkbox" className="h-5 w-5 accent-brand" checked={value.includes(v)} onChange={() => onToggle(v)} />
            {en(prefix + v)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
