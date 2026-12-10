// =============================================================
//  WHERE SCHEMES COME FROM
//  Users always see: built-in schemes (data/schemes.json) + schemes the admin added in Firestore.
//  - A Firestore scheme with the SAME id as a built-in one replaces it (that's how the admin edits it).
//  - A Firestore scheme with isActive: false hides it (that's how the admin removes a built-in one).
// =============================================================

import builtInSchemes from "../../data/schemes.json";

export { builtInSchemes };

/**
 * @param {Array} firestoreSchemes  [{ id, ...data }] straight from Firestore (createdAt may be a Timestamp)
 * @param {{ includeHidden?: boolean }} options  admin panel wants hidden ones too
 */
export function mergeSchemes(firestoreSchemes = [], { includeHidden = false } = {}) {
  const map = new Map();
  for (const s of builtInSchemes) map.set(s.id, { ...s, source: "built-in" });

  for (const fs of firestoreSchemes) {
    const base = map.get(fs.id);
    const createdAtMs = fs.createdAt?.toMillis?.() ?? (typeof fs.createdAtMs === "number" ? fs.createdAtMs : null);
    map.set(fs.id, {
      ...(base || {}),
      ...fs,
      createdAtMs,
      source: base ? "edited" : "admin",
    });
  }

  return [...map.values()].filter((s) => s.name && (includeHidden || s.isActive !== false));
}
