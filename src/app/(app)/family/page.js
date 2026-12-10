"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/Icon";
import ProfileForm from "@/components/ProfileForm";
import { Empty, PageTitle, StatusPill } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { useMatches } from "@/lib/use-matches";

export default function FamilyPage() {
  const { t } = useLang();
  const { family, addMember, updateMember, deleteMember } = useApp();
  const { perPerson } = useMatches();
  const [editing, setEditing] = useState(null); // null | "new" | member object

  if (editing) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        <PageTitle title={t("form.memberTitle")} />
        <ProfileForm
          isMember
          initial={editing === "new" ? {} : editing}
          onCancel={() => setEditing(null)}
          onSave={async (data) => {
            const { id, ...rest } = data;
            if (editing === "new") await addMember(rest);
            else await updateMember(editing.id, rest);
            setEditing(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("fam.title")} sub={t("fam.sub")}>
        <button className="btn btn-primary" onClick={() => setEditing("new")}>
          <Icon name="plus" size={18} /> {t("c.add")}
        </button>
      </PageTitle>

      {family.length === 0 && <Empty>{t("fam.empty")}</Empty>}

      <div className="grid gap-4 md:grid-cols-2">
        {perPerson.map(({ person, results }) => {
          const eligible = results.filter((r) => r.match.status === "eligible");
          const member = family.find((m) => m.id === person.id);
          return (
            <section key={person.id} className="card flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft font-bold text-brand">
                  {(person.name || "?").slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1">
                  <div className="font-bold">{person.name}</div>
                  <div className="text-sm text-muted">
                    {t(`rel.${person.relation || "other"}`)}{person.age ? ` · ${person.age}` : ""}{person.occupation ? ` · ${t(`occ.${person.occupation}`)}` : ""}
                  </div>
                </div>
                {member ? (
                  <div className="flex gap-1">
                    <button className="btn" onClick={() => setEditing(member)}>{t("c.edit")}</button>
                    <button className="btn btn-icon" aria-label={t("c.delete")} onClick={() => confirm(t("fam.deleteConfirm")) && deleteMember(member.id)}>
                      <Icon name="close" size={18} />
                    </button>
                  </div>
                ) : (
                  <Link href="/profile" className="btn">{t("c.edit")}</Link>
                )}
              </div>
              <div className="text-sm font-semibold">{t("dash.schemesCount", { n: eligible.length })}</div>
              <ul className="flex flex-col gap-1.5">
                {eligible.slice(0, 6).map(({ scheme, match }) => (
                  <li key={scheme.id} className="flex items-center justify-between gap-2 text-sm">
                    <Link href={`/schemes/${scheme.id}`} className="text-brand hover:underline">{scheme.name}</Link>
                    <StatusPill status={match.status} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
