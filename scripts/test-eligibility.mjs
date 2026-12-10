// Run: npm run test:eligibility
// Checks the eligibility engine against sample people. Useful for your project report (testing chapter).

import { readFileSync } from "node:fs";
import { matchScheme } from "../src/lib/eligibility.js";
import { reasonText } from "../src/lib/i18n.js";

const schemes = JSON.parse(readFileSync(new URL("../data/schemes.json", import.meta.url)));
const byId = Object.fromEntries(schemes.map((s) => [s.id, s]));

const farmer = {
  name: "Ramesh", age: 45, gender: "male", state: "Maharashtra", area: "rural", category: "obc",
  maritalStatus: "married", incomeRange: "1to2.5", rationCard: "phh", ownsPuccaHouse: false,
  taxPayerInFamily: false, govtEmployeeInFamily: false, occupation: "farmer", ownsLand: true,
  disability: false, daughterUnder10: true, special: [],
};
const student = {
  name: "Rohan", age: 17, gender: "male", state: "Maharashtra", area: "rural", category: "sc",
  incomeRange: "1to2.5", occupation: "student", studentLevel: "11-12", taxPayerInFamily: false,
  govtEmployeeInFamily: false, rationCard: "phh", disability: false, special: [],
};
const richWoman = {
  name: "Anita", age: 35, gender: "female", state: "Maharashtra", area: "urban", category: "general",
  incomeRange: "gt8", occupation: "salaried", taxPayerInFamily: true, govtEmployeeInFamily: false,
  rationCard: "normal", disability: false, special: [],
};
const grandpa = { name: "Shankar", age: 72, gender: "male", state: "Maharashtra", rationCard: "normal" };

const cases = [
  [farmer, "pm-kisan", "eligible"],
  [farmer, "pmay-g", "eligible"],
  [farmer, "pm-jay", "eligible"],
  [farmer, "ssy", "eligible"],
  [farmer, "apy", "not"],              // age 45 > 40
  [farmer, "pm-svanidhi", "not"],
  [student, "post-matric-sc-mh", "eligible"],
  [student, "pm-kisan", "not"],
  [richWoman, "ladki-bahin-mh", "not"], // income and tax payer
  [richWoman, "pmuy", "not"],
  [grandpa, "pm-jay", "eligible"],     // 70+ covered via anyOf
  [grandpa, "ignoaps", "not"],         // normal ration card = not BPL
  [{ age: 30, gender: "female" }, "stand-up-india", "maybe"], // occupation missing
  [{ name: "Vikas", age: 30, gender: "male", category: "general", occupation: "business" }, "stand-up-india", "not"], // anyOf fails
];

let pass = 0;
for (const [person, id, expected] of cases) {
  const m = matchScheme(byId[id], person);
  const ok = m.status === expected;
  if (ok) pass++;
  const why =
    m.status === "eligible" ? m.reasons.map((r) => reasonText("en", r)).join("; ")
    : m.status === "not" ? m.failures.map((r) => reasonText("en", r)).join("; ")
    : "missing: " + m.unknown.join(", ");
  console.log(`${ok ? "PASS" : "FAIL"}  ${person.name || "anon"} -> ${id}: expected ${expected}, got ${m.status}\n      ${why}`);
}
console.log(`\n${pass}/${cases.length} tests passed`);
process.exit(pass === cases.length ? 0 : 1);
