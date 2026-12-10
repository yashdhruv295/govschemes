"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/Icon";
import { AppStatusPill, Empty, PageTitle } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { formatDate } from "@/lib/i18n";

const STATUSES = ["applied", "pending", "approved", "rejected"];

export default function ApplicationsPage() {
  const { t } = useLang();
  const { applications, schemes, people, addApplication, updateApplication, deleteApplication } = useApp();
  const [form, setForm] = useState(null);

  const save = async (e) => {
    e.preventDefault();
    const scheme = schemes.find((s) => s.id === form.schemeId);
    const person = people.find((p) => p.id === form.memberId) || people[0];
    await addApplication({
      schemeId: scheme.id, schemeName: scheme.name, memberId: person.id, memberName: person.name,
      appliedOn: form.appliedOn, status: form.status, notes: form.notes || "",
    });
    setForm(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("ap.title")} sub={t("ap.sub")}>
        <button className="btn btn-primary" onClick={() => setForm({ schemeId: schemes[0]?.id, memberId: "self", appliedOn: new Date().toISOString().slice(0, 10), status: "applied" })}>
          <Icon name="plus" size={18} /> {t("ap.add")}
        </button>
      </PageTitle>

      {form && (
        <form onSubmit={save} className="card grid gap-4 sm:grid-cols-2">
          <label><span className="label">{t("ap.scheme")}</span>
            <select className="input" value={form.schemeId} onChange={(e) => setForm({ ...form, schemeId: e.target.value })}>
              {schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label><span className="label">{t("ap.member")}</span>
            <select className="input" value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label><span className="label">{t("ap.date")}</span>
            <input type="date" className="input" value={form.appliedOn} onChange={(e) => setForm({ ...form, appliedOn: e.target.value })} required />
          </label>
          <label><span className="label">{t("ap.status")}</span>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
            </select>
          </label>
          <label className="sm:col-span-2"><span className="label">{t("ap.notes")} ({t("c.optional")})</span>
            <input className="input" value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Application no. / office visited" />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn btn-primary">{t("c.save")}</button>
            <button type="button" className="btn" onClick={() => setForm(null)}>{t("c.cancel")}</button>
          </div>
        </form>
      )}

      {applications.length === 0 && !form ? (
        <Empty>{t("ap.empty")}</Empty>
      ) : applications.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="p-3 font-semibold">{t("ap.scheme")}</th>
                <th className="p-3 font-semibold">{t("ap.member")}</th>
                <th className="p-3 font-semibold">{t("ap.date")}</th>
                <th className="p-3 font-semibold">{t("ap.status")}</th>
                <th className="p-3 font-semibold">{t("ap.notes")}</th>
                <th className="p-3"><span className="sr-only">{t("c.delete")}</span></th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0">
                  <td className="p-3"><Link href={`/schemes/${a.schemeId}`} className="font-semibold text-brand">{a.schemeName}</Link></td>
                  <td className="p-3">{a.memberName}</td>
                  <td className="p-3">{formatDate(a.appliedOn)}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <AppStatusPill status={a.status} />
                      <select aria-label={t("ap.status")} className="rounded-lg border border-line px-1 py-1 text-xs" value={a.status} onChange={(e) => updateApplication(a.id, { status: e.target.value })}>
                        {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
                      </select>
                    </div>
                  </td>
                  <td className="p-3 text-muted">{a.notes}</td>
                  <td className="p-3">
                    <button className="btn btn-icon" aria-label={t("c.delete")} onClick={() => deleteApplication(a.id)}><Icon name="close" size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
