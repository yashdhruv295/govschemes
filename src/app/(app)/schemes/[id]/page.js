"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import Icon from "@/components/Icon";
import { CategoryIcon, Empty, ListenButton, StatusPill, WhatsAppShare } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { matchScheme } from "@/lib/eligibility";
import { useTranslated } from "@/lib/use-translated";
import { formatDate } from "@/lib/i18n";
import documentsInfo from "@data/documents.json";

export default function SchemeDetail() {
  const { id } = useParams();
  const { t, rt, lang } = useLang();
  const { schemes, people, saved, toggleSaved, addApplication } = useApp();
  const scheme = schemes.find((s) => s.id === id);
  const [applyFor, setApplyFor] = useState("");
  const [added, setAdded] = useState(false);

  const texts = scheme
    ? [scheme.name, scheme.benefits, scheme.description, ...(scheme.howToApply || []), ...(scheme.checkAlso || []),
       ...(scheme.documents || []).map((d) => documentsInfo[d]?.name || d)]
    : [];
  const tr = useTranslated(texts);

  if (!schemes.length) return null;
  if (!scheme) return <Empty>{t("s.notFound")}</Empty>;

  const isSaved = saved.some((s) => s.id === scheme.id);
  const results = people.map((p) => ({ person: p, match: matchScheme(scheme, p) }));

  const markApplied = async () => {
    const person = people.find((p) => p.id === (applyFor || "self"));
    await addApplication({
      schemeId: scheme.id,
      schemeName: scheme.name,
      memberId: person.id,
      memberName: person.name,
      appliedOn: new Date().toISOString().slice(0, 10),
      status: "applied",
      notes: "",
    });
    setAdded(true);
  };

  const readAloud = `${tr(scheme.name)}. ${t("s.benefits")}: ${tr(scheme.benefits)}. ${t("s.howToApply")}: ${(scheme.howToApply || []).map(tr).join(". ")}`;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/schemes" className="text-sm font-semibold text-brand">← {t("list.title")}</Link>

      <section className="card fade-up relative flex flex-col gap-3 overflow-hidden">
        <div className="hero-gradient absolute inset-x-0 top-0 h-1.5" />
        <div className="flex items-center gap-3">
          <CategoryIcon category={scheme.category} size={24} className="h-12 w-12" />
          <div className="text-sm text-muted">
            {scheme.level === "state" ? t("s.stateScheme") : t("s.central")} · {t(`scat.${scheme.category}`)}
          </div>
        </div>
        <h1 className="text-2xl font-bold sm:text-3xl">{tr(scheme.name)}</h1>
        <p className="text-muted">{t("s.ministry")}: {scheme.ministry}</p>
        <p className="text-[15px] leading-relaxed">{tr(scheme.description)}</p>
        <div className="rounded-2xl border border-brand-2/15 bg-gradient-to-r from-brand-soft to-white p-4">
          <div className="text-sm font-bold text-brand">{t("s.benefits")}</div>
          <p className="mt-1">{tr(scheme.benefits)}</p>
        </div>
        <p className={`text-sm font-semibold ${scheme.deadline ? "text-warn" : "text-muted"}`}>
          {scheme.deadline ? t("s.deadline", { date: formatDate(scheme.deadline) }) : t("s.openAllYear")}
        </p>
        <div className="flex flex-wrap gap-2">
          <a href={scheme.officialLink} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            {t("c.officialSite")} <Icon name="external" size={16} />
          </a>
          <button className={`btn ${isSaved ? "border-brand text-brand" : ""}`} onClick={() => toggleSaved(scheme.id)} aria-pressed={isSaved}>
            <Icon name="bookmark" size={18} /> {isSaved ? t("c.saved") : t("c.saveScheme")}
          </button>
          <WhatsAppShare title={tr(scheme.name)} text={tr(scheme.benefits)} url={scheme.officialLink} />
          <ListenButton text={readAloud} />
        </div>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("nav.family")}</h2>
        {results.map(({ person, match }) => (
          <div key={person.id} className="rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{person.name} ({t(`rel.${person.relation || "other"}`)})</span>
              <StatusPill status={match.status} />
            </div>
            {match.status === "eligible" && (
              <p className="mt-1.5 text-sm">
                <strong>{person.id === "self" ? t("s.why") : t("s.whyMember", { name: person.name })}</strong>{" "}
                {match.reasons.map(rt).join(" · ")}
              </p>
            )}
            {match.status === "maybe" && (
              <p className="mt-1.5 text-sm text-[#93370D]">
                <strong>{t("s.missing")}</strong> {match.unknown.map((f) => t(`f.${f}`)).join(", ")}
              </p>
            )}
            {match.status === "not" && (
              <div className="mt-1.5 text-sm text-[#7A271A]">
                <strong>{person.id === "self" ? t("s.whyNot") : t("s.whyNotMember", { name: person.name })}</strong>
                <ul className="mt-1 list-disc pl-5">
                  {match.failures.map((f, i) => <li key={i}>{rt(f)}</li>)}
                </ul>
              </div>
            )}
          </div>
        ))}
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-lg font-bold">{t("s.documents")}</h2>
          <ul className="flex flex-col gap-2">
            {(scheme.documents || []).map((d) => (
              <li key={d} className="flex items-center gap-2 text-[15px]">
                <Icon name="file" size={18} className="text-brand" /> {tr(documentsInfo[d]?.name || d)}
              </li>
            ))}
          </ul>
          <Link href="/documents" className="mt-3 inline-block text-sm font-semibold text-brand">{t("docs.howToGet")} →</Link>
        </section>

        <section className="card">
          <h2 className="mb-3 text-lg font-bold">{t("s.howToApply")}</h2>
          <ol className="flex flex-col gap-2.5">
            {(scheme.howToApply || []).map((step, i) => (
              <li key={i} className="flex gap-3 text-[15px]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">{i + 1}</span>
                <span className="pt-0.5">{tr(step)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {scheme.checkAlso?.length > 0 && (
        <section className="rounded-2xl border border-[#FEC84B] bg-warn-soft p-5">
          <h2 className="mb-2 font-bold text-[#93370D]">{t("s.alsoCheck")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-[15px] text-[#7A2E0E]">
            {scheme.checkAlso.map((c, i) => <li key={i}>{tr(c)}</li>)}
          </ul>
        </section>
      )}

      <section className="card flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          {t("ap.member")}:
          <select className="input w-auto" value={applyFor} onChange={(e) => setApplyFor(e.target.value)}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button className="btn" onClick={markApplied} disabled={added}>
          <Icon name="clipboard" size={18} /> {added ? t("status.applied") + " ✓" : t("s.iApplied")}
        </button>
        {added && <Link href="/applications" className="text-sm font-semibold text-brand">{t("nav.applications")} →</Link>}
      </section>

      <div className="text-sm text-muted">
        <p>{t("s.lastVerified", { date: formatDate(scheme.lastVerified) })}</p>
        {lang !== "en" && <p>{t("s.translated")}</p>}
        <p className="mt-1">{t("s.disclaimer")}</p>
      </div>
    </div>
  );
}
