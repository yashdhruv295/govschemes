"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import SchemeCard from "@/components/SchemeCard";
import { CategoryIcon, FraudBanner } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { useMatches } from "@/lib/use-matches";
import { useTranslated } from "@/lib/use-translated";
import { profileCompletion, SCHEME_CATEGORIES } from "@/lib/options";
import { formatDate } from "@/lib/i18n";
import documentsInfo from "@data/documents.json";

export default function Dashboard() {
  const { t } = useLang();
  const { profile, people, saved, applications, schemes } = useApp();
  const { perPerson, byScheme, eligibleIds, deadlines, newSchemes } = useMatches();

  const selfResults = perPerson[0]?.results || [];
  const newIds = useMemo(() => new Set(newSchemes.slice(0, 4).map((s) => s.id)), [newSchemes]);
  const recommended = useMemo(() => {
    // Schemes already shown under "New schemes" are not repeated here
    const selfEligible = selfResults.filter((r) => r.match.status === "eligible" && !newIds.has(r.scheme.id));
    const familyOnly = eligibleIds
      .filter((id) => !newIds.has(id) && !selfEligible.some((r) => r.scheme.id === id))
      .map((id) => {
        const m = byScheme[id][0];
        return { scheme: schemes.find((s) => s.id === id), match: m.match };
      });
    return [...selfEligible, ...familyOnly].slice(0, 4);
  }, [selfResults, eligibleIds, byScheme, schemes, newIds]);

  const newList = newSchemes.slice(0, 4);
  const tr = useTranslated([
    ...recommended.flatMap((r) => [r.scheme.name, r.scheme.benefits]),
    ...newList.flatMap((s) => [s.name, s.benefits]),
    ...deadlines.map((d) => d.scheme.name),
  ]);

  // Documents needed for saved + eligible schemes
  const neededDocs = useMemo(() => {
    const ids = new Set([...eligibleIds, ...saved.map((s) => s.id)]);
    const set = new Set();
    schemes.filter((s) => ids.has(s.id)).forEach((s) => (s.documents || []).forEach((d) => set.add(d)));
    return [...set];
  }, [eligibleIds, saved, schemes]);
  const ready = neededDocs.filter((d) => profile.docsReady?.includes(d));

  const completion = profileCompletion(profile);
  const approved = applications.filter((a) => a.status === "approved").length;

  return (
    <div className="flex flex-col gap-6">
      <section className="hero-gradient fade-up relative flex flex-wrap items-center gap-5 overflow-hidden rounded-[28px] p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -left-16 -top-24 h-64 w-64 rounded-full bg-white/10" />
        <div className="relative flex flex-[1_1_340px] flex-col gap-2">
          <h1 className="text-2xl font-bold sm:text-3xl">{t("dash.hello", { name: profile.name?.split(" ")[0] || "" })}</h1>
          <p className="text-[#DCE4F5]">{t("dash.summary", { count: eligibleIds.length })}</p>
          <div className="mt-1 max-w-md">
            <div className="mb-1.5 flex justify-between text-sm text-[#DCE4F5]">
              <span>{t("dash.profile")}</span><span className="font-bold text-white">{completion}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-white/20"><div className="grow-bar h-2.5 rounded-full bg-gradient-to-r from-[#FDE68A] to-accent" style={{ width: `${completion}%` }} /></div>
            {completion < 100 && <p className="mt-1.5 text-sm text-[#DCE4F5]">{t("dash.profileHint")}</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Link href="/profile" className="btn btn-accent">{t("dash.checkAgain")}</Link>
            <Link href="/schemes?eligible=1" className="btn border-white/40 bg-white/10 text-white hover:bg-white/20">{t("dash.stEligible")} <Icon name="arrow" size={16} /></Link>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/family.svg" alt="" width={300} height={190} className="relative hidden w-[300px] md:block" />
      </section>

      <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat icon="check" tone={["#EAF0FB", "#1F3C88"]} label={t("dash.stEligible")} value={eligibleIds.length} sub={t("dash.stEligibleSub", { n: people.length })} color="text-brand" href="/schemes?eligible=1" />
        <Stat icon="bookmark" tone={["#F3EDFE", "#7C3AED"]} label={t("dash.stSaved")} value={saved.length} sub={t("dash.stSavedSub")} href="/saved" />
        <Stat icon="clipboard" tone={["#E7F6EC", "#15803D"]} label={t("dash.stApps")} value={applications.length} sub={t("dash.stAppsSub", { n: approved })} subColor="text-ok font-semibold" href="/applications" />
        <Stat icon="calendar" tone={["#FFF4E8", "#B45309"]} label={t("dash.stDeadlines")} value={deadlines.length} sub={t("dash.stDeadlinesSub")} color="text-warn" />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t("dash.browse").replace(":", "")}</h2>
        <div className="stagger grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
          {SCHEME_CATEGORIES.map((c) => (
            <Link key={c} href={`/schemes?cat=${c}`} className="card card-hover flex flex-col items-center gap-2 p-3 text-center">
              <CategoryIcon category={c} />
              <span className="text-xs font-semibold">{t(`scat.${c}`)}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-5">
          {newList.length > 0 && (
            <section className="card fade-up flex flex-col gap-3.5 border-ok/40 bg-gradient-to-b from-ok-soft/50 to-white">
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill bg-ok-soft text-ok">{t("dash.newBadge")}</span>
                <h2 className="text-lg font-semibold">{t("dash.newSchemes")}</h2>
              </div>
              {newList.map((s) => {
                const self = perPerson[0]?.results.find((r) => r.scheme.id === s.id);
                return <SchemeCard key={s.id} scheme={s} match={self?.match} members={byScheme[s.id] || []} tr={tr} isNew />;
              })}
            </section>
          )}

          <section className="card flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{t("dash.recommended")}</h2>
              <Link href="/schemes" className="text-sm font-semibold text-brand">{t("dash.seeAll")}</Link>
            </div>
            {recommended.length === 0 && <p className="text-muted">{t("dash.noRecommended")}</p>}
            {recommended.map(({ scheme, match }) => (
              <SchemeCard key={scheme.id} scheme={scheme} match={match} members={byScheme[scheme.id] || []} tr={tr} />
            ))}
          </section>

          <Link href="/chat" className="card card-hover group flex items-center gap-4 bg-gradient-to-r from-accent-soft to-white">
            <div className="icon-tile h-12 w-12 bg-gradient-to-br from-[#F8B26A] to-accent text-white shadow-[0_8px_16px_-8px_rgba(245,158,66,.9)]"><Icon name="chat" /></div>
            <div className="flex-1">
              <div className="font-bold">{t("dash.chatCta")}</div>
              <div className="text-sm text-muted">{t("dash.chatSub")}</div>
            </div>
            <Icon name="arrow" className="text-[#B45309] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <Deadlines deadlines={deadlines} tr={tr} />

          <section className="card flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t("dash.docs")}</h2>
              <span className="text-sm font-semibold text-ok">{t("dash.docsReady", { a: ready.length, b: neededDocs.length })}</span>
            </div>
            <div className="h-2 rounded-full bg-line">
              <div className="grow-bar h-2 rounded-full bg-gradient-to-r from-[#4ADE80] to-ok" style={{ width: `${neededDocs.length ? (ready.length / neededDocs.length) * 100 : 0}%` }} />
            </div>
            {neededDocs.slice(0, 5).map((d) => {
              const has = ready.includes(d);
              return (
                <div key={d} className="flex min-h-9 items-center gap-2.5 text-sm">
                  <Icon name={has ? "check" : "cross"} className={has ? "text-ok" : "text-bad"} strokeWidth={2.5} />
                  <span className="flex-1">{documentsInfo[d]?.name || d}</span>
                </div>
              );
            })}
            <Link href="/documents" className="text-sm font-semibold text-brand">{t("nav.documents")} →</Link>
          </section>

          <section className="card flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t("dash.family")}</h2>
              <Link href="/family" className="text-sm font-semibold text-brand">{t("dash.addMember")}</Link>
            </div>
            {perPerson.map(({ person, results }) => (
              <div key={person.id} className="flex min-h-11 items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-soft to-[#C7D2FE] text-xs font-bold text-brand">
                  {(person.name || "?").slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold">{person.name} ({t(`rel.${person.relation || "other"}`)})</div>
                  <div className="text-xs text-muted">{person.occupation ? t(`occ.${person.occupation}`) : ""}{person.age ? `, ${person.age}` : ""}</div>
                </div>
                <span className="pill bg-brand-soft text-brand">
                  {t("dash.schemesCount", { n: results.filter((r) => r.match.status === "eligible").length })}
                </span>
              </div>
            ))}
          </section>

          <Link href="/help-centres" className="card card-hover group flex items-center gap-3">
            <span className="icon-tile bg-brand-soft text-brand"><Icon name="pin" /></span>
            <span className="flex-1">
              <span className="block font-semibold">{t("dash.helpCentre")}</span>
              <span className="text-sm text-muted">{t("dash.findCentre")}</span>
            </span>
            <Icon name="arrow" className="text-brand transition-transform group-hover:translate-x-1" />
          </Link>

          <FraudBanner />
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, tone, label, value, sub, color = "", subColor = "text-muted", href }) {
  const body = (
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:gap-3">
      <span className="icon-tile" style={{ background: tone[0], color: tone[1] }}><Icon name={icon} /></span>
      <div className="min-w-0">
        <div className="text-sm text-muted">{label}</div>
        <div className={`pop font-display text-3xl font-bold ${color}`}>{value}</div>
        <div className={`text-sm ${subColor}`}>{sub}</div>
      </div>
    </div>
  );
  return href ? <Link href={href} className="card card-hover">{body}</Link> : <div className="card">{body}</div>;
}

function Deadlines({ deadlines, tr }) {
  const { t } = useLang();
  const [permission, setPermission] = useState("default");

  useEffect(() => {
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
  }, []);

  // Show a phone/desktop notification once a day for last dates within 7 days.
  // (Shown when the app is opened. Background push needs Firebase Cloud Messaging + a server: see README.)
  useEffect(() => {
    if (permission !== "granted") return;
    const today = new Date().toDateString();
    deadlines.filter((d) => d.days <= 7).forEach((d) => {
      const key = `notified:${d.scheme.id}`;
      if (localStorage.getItem(key) === today) return;
      const options = { body: t("notif.deadline", { scheme: d.scheme.name, n: d.days }), icon: "/icons/icon-192.png" };
      // Android Chrome only allows notifications through the service worker
      navigator.serviceWorker?.getRegistration()
        .then((reg) => (reg ? reg.showNotification(t("notif.title"), options) : new Notification(t("notif.title"), options)))
        .catch(() => {});
      localStorage.setItem(key, today);
    });
  }, [permission, deadlines, t]);

  return (
    <section className="card flex flex-col gap-3">
      <div className="flex items-center gap-2"><Icon name="calendar" className="text-warn" /><h2 className="text-lg font-semibold">{t("dash.deadlines")}</h2></div>
      {deadlines.length === 0 && <p className="text-sm text-muted">{t("dash.noDeadlines")}</p>}
      {deadlines.slice(0, 4).map((d) => (
        <Link key={d.scheme.id} href={`/schemes/${d.scheme.id}`} className={`flex justify-between gap-3 rounded-xl px-3 py-2.5 ${d.days <= 7 ? "bg-[#FFF4EB]" : "bg-page"}`}>
          <div>
            <div className="text-sm font-semibold">{tr(d.scheme.name)}</div>
            <div className="text-xs text-muted">{formatDate(d.scheme.deadline)}</div>
          </div>
          <span className={`pill self-center ${d.days <= 7 ? "bg-warn text-white" : "bg-line text-[#3A4354]"}`}>
            {d.days === 0 ? t("dash.today") : t("dash.daysLeft", { n: d.days })}
          </span>
        </Link>
      ))}
      {permission === "granted" ? (
        <p className="text-sm text-muted">{t("dash.remindersOn")}</p>
      ) : permission === "default" ? (
        <button className="btn" onClick={() => Notification.requestPermission().then(setPermission)}>
          <Icon name="bell" size={18} /> {t("dash.remindersEnable")}
        </button>
      ) : null}
    </section>
  );
}
