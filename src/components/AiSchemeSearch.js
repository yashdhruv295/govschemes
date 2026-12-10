"use client";

// "Search all government schemes with AI": finds schemes that are NOT in our database
// using Gemini + Google Search, then checks eligibility with the same rule engine.

import { useEffect, useState } from "react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { findDuplicate } from "./admin/scheme-utils";
import Icon from "./Icon";
import { ListenButton, StatusPill, WhatsAppShare } from "./ui";
import { db } from "@/lib/firebase";
import { getIdToken, useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { matchScheme } from "@/lib/eligibility";
import { useTranslated } from "@/lib/use-translated";
import { formatDate } from "@/lib/i18n";

export default function AiSchemeSearch({ initialQuery = "", person }) {
  const { t } = useLang();
  const { profile } = useApp();
  const [query, setQuery] = useState(initialQuery);
  const [state, setState] = useState("idle"); // idle | loading | done | unavailable | error
  const [results, setResults] = useState([]);
  const [sources, setSources] = useState([]);
  const [errorText, setErrorText] = useState("");

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const search = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setState("loading");
    setResults([]);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/ai-scheme", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: "search", query, state: profile?.state || "" }),
      });
      const data = await res.json();
      if (res.status === 503 && data.error === "unavailable") return setState("unavailable");
      if (!res.ok) {
        setErrorText(data.error || "");
        return setState("error");
      }
      setResults(data.schemes || []);
      setSources(data.sources || []);
      setState("done");
    } catch {
      setState("error");
    }
  };

  return (
    <section className="card flex flex-col gap-4 border-dashed border-brand/40">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand"><Icon name="search" /></div>
        <div>
          <h2 className="font-bold">{t("ai.button")}</h2>
          <p className="text-sm text-muted">{t("ai.hint")}</p>
        </div>
      </div>

      <form onSubmit={search} className="flex flex-wrap gap-2">
        <label className="min-w-[220px] flex-1">
          <span className="sr-only">{t("c.search")}</span>
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("top.search")} />
        </label>
        <button className="btn btn-primary" disabled={state === "loading" || !query.trim()}>
          <Icon name="search" size={18} /> {t("c.search")}
        </button>
      </form>

      {state === "loading" && <p className="text-sm text-muted">{t("ai.searching")}</p>}
      {state === "unavailable" && <p className="rounded-xl bg-warn-soft p-3 text-sm text-[#93370D]">{t("ai.unavailable")}</p>}
      {state === "error" && <p className="text-sm font-semibold text-bad">{t("ai.error")} {errorText}</p>}
      {state === "done" && results.length === 0 && <p className="text-sm text-muted">{t("ai.none")}</p>}

      {results.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-bold text-muted">{t("ai.title")}</h3>
          {results.map((s) => <AiSchemeCard key={s.id} scheme={s} person={person || profile} />)}
          {sources.length > 0 && (
            <div className="text-sm">
              <div className="font-semibold">{t("ai.sources")}:</div>
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {sources.map((src, i) => (
                  <li key={i}><a href={src.uri} target="_blank" rel="noopener noreferrer" className="text-brand underline">{src.title}</a></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function AiSchemeCard({ scheme, person }) {
  const { t, rt, lang } = useLang();
  const { isAdmin, schemes } = useApp();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const [dupMsg, setDupMsg] = useState("");
  const match = matchScheme(scheme, person);
  const tr = useTranslated([scheme.name, scheme.benefits, scheme.description, ...scheme.documents, ...scheme.howToApply, ...scheme.checkAlso]);

  const addToDb = async () => {
    const { id: aiId, ...data } = scheme;
    const id = aiId.replace(/^ai-/, "");
    const dup = findDuplicate(id, data.name, schemes, null);
    if (dup?.type === "exact") {
      setDupMsg(`Already present: ${dup.scheme.name}`);
      return;
    }
    await setDoc(doc(db(), "schemes", id), { ...data, reviewed: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    setAdded(true);
  };

  return (
    <article className="flex flex-col gap-2.5 rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <h3 className="text-base font-bold">{tr(scheme.name)}</h3>
          <div className="text-sm text-muted">
            {scheme.level === "state" ? t("s.stateScheme") : t("s.central")} · {t(`scat.${scheme.category}`)}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-1.5">
          <span className="pill bg-[#F4EBFF] text-[#6941C6]">AI</span>
          <StatusPill status={match.status} />
        </div>
      </div>

      <p className="text-xs font-semibold text-[#6941C6]">{t("ai.badge")}</p>
      {scheme.benefits && <p className="text-sm"><span className="font-semibold">{t("s.benefits")}:</span> {tr(scheme.benefits)}</p>}

      {match.status === "eligible" && match.reasons.length > 0 && (
        <p className="rounded-lg bg-page px-3 py-2 text-sm"><strong>{t("s.why")}</strong> {match.reasons.slice(0, 3).map(rt).join(" · ")}</p>
      )}
      {match.status === "not" && (
        <p className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-[#7A271A]"><strong>{t("s.whyNot")}</strong> {match.failures.map(rt).join(" · ")}</p>
      )}
      {match.status === "maybe" && (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-[#93370D]"><strong>{t("s.missing")}</strong> {match.unknown.map((f) => t(`f.${f}`)).join(", ")}</p>
      )}

      {open && (
        <div className="grid gap-3 rounded-xl bg-page p-3 text-sm">
          {scheme.description && <p>{tr(scheme.description)}</p>}
          {scheme.documents.length > 0 && (
            <div><strong>{t("s.documents")}:</strong> {scheme.documents.map(tr).join(", ")}</div>
          )}
          {scheme.howToApply.length > 0 && (
            <div>
              <strong>{t("s.howToApply")}:</strong>
              <ol className="mt-1 list-decimal pl-5">{scheme.howToApply.map((s, i) => <li key={i}>{tr(s)}</li>)}</ol>
            </div>
          )}
          {scheme.checkAlso.length > 0 && (
            <div>
              <strong>{t("s.alsoCheck")}</strong>
              <ul className="mt-1 list-disc pl-5">{scheme.checkAlso.map((s, i) => <li key={i}>{tr(s)}</li>)}</ul>
            </div>
          )}
          {scheme.deadline && <p className="font-semibold text-warn">{t("s.deadline", { date: formatDate(scheme.deadline) })}</p>}
          {lang !== "en" && <p className="text-muted">{t("s.translated")}</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? t("ai.less") : t("ai.more")}
        </button>
        {scheme.officialLink && (
          <a href={scheme.officialLink} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            {t("c.officialSite")} <Icon name="external" size={16} />
          </a>
        )}
        <WhatsAppShare title={tr(scheme.name)} text={tr(scheme.benefits)} url={scheme.officialLink} />
        <ListenButton text={`${tr(scheme.name)}. ${tr(scheme.benefits)}`} />
        {isAdmin && (
          <button type="button" className="btn" onClick={addToDb} disabled={added || Boolean(dupMsg)}>
            <Icon name="plus" size={18} /> {added ? t("ai.added") : t("ai.addToDb")}
          </button>
        )}
        {dupMsg && <span className="text-sm font-semibold text-bad">{dupMsg}</span>}
      </div>
    </article>
  );
}
