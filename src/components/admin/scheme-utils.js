// Helpers for the admin scheme form: convert between a scheme document and the form,
// and find duplicates before saving.

import { cleanRules } from "@/lib/eligibility";

const LIST_RULES = ["genders", "areas", "categories", "maritalStatus", "rationCards", "occupations", "studentLevels", "special"];
const FLAG_RULES = ["minority", "disability", "noPuccaHouse", "daughterUnder10", "ownsLand", "excludeTaxPayer", "excludeGovtEmployee"];

export const EMPTY_FORM = {
  id: "", isNew: true, name: "", ministry: "", level: "central", state: "", category: "", officialLink: "",
  deadline: "", isActive: true, lastVerified: new Date().toISOString().slice(0, 10),
  benefits: "", description: "", howToApply: "", checkAlso: "", docs: [], otherDocs: "",
  minAge: "", maxAge: "", minDisabilityPercent: "", maxIncome: "", anyOfText: "",
  ...Object.fromEntries(LIST_RULES.map((k) => [k, []])),
  ...Object.fromEntries(FLAG_RULES.map((k) => [k, false])),
};

export function schemeToForm(s, knownDocIds) {
  const r = s.rules || {};
  const docs = (s.documents || []).filter((d) => knownDocIds.includes(d));
  const other = (s.documents || []).filter((d) => !knownDocIds.includes(d));
  return {
    ...EMPTY_FORM,
    id: s.id || "",
    isNew: !s.id || String(s.id).startsWith("ai-new"),
    name: s.name || "",
    ministry: s.ministry || "",
    level: s.level === "state" ? "state" : "central",
    state: r.states?.[0] || "",
    category: s.category || "",
    officialLink: s.officialLink || "",
    deadline: s.deadline || "",
    isActive: s.isActive !== false,
    lastVerified: s.lastVerified || EMPTY_FORM.lastVerified,
    benefits: s.benefits || "",
    description: s.description || "",
    howToApply: (s.howToApply || []).join("\n"),
    checkAlso: (s.checkAlso || []).join("\n"),
    docs,
    otherDocs: other.join(", "),
    minAge: r.minAge ?? "",
    maxAge: r.maxAge ?? "",
    minDisabilityPercent: r.minDisabilityPercent ?? "",
    maxIncome: r.maxIncome ?? "",
    anyOfText: r.anyOf ? JSON.stringify(r.anyOf, null, 2) : "",
    ...Object.fromEntries(LIST_RULES.map((k) => [k, Array.isArray(r[k]) ? r[k] : []])),
    ...Object.fromEntries(FLAG_RULES.map((k) => [k, r[k] === true])),
    createdAt: s.createdAt,
  };
}

const lines = (text) => String(text || "").split("\n").map((x) => x.trim()).filter(Boolean);
const num = (v) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? undefined : Number(v));

export function slugify(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

/** Returns { id, data } or throws an Error with a message for the admin. */
export function formToScheme(f) {
  if (!f.name.trim()) throw new Error("Scheme name is required.");
  if (!f.category) throw new Error("Please choose a category.");
  if (!/^https?:\/\/\S+\.\S+/.test(f.officialLink.trim())) throw new Error("Please enter the official website link (starting with https://).");
  if (!f.benefits.trim()) throw new Error("Please write the benefits.");
  if (f.level === "state" && !f.state) throw new Error("Please choose the state for a state scheme.");
  if (num(f.minAge) !== undefined && num(f.maxAge) !== undefined && num(f.minAge) > num(f.maxAge)) {
    throw new Error("Minimum age can't be more than maximum age.");
  }

  const rules = {};
  if (num(f.minAge) !== undefined) rules.minAge = num(f.minAge);
  if (num(f.maxAge) !== undefined) rules.maxAge = num(f.maxAge);
  if (num(f.maxIncome) !== undefined) rules.maxIncome = num(f.maxIncome);
  if (f.level === "state" && f.state) rules.states = [f.state];
  for (const k of LIST_RULES) if (f[k]?.length) rules[k] = f[k];
  for (const k of FLAG_RULES) if (f[k]) rules[k] = true;
  if (num(f.minDisabilityPercent) !== undefined) {
    rules.disability = true;
    rules.minDisabilityPercent = num(f.minDisabilityPercent);
  }
  if (rules.studentLevels && rules.occupations && !rules.occupations.includes("student")) delete rules.studentLevels;
  if (f.anyOfText.trim()) {
    let parsed;
    try {
      parsed = JSON.parse(f.anyOfText);
    } catch {
      throw new Error('"Any one of" rules are not valid JSON.');
    }
    if (!Array.isArray(parsed)) throw new Error('"Any one of" must be a list: [ {...}, {...} ]');
    const cleaned = cleanRules({ anyOf: parsed });
    if (cleaned.anyOf) rules.anyOf = cleaned.anyOf;
  }

  const documents = [...f.docs, ...f.otherDocs.split(",").map((x) => x.trim()).filter(Boolean)];
  const id = f.isNew ? (f.id.trim() ? slugify(f.id) : slugify(f.name)) : f.id;
  if (!id) throw new Error("Could not make an ID from this name. Please type an ID.");

  return {
    id,
    data: {
      name: f.name.trim(),
      ministry: f.ministry.trim(),
      level: f.level,
      category: f.category,
      benefits: f.benefits.trim(),
      description: f.description.trim(),
      documents,
      howToApply: lines(f.howToApply),
      checkAlso: lines(f.checkAlso),
      officialLink: f.officialLink.trim(),
      deadline: f.deadline || null,
      isActive: f.isActive,
      lastVerified: f.lastVerified || new Date().toISOString().slice(0, 10),
      rules,
    },
  };
}

// ---------- Duplicate check ----------
function normalise(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/pradhan\s*mantri/g, "pm")
    .replace(/mukhyamantri|mukhya\s*mantri/g, "cm")
    .replace(/\b(yojana|yojna|scheme|the|of|for|and|programme|program|abhiyan)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * exact   = same ID or same name -> must not save
 * similar = names look almost the same -> ask "save anyway?"
 */
export function findDuplicate(id, name, existing, editingId) {
  const others = existing.filter((s) => s.id !== editingId);
  const n = normalise(name);
  const exact = others.find((s) => s.id === id || (n && normalise(s.name) === n));
  if (exact) return { type: "exact", scheme: exact };
  const similar = others.find((s) => {
    const m = normalise(s.name);
    return n.length >= 8 && m.length >= 8 && (m.includes(n) || n.includes(m));
  });
  if (similar) return { type: "similar", scheme: similar };
  return null;
}
