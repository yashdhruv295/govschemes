"use client";

// "Welcome back" screen after login, for users who already have a profile.
// They choose: continue with saved details, or update their profile. No need to fill the form again.

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Icon from "@/components/Icon";
import { Loading } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { useMatches } from "@/lib/use-matches";
import { formatDate } from "@/lib/i18n";

export default function WelcomeBack() {
  const { t } = useLang();
  const { user, authLoading, profile, family, logout } = useApp();
  const { eligibleIds } = useMatches();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login");
    else if (profile === null) router.replace("/onboarding");
  }, [authLoading, user, profile, router]);

  // Open the next pages in the background so the click feels instant
  useEffect(() => {
    router.prefetch("/dashboard");
    router.prefetch("/profile");
  }, [router]);

  if (authLoading || !user || !profile) return <Loading full />;

  const updated = profile.updatedAt?.toDate ? formatDate(profile.updatedAt.toDate()) : null;
  const details = [
    [t("f.age"), profile.age],
    [t("f.gender"), profile.gender && t(`gender.${profile.gender}`)],
    [t("f.state"), [profile.district, profile.state].filter(Boolean).join(", ")],
    [t("f.occupation"), profile.occupation && t(`occ.${profile.occupation}`)],
    [t("f.incomeRange"), profile.incomeRange && t(`income.${profile.incomeRange}`)],
    [t("f.rationCard"), profile.rationCard && t(`ration.${profile.rationCard}`)],
  ].filter(([, v]) => v !== undefined && v !== null && v !== "");

  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="stagger grid w-full max-w-5xl items-center gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col items-center gap-4 text-center lg:items-start lg:text-left">
          <img src="/images/welcome.svg" alt="" width={340} height={250} className="float w-full max-w-[340px]" />
          <h1 className="text-3xl font-bold sm:text-4xl">{t("wb.title", { name: profile.name?.split(" ")[0] || "" })}</h1>
          <p className="text-lg text-muted">{t("wb.sub")}</p>
          <span className="pill gap-1.5 bg-ok-soft px-3 py-1 text-sm text-ok">
            <Icon name="check" size={16} /> {t("wb.match", { n: eligibleIds.length })}
          </span>
        </div>

        <div className="flex flex-col gap-4">
          {/* Saved details */}
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{t("wb.saved")}</h2>
              {updated && <span className="text-xs text-muted">{t("wb.lastUpdated", { date: updated })}</span>}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div className="col-span-2">
                <dt className="text-muted">{t("f.name")}</dt>
                <dd className="font-semibold">{profile.name}</dd>
              </div>
              {details.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {family.length > 0 && (
              <p className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm text-muted">
                <Icon name="users" size={18} className="text-brand" /> {t("wb.familyCount", { n: family.length })}
              </p>
            )}
          </section>

          {/* The two choices */}
          <Link href="/dashboard" className="card card-hover group flex items-center gap-4 border-brand-2/30 bg-gradient-to-r from-brand-soft to-white">
            <span className="icon-tile hero-gradient h-12 w-12 text-white"><Icon name="arrow" size={22} /></span>
            <span className="flex-1">
              <span className="block font-display text-lg font-semibold text-brand">{t("wb.continue")}</span>
              <span className="text-sm text-muted">{t("wb.continueSub")}</span>
            </span>
            <Icon name="arrow" className="text-brand transition-transform group-hover:translate-x-1" />
          </Link>

          <Link href="/profile" className="card card-hover group flex items-center gap-4">
            <span className="icon-tile h-12 w-12 bg-accent-soft text-[#B45309]"><Icon name="user" size={22} /></span>
            <span className="flex-1">
              <span className="block font-display text-lg font-semibold">{t("wb.update")}</span>
              <span className="text-sm text-muted">{t("wb.updateSub")}</span>
            </span>
            <Icon name="arrow" className="text-muted transition-transform group-hover:translate-x-1" />
          </Link>

          <button
            type="button"
            className="self-center text-sm font-semibold text-muted underline-offset-4 hover:text-bad hover:underline"
            onClick={async () => { await logout(); router.replace("/login"); }}
          >
            {t("wb.notYou")}
          </button>
        </div>
      </div>
    </div>
  );
}
