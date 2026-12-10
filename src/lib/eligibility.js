// =============================================================
//  ELIGIBILITY ENGINE  (the main logic of the project)
//  Compares a person's profile with each scheme's "rules".
//  For every rule it says: pass (with a reason), fail (with the reason why not), or unknown (detail missing).
//  No AI is used here: rules give exact, explainable answers.
// =============================================================

import { INCOME_RANGES } from "./options.js";

const PASS = "pass";
const FAIL = "fail";
const UNKNOWN = "unknown";

const has = (v) => v !== undefined && v !== null && v !== "";
const rupees = (n) => Number(n).toLocaleString("en-IN");
const keys = (prefix, list) => list.map((x) => `${prefix}${x}`);

function incomeOf(profile) {
  return INCOME_RANGES.find((r) => r.code === profile.incomeRange);
}

const pass = (key, vars) => ({ result: PASS, reason: { key, vars } });
const fail = (key, vars) => ({ result: FAIL, reason: { key, vars } });
const unknown = (field) => ({ result: UNKNOWN, field });

// Each check returns { result, reason?, field? }
// reason = { key, vars } -> turned into words by i18n (reasonText in i18n.js)
// "r.*" keys = why you qualify,  "n.*" keys = why you don't
const CHECKS = {
  minAge: (min, p) => {
    if (!has(p.age)) return unknown("age");
    return Number(p.age) >= min ? pass("r.age", { age: p.age }) : fail("n.minAge", { min, age: p.age });
  },
  maxAge: (max, p) => {
    if (!has(p.age)) return unknown("age");
    return Number(p.age) <= max ? pass("r.age", { age: p.age }) : fail("n.maxAge", { max, age: p.age });
  },
  genders: (list, p) => {
    if (!has(p.gender)) return unknown("gender");
    return list.includes(p.gender) ? pass("r.gender", { gender: `gender.${p.gender}` }) : fail("n.genders", { list: keys("gender.", list) });
  },
  states: (list, p) => {
    if (!list.length) return { result: PASS };
    if (!has(p.state)) return unknown("state");
    return list.includes(p.state) ? pass("r.state", { state: p.state }) : fail("n.states", { list });
  },
  areas: (list, p) => {
    if (!has(p.area)) return unknown("area");
    return list.includes(p.area) ? pass("r.area", { area: `area.${p.area}` }) : fail("n.areas", { list: keys("area.", list) });
  },
  categories: (list, p) => {
    if (!has(p.category)) return unknown("category");
    return list.includes(p.category) ? pass("r.category", { category: `cat.${p.category}` }) : fail("n.categories", { list: keys("cat.", list) });
  },
  minority: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.minority)) return unknown("minority");
    return p.minority ? pass("r.minority") : fail("n.minority");
  },
  maritalStatus: (list, p) => {
    if (!has(p.maritalStatus)) return unknown("maritalStatus");
    return list.includes(p.maritalStatus) ? pass("r.marital", { status: `marital.${p.maritalStatus}` }) : fail("n.marital", { list: keys("marital.", list) });
  },
  disability: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.disability)) return unknown("disability");
    return p.disability ? pass("r.disability") : fail("n.disability");
  },
  minDisabilityPercent: (min, p) => {
    if (p.disability === false) return fail("n.disability");
    if (!has(p.disabilityPercent)) return unknown("disabilityPercent");
    return Number(p.disabilityPercent) >= min
      ? pass("r.disabilityPercent", { pct: p.disabilityPercent })
      : fail("n.disabilityPercent", { min, pct: p.disabilityPercent });
  },
  maxIncome: (max, p) => {
    const range = incomeOf(p);
    if (!range) return unknown("incomeRange");
    if (range.max <= max) return pass("r.income");
    if (range.min >= max) return fail("n.income", { max: rupees(max) });
    return unknown("incomeExact"); // the range crosses the limit
  },
  rationCards: (list, p) => {
    if (!has(p.rationCard)) return unknown("rationCard");
    return list.includes(p.rationCard) ? pass("r.ration", { card: `ration.${p.rationCard}` }) : fail("n.ration", { list: keys("ration.", list) });
  },
  noPuccaHouse: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.ownsPuccaHouse)) return unknown("ownsPuccaHouse");
    return p.ownsPuccaHouse === false ? pass("r.noPucca") : fail("n.pucca");
  },
  daughterUnder10: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.daughterUnder10)) return unknown("daughterUnder10");
    return p.daughterUnder10 ? pass("r.daughter") : fail("n.daughter");
  },
  excludeTaxPayer: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.taxPayerInFamily)) return unknown("taxPayerInFamily");
    return p.taxPayerInFamily === false ? pass("r.noTax") : fail("n.tax");
  },
  excludeGovtEmployee: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.govtEmployeeInFamily)) return unknown("govtEmployeeInFamily");
    return p.govtEmployeeInFamily === false ? pass("r.noGovt") : fail("n.govt");
  },
  occupations: (list, p) => {
    if (!has(p.occupation)) return unknown("occupation");
    return list.includes(p.occupation) ? pass("r.occupation", { occupation: `occ.${p.occupation}` }) : fail("n.occupation", { list: keys("occ.", list) });
  },
  studentLevels: (list, p) => {
    if (has(p.occupation) && p.occupation !== "student") return fail("n.studentLevel", { list: keys("slevel.", list) });
    if (!has(p.studentLevel)) return unknown("studentLevel");
    return list.includes(p.studentLevel) ? pass("r.studentLevel", { level: `slevel.${p.studentLevel}` }) : fail("n.studentLevel", { list: keys("slevel.", list) });
  },
  ownsLand: (rule, p) => {
    if (!rule) return { result: PASS };
    if (!has(p.ownsLand)) return unknown("ownsLand");
    return p.ownsLand ? pass("r.land") : fail("n.land");
  },
  special: (list, p) => {
    if (!Array.isArray(p.special)) return unknown("special");
    const hit = list.find((s) => p.special.includes(s));
    return hit ? pass("r.special", { special: `special.${hit}` }) : fail("n.special", { list: keys("special.", list) });
  },
};

export const RULE_NAMES = [...Object.keys(CHECKS), "anyOf"];

function evaluateRules(rules = {}, profile = {}) {
  const reasons = [];
  const failures = [];
  const unknown = [];

  for (const [name, value] of Object.entries(rules)) {
    if (name === "anyOf") continue;
    const check = CHECKS[name];
    if (!check || value === undefined || value === null) continue; // unknown rule names are ignored
    const out = check(value, profile);
    if (out.result === FAIL && out.reason) failures.push(out.reason);
    if (out.result === UNKNOWN && out.field && !unknown.includes(out.field)) unknown.push(out.field);
    if (out.result === PASS && out.reason) reasons.push(out.reason);
  }

  // anyOf: at least ONE of the groups must match (e.g. "SC/ST OR woman")
  if (Array.isArray(rules.anyOf) && rules.anyOf.length) {
    const groups = rules.anyOf.map((g) => evaluateRules(g, profile));
    const fullPass = groups.find((g) => !g.failures.length && g.unknown.length === 0);
    const partial = groups.find((g) => !g.failures.length);
    if (fullPass) reasons.push(...fullPass.reasons);
    else if (partial) partial.unknown.forEach((f) => !unknown.includes(f) && unknown.push(f));
    else failures.push({ key: "n.anyOf", parts: groups.map((g) => g.failures[0]).filter(Boolean) });
  }

  return { failures, reasons, unknown };
}

function unique(list) {
  const seen = new Set();
  return list.filter((r) => {
    const id = r.key + JSON.stringify(r.vars || {}) + JSON.stringify(r.parts || []);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * Check one scheme for one person.
 * @returns {{ status: "eligible"|"maybe"|"not", reasons: Array, failures: Array, unknown: string[] }}
 *   eligible = every rule matches          -> reasons  = why you qualify
 *   maybe    = nothing fails, details missing -> unknown = fields to fill in
 *   not      = at least one rule fails      -> failures = why you don't qualify
 */
export function matchScheme(scheme, profile) {
  if (!scheme) return { status: "not", reasons: [], failures: [], unknown: [] };
  if (scheme.isActive === false) return { status: "not", reasons: [], failures: [{ key: "n.inactive" }], unknown: [] };
  const { failures, reasons, unknown } = evaluateRules(scheme.rules || {}, profile || {});
  const status = failures.length ? "not" : unknown.length ? "maybe" : "eligible";
  return { status, reasons: unique(reasons), failures: unique(failures), unknown };
}

/** All schemes with their match result for one person, best matches first. */
export function rankSchemes(schemes, profile) {
  const order = { eligible: 0, maybe: 1, not: 2 };
  return schemes
    .map((scheme) => ({ scheme, match: matchScheme(scheme, profile) }))
    .sort((a, b) => order[a.match.status] - order[b.match.status] || a.scheme.name.localeCompare(b.scheme.name));
}

export function eligibleSchemes(schemes, profile, includeMaybe = false) {
  return rankSchemes(schemes, profile).filter(
    (x) => x.match.status === "eligible" || (includeMaybe && x.match.status === "maybe")
  );
}

/** Keep only rule fields the engine understands (used for AI-made schemes). */
export function cleanRules(rules) {
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) return {};
  const out = {};
  for (const [k, v] of Object.entries(rules)) {
    if (k === "anyOf") {
      if (Array.isArray(v)) {
        const groups = v.map(cleanRules).filter((g) => Object.keys(g).length);
        if (groups.length) out.anyOf = groups;
    }
    } else if (CHECKS[k] && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)) {
      out[k] = v;
    }
  }
  return out;
}

/** Days left until a deadline (ISO date string). Negative = passed. */
export function daysLeft(deadline) {
  if (!deadline) return null;
  const end = new Date(deadline + "T23:59:59");
  return Math.ceil((end - new Date()) / 86400000);
}
