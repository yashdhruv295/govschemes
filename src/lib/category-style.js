// Icon and colours for each scheme category (used on tiles, cards and filters).

export const CATEGORY_STYLE = {
  education: { icon: "book", fg: "#4338CA", bg: "#EEF2FF" },
  farmers: { icon: "sprout", fg: "#15803D", bg: "#E7F6EC" },
  women: { icon: "woman", fg: "#BE185D", bg: "#FDECF4" },
  health: { icon: "heart", fg: "#DC2626", bg: "#FEECEC" },
  housing: { icon: "house", fg: "#B45309", bg: "#FEF3E2" },
  business: { icon: "briefcase", fg: "#0E7490", bg: "#E4F6FA" },
  pension: { icon: "coin", fg: "#A16207", bg: "#FEF7DC" },
  disability: { icon: "access", fg: "#7C3AED", bg: "#F3EDFE" },
  workers: { icon: "hardhat", fg: "#C2410C", bg: "#FFEFE5" },
  insurance: { icon: "umbrella", fg: "#1D4ED8", bg: "#E8F0FE" },
  children: { icon: "child", fg: "#0F766E", bg: "#E3F6F3" },
};

export function categoryStyle(category) {
  return CATEGORY_STYLE[category] || { icon: "grid", fg: "#1F3C88", bg: "#EAF0FB" };
}
