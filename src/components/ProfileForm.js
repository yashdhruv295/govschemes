"use client";

// 5-step profile form. Used for the user's own profile and for family members.
// For family members, household details (income, ration card, state…) come from the main profile.

import { useState } from "react";
import Icon from "./Icon";
import { useLang } from "@/lib/lang-context";
import {
  STATES, districtsFor, matchDistrict, GENDERS, AREAS, CATEGORIES, MARITAL, RATION_CARDS, INCOME_RANGES,
  OCCUPATIONS, STUDENT_LEVELS, EDUCATION_LEVELS, SPECIAL,
} from "@/lib/options";

const RELATIONS = ["spouse", "son", "daughter", "father", "mother", "grandparent", "sibling", "other"];

export default function ProfileForm({ initial = {}, isMember = false, onSave, onCancel }) {
  const { t } = useLang();
  // A district typed by hand earlier ("surat") is matched to the list spelling ("Surat")
  const [data, setData] = useState(() => ({
    special: [],
    ...initial,
    ...(initial.district ? { district: matchDistrict(initial.state, initial.district) || initial.district } : {}),
  }));
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field, value) => setData((d) => ({ ...d, [field]: value }));

  // New state -> keep the district only if it belongs to that state
  const changeState = (state) =>
    setData((d) => ({ ...d, state, district: matchDistrict(state, d.district) || "" }));

  const steps = isMember
    ? ["step.basic", "step.social", "step.work", "step.special"]
    : ["step.basic", "step.social", "step.money", "step.work", "step.special"];
  const current = steps[step];
  const last = step === steps.length - 1;

  const validate = () => {
    if (current === "step.basic") {
      if (!data.name?.trim() || !data.age || !data.gender || (!isMember && !data.state)) {
        return `${t("f.name")}, ${t("f.age")}, ${t("f.gender")}${isMember ? "" : `, ${t("f.state")}`} *`;
      }
    }
    if (current === "step.money" && !data.incomeRange) return `${t("f.incomeRange")} *`;
    if (current === "step.work" && !data.occupation) return `${t("f.occupation")} *`;
    return "";
  };

  const next = async (e) => {
    e.preventDefault();
    const msg = validate();
    if (msg) return setError(msg);
    setError("");
    if (!last) return setStep((s) => s + 1);
    setSaving(true);
    try {
      const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== ""));
      clean.age = Number(clean.age);
      if (clean.disabilityPercent) clean.disabilityPercent = Number(clean.disabilityPercent);
      if (clean.familySize) clean.familySize = Number(clean.familySize);
      if (clean.landAcres) clean.landAcres = Number(clean.landAcres);
      if (clean.marksPercent) clean.marksPercent = Number(clean.marksPercent);
      await onSave(clean);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={next} className="card fade-up flex flex-col gap-5 p-5 sm:p-7">
      <div>
        <div className="mb-2 flex justify-between text-sm text-muted">
          <span className="font-semibold text-ink">{t(current)}</span>
          <span>{t("form.progress", { n: step + 1, total: steps.length })}</span>
        </div>
        <div className="h-2 rounded-full bg-line">
          <div className="h-2 rounded-full bg-gradient-to-r from-brand to-brand-2 transition-all duration-500" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
      </div>

      {current === "step.basic" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Text label={t("f.name")} value={data.name} onChange={(v) => set("name", v)} required autoComplete="name" />
          {isMember && <Select label={t("f.relation")} value={data.relation} onChange={(v) => set("relation", v)} options={RELATIONS} prefix="rel." />}
          <Text label={t("f.age")} type="number" min="0" max="120" value={data.age} onChange={(v) => set("age", v)} required inputMode="numeric" />
          <Choices label={t("f.gender")} value={data.gender} onChange={(v) => set("gender", v)} options={GENDERS} prefix="gender." />
          {!isMember && (
            <>
              <Select label={t("f.state")} value={data.state} onChange={(v) => changeState(v)} options={STATES} raw />
              <DistrictField key={data.state || "none"} state={data.state} value={data.district} onChange={(v) => set("district", v)} />
              <Choices label={t("f.area")} value={data.area} onChange={(v) => set("area", v)} options={AREAS} prefix="area." />
            </>
          )}
        </div>
      )}

      {current === "step.social" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {!isMember && (
            <>
              <Choices label={t("f.category")} value={data.category} onChange={(v) => set("category", v)} options={CATEGORIES} prefix="cat." />
              <YesNo label={t("f.minority")} value={data.minority} onChange={(v) => set("minority", v)} />
            </>
          )}
          <Select label={t("f.maritalStatus")} value={data.maritalStatus} onChange={(v) => set("maritalStatus", v)} options={MARITAL} prefix="marital." />
          <YesNo label={t("f.disability")} value={data.disability} onChange={(v) => set("disability", v)} />
          {data.disability && (
            <Text label={t("f.disabilityPercent")} type="number" min="0" max="100" value={data.disabilityPercent} onChange={(v) => set("disabilityPercent", v)} inputMode="numeric" />
          )}
        </div>
      )}

      {current === "step.money" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Choices label={t("f.incomeRange")} value={data.incomeRange} onChange={(v) => set("incomeRange", v)} options={INCOME_RANGES.map((r) => r.code)} prefix="income." />
          <Choices label={t("f.rationCard")} value={data.rationCard} onChange={(v) => set("rationCard", v)} options={RATION_CARDS} prefix="ration." />
          <YesNo label={t("f.ownsPuccaHouse")} value={data.ownsPuccaHouse} onChange={(v) => set("ownsPuccaHouse", v)} />
          <Text label={t("f.familySize")} type="number" min="1" max="30" value={data.familySize} onChange={(v) => set("familySize", v)} inputMode="numeric" />
          <YesNo label={t("f.daughterUnder10")} value={data.daughterUnder10} onChange={(v) => set("daughterUnder10", v)} />
          <YesNo label={t("f.taxPayerInFamily")} value={data.taxPayerInFamily} onChange={(v) => set("taxPayerInFamily", v)} />
          <YesNo label={t("f.govtEmployeeInFamily")} value={data.govtEmployeeInFamily} onChange={(v) => set("govtEmployeeInFamily", v)} />
        </div>
      )}

      {current === "step.work" && (
        <div className="flex flex-col gap-4">
          <Choices label={t("f.occupation")} value={data.occupation} onChange={(v) => set("occupation", v)} options={OCCUPATIONS} prefix="occ." wide />
          <div className="grid gap-4 sm:grid-cols-2">
            {data.occupation === "student" && (
              <>
                <Select label={t("f.studentLevel")} value={data.studentLevel} onChange={(v) => set("studentLevel", v)} options={STUDENT_LEVELS} prefix="slevel." />
                <Text label={`${t("f.marksPercent")} (${t("c.optional")})`} type="number" min="0" max="100" value={data.marksPercent} onChange={(v) => set("marksPercent", v)} inputMode="numeric" />
              </>
            )}
            {data.occupation === "farmer" && (
              <>
                <YesNo label={t("f.ownsLand")} value={data.ownsLand} onChange={(v) => set("ownsLand", v)} />
                {data.ownsLand && <Text label={t("f.landAcres")} type="number" min="0" step="0.1" value={data.landAcres} onChange={(v) => set("landAcres", v)} inputMode="decimal" />}
              </>
            )}
            {["labourer", "street_vendor", "artisan"].includes(data.occupation) && (
              <YesNo label={t("f.eShram")} value={data.eShram} onChange={(v) => set("eShram", v)} />
            )}
            {["business", "street_vendor", "artisan"].includes(data.occupation) && (
              <YesNo label={t("f.wantsLoan")} value={data.wantsLoan} onChange={(v) => set("wantsLoan", v)} />
            )}
            {data.occupation === "unemployed" && (
              <Select label={t("f.educationLevel")} value={data.educationLevel} onChange={(v) => set("educationLevel", v)} options={EDUCATION_LEVELS} prefix="edu." />
            )}
          </div>
        </div>
      )}

      {current === "step.special" && (
        <fieldset>
          <legend className="label">{t("f.special")}</legend>
          <p className="mb-3 text-sm text-muted">{t("form.specialHint")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {SPECIAL.map((s) => (
              <label key={s} className="choice">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-brand"
                  checked={data.special?.includes(s) || false}
                  onChange={(e) =>
                    set("special", e.target.checked ? [...(data.special || []), s] : (data.special || []).filter((x) => x !== s))
                  }
                />
                {t(`special.${s}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <p className="flex items-center gap-2 rounded-xl bg-page px-3 py-2 text-sm text-muted">
        <Icon name="shield" size={18} className="text-brand" /> {t("form.privacy")}
      </p>
      {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}

      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          {step > 0 && <button type="button" className="btn" onClick={() => setStep((s) => s - 1)}>{t("c.back")}</button>}
          {onCancel && <button type="button" className="btn" onClick={onCancel}>{t("c.cancel")}</button>}
        </div>
        <button type="submit" className="btn btn-primary min-w-32" disabled={saving}>
          {saving ? t("c.loading") : last ? t("c.finish") : t("c.next")}
        </button>
      </div>
    </form>
  );
}

function Text({ label, value, onChange, ...rest }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...rest} />
    </label>
  );
}

// District list for the chosen state, plus "Other" to type a name that is not in the list
const OTHER = "__other__";
function DistrictField({ state, value, onChange }) {
  const { t } = useLang();
  const list = districtsFor(state);
  const listed = matchDistrict(state, value);
  const [typing, setTyping] = useState(() => !!value && !listed);

  if (!state || list.length === 0) {
    return <Text label={t("f.district")} value={value} onChange={onChange} disabled={!state} placeholder={!state ? t("f.districtPickState") : ""} />;
  }
  return (
    <div className="flex flex-col gap-2">
      <label className="block">
        <span className="label">{t("f.district")}</span>
        <select
          className="input"
          value={typing ? OTHER : listed || ""}
          onChange={(e) => {
            if (e.target.value === OTHER) {
              setTyping(true);
              onChange("");
            } else {
              setTyping(false);
              onChange(e.target.value);
            }
          }}
        >
          <option value="">{t("c.select")}</option>
          {list.map((d) => <option key={d} value={d}>{d}</option>)}
          <option value={OTHER}>{t("f.districtOther")}</option>
        </select>
      </label>
      {typing && (
        <input className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={t("f.districtType")} aria-label={t("f.districtType")} autoFocus />
      )}
    </div>
  );
}

function Select({ label, value, onChange, options, prefix = "", raw = false }) {
  const { t } = useLang();
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("c.select")}</option>
        {options.map((o) => (
          <option key={o} value={o}>{raw ? o : t(prefix + o)}</option>
        ))}
      </select>
    </label>
  );
}

function Choices({ label, value, onChange, options, prefix, wide }) {
  const { t } = useLang();
  return (
    <fieldset className={wide ? "" : "sm:col-span-1"}>
      <legend className="label">{label}</legend>
      <div className={`grid gap-2 ${wide ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-2"}`}>
        {options.map((o) => (
          <label key={o} className="choice">
            <input type="radio" className="sr-only-input" checked={value === o} onChange={() => onChange(o)} name={label} />
            {t(prefix + o)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function YesNo({ label, value, onChange }) {
  const { t } = useLang();
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        <label className="choice">
          <input type="radio" className="sr-only-input" checked={value === true} onChange={() => onChange(true)} name={label} />
          {t("c.yes")}
        </label>
        <label className="choice">
          <input type="radio" className="sr-only-input" checked={value === false} onChange={() => onChange(false)} name={label} />
          {t("c.no")}
        </label>
      </div>
    </fieldset>
  );
}
