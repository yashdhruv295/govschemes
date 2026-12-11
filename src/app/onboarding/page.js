"use client";

// First-time profile form (also used for "Check Eligibility Again").

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ProfileForm from "@/components/ProfileForm";
import { Loading } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";

export default function OnboardingPage() {
  const { t, lang } = useLang();
  const { user, authLoading, profile, saveProfile } = useApp();
  const router = useRouter();

  // The form is for NEW users. A user who already has a saved profile is sent to the "Welcome back" screen,
  // unless they opened it on purpose with /onboarding?edit=1.
  const [editMode, setEditMode] = useState(null);
  useEffect(() => {
    setEditMode(new URLSearchParams(window.location.search).get("edit") === "1");
  }, []);

  useEffect(() => {
    if (authLoading || editMode === null) return;
    if (!user) router.replace("/login");
    else if (profile && !editMode) router.replace("/welcome");
  }, [authLoading, user, profile, editMode, router]);

  if (authLoading || !user || profile === undefined || editMode === null || (profile && !editMode)) return <Loading full />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <Link href={profile ? "/dashboard" : "/"} className="flex items-center gap-2.5">
          <div className="hero-gradient flex h-10 w-10 items-center justify-center rounded-2xl text-white"><Icon name="logo" size={22} /></div>
          <span className="font-display font-semibold">{t("app.name")}</span>
        </Link>
        {profile && <Link href="/dashboard" className="btn">{t("c.close")}</Link>}
      </div>
      <div className="hero-gradient fade-up relative flex items-center gap-4 overflow-hidden rounded-[24px] p-5 text-white sm:p-6">
        <div className="relative flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl">{t("form.title")}</h1>
          <p className="mt-1 text-[#DCE4F5]">{t("land.how1")}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/family.svg" alt="" width={220} height={140} className="relative hidden w-[220px] sm:block" />
      </div>
      <ProfileForm
        initial={profile || { name: user.displayName || "" }}
        onSave={async (data) => {
          await saveProfile({ ...data, language: lang, phone: user.phoneNumber || null, email: user.email || null });
          router.push("/dashboard");
        }}
      />
    </div>
  );
}
