"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import SchemeCard from "@/components/SchemeCard";
import Icon from "@/components/Icon";
import { categoryStyle } from "@/lib/category-style";
import AiSchemeSearch from "@/components/AiSchemeSearch";
import { Empty, Loading, PageTitle } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { rankSchemes } from "@/lib/eligibility";
import { useTranslated } from "@/lib/use-translated";
import { SCHEME_CATEGORIES } from "@/lib/options";
import { DICTS } from "@/lib/i18n";

export default function SchemesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SchemesList />
    </Suspense>
  );
}

function SchemesList() {
  const { t } = useLang();
  const { schemes, people } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const [personId, setPersonId] = useState("self");
  const q = params.get("q") || "";
  const cat = params.get("cat") || "";
  const onlyEligible = params.get("eligible") === "1";

  const setParam = (key, value) => {
    const p = new URLSearchParams(params.toString());
    value ? p.set(key, value) : p.delete(key);
    router.replace(`/schemes?${p.toString()}`);
  };

  const person = people.find((p) => p.id === personId) || people[0];

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return rankSchemes(schemes, person).filter(({ scheme, match }) => {
      if (cat && scheme.category !== cat) return false;
      if (onlyEligible && match.status !== "eligible") return false;
      if (!words.length) return true;
      // search in English text + the category name in all languages
      const catNames = Object.values(DICTS).map((d) => d[`scat.${scheme.category}`] || "").join(" ");
      const hay = `${scheme.name} ${scheme.benefits} ${scheme.description} ${scheme.category} ${catNames}`.toLowerCase();
      return words.some((w) => hay.includes(w));
    });
  }, [schemes, person, q, cat, onlyEligible]);

  const tr = useTranslated(list.flatMap(({ scheme }) => [scheme.name, scheme.benefits]));

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("list.title")} sub={t("list.showing", { n: list.length })} />

      <div className="card fade-up flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <button className={`btn rounded-full ${!cat ? "border-brand-2 bg-brand-soft text-brand" : ""}`} onClick={() => setParam("cat", "")}>{t("c.all")}</button>
          {SCHEME_CATEGORIES.map((c) => {
            const st = categoryStyle(c);
            return (
              <button key={c} className={`btn rounded-full pl-2 ${cat === c ? "border-brand-2 bg-brand-soft text-brand" : ""}`} onClick={() => setParam("cat", c)}>
                <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: st.bg, color: st.fg }}><Icon name={st.icon} size={15} /></span>
                {t(`scat.${c}`)}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-semibold">
            {t("list.checkFor")}:
            <select className="input w-auto" value={personId} onChange={(e) => setPersonId(e.target.value)}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({t(`rel.${p.relation || "other"}`)})</option>
              ))}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-brand" checked={onlyEligible} onChange={(e) => setParam("eligible", e.target.checked ? "1" : "")} />
            {t("list.onlyEligible")}
          </label>
          {q && (
            <button className="btn" onClick={() => setParam("q", "")}>“{q}” ✕</button>
          )}
        </div>
      </div>

      {/* When the search finds little in our database, show AI search first */}
      {q && list.length === 0 && <AiSchemeSearch initialQuery={q} person={person} />}

      {list.length === 0 ? (
        !q && <Empty>{t("list.empty")}</Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {list.map(({ scheme, match }) => (
            <SchemeCard key={scheme.id} scheme={scheme} match={match} tr={tr} />
          ))}
        </div>
      )}

      {!(q && list.length === 0) && <AiSchemeSearch initialQuery={q} person={person} />}
    </div>
  );
}
