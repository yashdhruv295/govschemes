"use client";

import { useMemo } from "react";
import { useApp } from "./app-context";
import { matchScheme, daysLeft } from "./eligibility";

/** Runs the eligibility engine for every family member. */
export function useMatches() {
  const { people, schemes, saved } = useApp();

  return useMemo(() => {
    // perPerson: [{ person, results: [{ scheme, match }] }]
    const perPerson = people.map((person) => ({
      person,
      results: schemes.map((scheme) => ({ scheme, match: matchScheme(scheme, person) })),
    }));

    // For each scheme: who in the family is eligible
    const byScheme = {};
    for (const { person, results } of perPerson) {
      for (const { scheme, match } of results) {
        if (match.status === "eligible") (byScheme[scheme.id] ||= []).push({ person, match });
      }
    }

    const eligibleIds = Object.keys(byScheme);
    const savedIds = saved.map((s) => s.id);
    const relevantIds = new Set([...eligibleIds, ...savedIds]);

    const deadlines = schemes
      .filter((s) => relevantIds.has(s.id) && s.deadline)
      .map((s) => ({ scheme: s, days: daysLeft(s.deadline) }))
      .filter((d) => d.days !== null && d.days >= 0 && d.days <= 30)
      .sort((a, b) => a.days - b.days);

    // Schemes the admin added in the last 30 days (newest first)
    const MONTH = 30 * 86400000;
    const now = Date.now();
    const newSchemes = schemes
      .filter((s) => s.createdAtMs && now - s.createdAtMs <= MONTH)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    // New in the last 7 days AND someone in the family qualifies -> notification
    const newForMe = newSchemes.filter((s) => now - s.createdAtMs <= 7 * 86400000 && byScheme[s.id]);

    return { perPerson, byScheme, eligibleIds, deadlines, newSchemes, newForMe };
  }, [people, schemes, saved]);
}
