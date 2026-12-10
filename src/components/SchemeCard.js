"use client";

import Link from "next/link";
import Icon from "./Icon";
import { CategoryIcon, ListenButton, StatusPill, WhatsAppShare } from "./ui";
import { useLang } from "@/lib/lang-context";
import { useApp } from "@/lib/app-context";
import { daysLeft } from "@/lib/eligibility";
import { formatDate } from "@/lib/i18n";

/**
 * One scheme in a list.
 * match   = result for the person being viewed ({ status, reasons, unknown })
 * members = optional list of family members who qualify ([{ person }])
 * tr      = translate function for database text (from useTranslated)
 */
export default function SchemeCard({ scheme, match, members = [], tr = (x) => x, isNew = false }) {
  const { t, rt } = useLang();
  const { saved, toggleSaved } = useApp();
  const isSaved = saved.some((s) => s.id === scheme.id);
  const left = daysLeft(scheme.deadline);
  const name = tr(scheme.name);
  const benefits = tr(scheme.benefits);
  const reasons = (match?.reasons || []).slice(0, 3).map(rt);
  const failures = (match?.failures || []).slice(0, 2).map(rt);
  const others = members.filter((m) => m.person.id !== "self");

  return (
    <article className="card-hover fade-up flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex min-w-0 flex-1 gap-3">
          <CategoryIcon category={scheme.category} />
          <div className="min-w-0">
          <h3 className="text-base font-semibold leading-snug">{name}</h3>
          <div className="text-sm text-muted">
            {scheme.level === "state" ? t("s.stateScheme") : t("s.central")} · {t(`scat.${scheme.category}`)}
            {others.length > 0 && <> · {t("s.for", { name: others.map((m) => m.person.name).join(", ") })}</>}
          </div>
          </div>
        </div>
        <span className="flex flex-wrap items-start gap-1.5 self-start">
          {(isNew || (scheme.createdAtMs && Date.now() - scheme.createdAtMs < 30 * 86400000)) && (
            <span className="pill bg-ok-soft text-ok">{t("dash.newBadge")}</span>
          )}
          {scheme.aiGenerated && !scheme.reviewed && <span className="pill bg-[#F4EBFF] text-[#6941C6]">AI</span>}
          {match && <StatusPill status={match.status} />}
        </span>
      </div>

      <p className="text-sm">
        <span className="font-semibold">{t("s.benefits")}:</span> {benefits}
      </p>

      {match?.status === "eligible" && reasons.length > 0 && (
        <div className="flex gap-2 rounded-xl border border-ok/15 bg-ok-soft/60 px-3 py-2 text-sm">
          <Icon name="tick" size={18} strokeWidth={2.5} className="mt-0.5 text-ok" />
          <span><strong>{t("s.why")}</strong> {reasons.join(" · ")}</span>
        </div>
      )}
      {match?.status === "not" && failures.length > 0 && (
        <div className="flex gap-2 rounded-xl border border-bad/10 bg-bad-soft px-3 py-2 text-sm text-[#7A271A]">
          <Icon name="cross" size={18} className="mt-0.5 text-bad" />
          <span><strong>{t("s.whyNot")}</strong> {failures.join(" · ")}</span>
        </div>
      )}
      {match?.status === "maybe" && (
        <div className="rounded-xl border border-warn/15 bg-warn-soft/70 px-3 py-2 text-sm text-[#93370D]">
          <strong>{t("s.missing")}</strong> {match.unknown.map((f) => t(`f.${f}`)).join(", ")}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className={`mr-auto text-sm ${left !== null && left <= 30 ? "font-semibold text-warn" : "text-muted"}`}>
          {scheme.deadline ? t("s.deadline", { date: formatDate(scheme.deadline) }) : t("s.openAllYear")}
        </span>
        <Link href={`/schemes/${scheme.id}`} className="btn btn-primary">{t("c.viewDetails")} <Icon name="arrow" size={16} /></Link>
        <button type="button" className={`btn ${isSaved ? "border-brand-2 bg-brand-soft text-brand" : ""}`} onClick={() => toggleSaved(scheme.id)} aria-pressed={isSaved}>
          <Icon name="bookmark" size={18} /> {isSaved ? t("c.saved") : t("c.saveScheme")}
        </button>
        <WhatsAppShare title={name} text={benefits} url={scheme.officialLink} compact />
        <ListenButton text={`${name}. ${benefits}`} />
      </div>
    </article>
  );
}
