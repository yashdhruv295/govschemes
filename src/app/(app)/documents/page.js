"use client";

import { useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { Empty, PageTitle } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { useMatches } from "@/lib/use-matches";
import { useTranslated } from "@/lib/use-translated";
import documentsInfo from "@data/documents.json";

export default function DocumentsPage() {
  const { t } = useLang();
  const { schemes, saved, profile, setDocReady } = useApp();
  const { eligibleIds } = useMatches();
  const [open, setOpen] = useState(null);

  // One combined list: each document once, with the schemes that need it
  const docs = useMemo(() => {
    const ids = new Set([...saved.map((s) => s.id), ...eligibleIds]);
    const map = {};
    schemes.filter((s) => ids.has(s.id)).forEach((s) =>
      (s.documents || []).forEach((d) => (map[d] ||= []).push(s.name))
    );
    return Object.entries(map).sort((a, b) => b[1].length - a[1].length);
  }, [schemes, saved, eligibleIds]);

  const tr = useTranslated(docs.flatMap(([d]) => {
    const info = documentsInfo[d] || {};
    return [info.name, info.where, info.how, info.tip].filter(Boolean);
  }));

  const ready = profile.docsReady || [];

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("docs.title")} sub={t("docs.sub")}>
        <span className="pill bg-ok-soft text-ok">{t("dash.docsReady", { a: docs.filter(([d]) => ready.includes(d)).length, b: docs.length })}</span>
      </PageTitle>

      {docs.length === 0 && <Empty>{t("docs.empty")}</Empty>}

      <div className="flex flex-col gap-3">
        {docs.map(([id, needed]) => {
          const info = documentsInfo[id] || { name: id };
          const has = ready.includes(id);
          return (
            <section key={id} className="card flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Icon name={has ? "check" : "cross"} size={22} strokeWidth={2.5} className={has ? "text-ok" : "text-bad"} />
                <h2 className="flex-1 font-bold">{tr(info.name)}</h2>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-5 w-5 accent-ok" checked={has} onChange={(e) => setDocReady(id, e.target.checked)} />
                  {t("docs.have")}
                </label>
                {!has && (
                  <button className="btn" onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id}>
                    {t("docs.howToGet")}
                  </button>
                )}
              </div>
              <p className="text-sm text-muted">{t("docs.neededFor", { list: needed.join(", ") })}</p>
              {open === id && (
                <div className="grid gap-2 rounded-xl bg-page p-3 text-sm">
                  <p><strong>{t("docs.where")}:</strong> {tr(info.where)}</p>
                  <p><strong>{t("docs.howToGet")}:</strong> {tr(info.how)}</p>
                  <p><strong>{t("docs.tips")}:</strong> {tr(info.tip)}</p>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
