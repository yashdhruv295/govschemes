"use client";

import Link from "next/link";
import SchemeCard from "@/components/SchemeCard";
import { Empty, PageTitle } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { useMatches } from "@/lib/use-matches";
import { matchScheme } from "@/lib/eligibility";
import { useTranslated } from "@/lib/use-translated";

export default function SavedPage() {
  const { t } = useLang();
  const { saved, schemes, profile } = useApp();
  const { byScheme } = useMatches();
  const list = schemes.filter((s) => saved.some((x) => x.id === s.id));
  const tr = useTranslated(list.flatMap((s) => [s.name, s.benefits]));

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("saved.title")} />
      {list.length === 0 ? (
        <Empty action={<Link href="/schemes" className="btn btn-primary">{t("dash.seeAll")}</Link>}>{t("saved.empty")}</Empty>
      ) : (
        list.map((s) => (
          <SchemeCard key={s.id} scheme={s} match={matchScheme(s, profile)} members={byScheme[s.id] || []} tr={tr} />
        ))
      )}
    </div>
  );
}
