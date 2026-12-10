// All the choices used in the profile form and the eligibility engine.
// "label" keys are translated with t() from i18n.js.

export const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

export const MAHARASHTRA_DISTRICTS = [
  "Ahilyanagar", "Akola", "Amravati", "Beed", "Bhandara", "Buldhana", "Chandrapur",
  "Chhatrapati Sambhajinagar", "Dharashiv", "Dhule", "Gadchiroli", "Gondia", "Hingoli", "Jalgaon",
  "Jalna", "Kolhapur", "Latur", "Mumbai City", "Mumbai Suburban", "Nagpur", "Nanded", "Nandurbar",
  "Nashik", "Palghar", "Parbhani", "Pune", "Raigad", "Ratnagiri", "Sangli", "Satara", "Sindhudurg",
  "Solapur", "Thane", "Wardha", "Washim", "Yavatmal",
];

export const GENDERS = ["male", "female", "transgender"];
export const AREAS = ["rural", "urban"];
export const CATEGORIES = ["general", "obc", "sc", "st", "ews"];
export const MARITAL = ["single", "married", "widow", "divorced"];
export const RATION_CARDS = ["aay", "phh", "normal", "none"];

// Annual family income ranges. min/max are in rupees per year.
export const INCOME_RANGES = [
  { code: "lt1", min: 0, max: 100000 },
  { code: "1to2.5", min: 100000, max: 250000 },
  { code: "2.5to5", min: 250000, max: 500000 },
  { code: "5to8", min: 500000, max: 800000 },
  { code: "gt8", min: 800000, max: Infinity },
];

export const OCCUPATIONS = [
  "student", "farmer", "labourer", "street_vendor", "artisan", "business",
  "unemployed", "homemaker", "salaried", "retired",
];

export const STUDENT_LEVELS = ["school", "11-12", "diploma", "ug", "pg"];
export const EDUCATION_LEVELS = ["none", "below10", "10th", "12th", "diploma", "graduate", "postgraduate"];

export const SPECIAL = ["pregnant", "senior_alone", "ex_serviceman", "orphan", "single_parent", "disaster"];

export const SCHEME_CATEGORIES = [
  "education", "farmers", "women", "health", "housing", "business",
  "pension", "disability", "workers", "insurance", "children",
];

// Fields used to work out "profile complete %"
export const PROFILE_FIELDS = [
  "name", "age", "gender", "state", "district", "area", "category", "maritalStatus",
  "incomeRange", "rationCard", "occupation", "disability", "ownsPuccaHouse",
  "taxPayerInFamily", "govtEmployeeInFamily",
];

export function profileCompletion(profile) {
  if (!profile) return 0;
  const filled = PROFILE_FIELDS.filter((f) => profile[f] !== undefined && profile[f] !== null && profile[f] !== "");
  return Math.round((filled.length / PROFILE_FIELDS.length) * 100);
}
