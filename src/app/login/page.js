"use client";

// Login page.
//  - Users: mobile OTP (Firebase Phone Auth) or Google
//  - Admin: email + password (Firebase Email/Password). Only accounts listed in the "admins" collection can enter.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider, RecaptchaVerifier, signInWithEmailAndPassword, signInWithPhoneNumber, signInWithPopup, signOut,
} from "firebase/auth";
import Icon from "@/components/Icon";
import ThemeToggle from "@/components/ThemeToggle";
import SchemeStats from "@/components/SchemeStats";
import { auth } from "@/lib/firebase";
import { isAdminUser, useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";

export default function LoginPage() {
  const { t } = useLang();
  const { user, authLoading, profile, isAdmin, adminChecked, firebaseConfigured, schemes } = useApp();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const verifierRef = useRef(null);

  // admin login
  const [showAdmin, setShowAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminError, setAdminError] = useState("");
  const adminFlow = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("admin") === "1") setShowAdmin(true);
  }, []);

  // Already logged in -> send to the right place
  useEffect(() => {
    // Wait until BOTH the profile and the admin check have really loaded for this user
    if (adminFlow.current || authLoading || !user || profile === undefined || !adminChecked) return;
    if (isAdmin && !profile) router.replace("/admin");
    // Returning user with a saved profile -> "Welcome back" choice screen (no need to fill the form again)
    else router.replace(profile ? "/welcome" : "/onboarding");
  }, [authLoading, user, profile, isAdmin, adminChecked, router]);

  const fail = (err) => {
    console.error(err);
    setError(`${t("login.error")} (${err.code || err.message})`);
    setBusy(false);
  };

  const sendOtp = async (e) => {
    e.preventDefault();
    setError("");
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return setError(t("login.phone") + " – 10 digits");
    setBusy(true);
    try {
      if (!verifierRef.current) {
        verifierRef.current = new RecaptchaVerifier(auth(), "recaptcha-box", { size: "invisible" });
      }
      const result = await signInWithPhoneNumber(auth(), `+91${digits}`, verifierRef.current);
      setConfirm(result);
      setBusy(false);
    } catch (err) {
      verifierRef.current?.clear();
      verifierRef.current = null;
      fail(err);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await confirm.confirm(otp.trim());
    } catch (err) {
      fail(err);
    }
  };

  const google = async () => {
    setError("");
    setBusy(true);
    try {
      await signInWithPopup(auth(), new GoogleAuthProvider());
    } catch (err) {
      fail(err);
    }
  };

  const adminLogin = async (e) => {
    e.preventDefault();
    setAdminError("");
    setBusy(true);
    adminFlow.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth(), email.trim(), password);
      if (await isAdminUser(cred.user.uid)) {
        router.replace("/admin");
      } else {
        await signOut(auth());
        setAdminError(t("adm.notAdmin"));
        adminFlow.current = false;
        setBusy(false);
      }
    } catch (err) {
      adminFlow.current = false;
      const wrong = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"];
      setAdminError(wrong.includes(err.code) ? t("adm.wrong") : `${t("login.error")} (${err.code || err.message})`);
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      {/* Left: illustration panel (hidden on phones) */}
      <aside className="hero-gradient relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:flex">
        <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-white/10" />
        <Link href="/" className="relative flex items-center gap-2.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><Icon name="logo" size={22} /></div>
          <span className="font-display text-lg font-semibold">{t("app.name")}</span>
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/login.svg" alt="" width={420} height={380} className="float relative mx-auto w-full max-w-[420px]" />
        <div className="relative">
          <h2 className="text-2xl font-bold">{t("login.sideTitle")}</h2>
          <ul className="mt-4 flex flex-col gap-2.5 text-[#DCE4F5]">
            {["login.side1", "login.side2", "login.side3"].map((k) => (
              <li key={k} className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15"><Icon name="tick" size={14} strokeWidth={3} /></span>
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="relative flex items-center justify-center p-4 pt-20 sm:p-8 sm:pt-20 lg:pt-8">
      {/* Light / dark mode */}
      <ThemeToggle label className="absolute right-4 top-4 sm:right-8" />
      <div className="stagger flex w-full max-w-md flex-col gap-4">
        <div className="card p-6 sm:p-8">
          <Link href="/" className="mb-6 flex items-center gap-2.5 lg:hidden">
            <div className="hero-gradient flex h-10 w-10 items-center justify-center rounded-2xl text-white"><Icon name="logo" size={22} /></div>
            <span className="font-display text-lg font-semibold">{t("app.name")}</span>
          </Link>
          <h1 className="mb-1 text-3xl font-bold">{t("login.title")}</h1>
          <p className="mb-6 text-muted">{t("app.tagline")}</p>

          {!firebaseConfigured && <p className="mb-4 rounded-xl bg-warn-soft p-3 text-sm text-[#93370D]">{t("login.notConfigured")}</p>}

          {!confirm ? (
            <form onSubmit={sendOtp} className="flex flex-col gap-3">
              <label>
                <span className="label">{t("login.phone")}</span>
                <div className="flex gap-2">
                  <span className="input flex w-16 items-center justify-center bg-page">+91</span>
                  <input className="input" type="tel" inputMode="numeric" autoComplete="tel-national" value={phone}
                    onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
                </div>
              </label>
              <button className="btn btn-primary" disabled={busy || !firebaseConfigured}>{busy ? t("c.loading") : t("login.sendOtp")}</button>
            </form>
          ) : (
            <form onSubmit={verifyOtp} className="flex flex-col gap-3">
              <p className="text-sm text-muted">{t("login.sent", { phone: `+91 ${phone}` })}</p>
              <label>
                <span className="label">{t("login.otp")}</span>
                <input className="input tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} />
              </label>
              <button className="btn btn-primary" disabled={busy || otp.length < 6}>{busy ? t("c.loading") : t("login.verify")}</button>
              <button type="button" className="btn" onClick={() => { setConfirm(null); setOtp(""); }}>{t("login.change")}</button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line" /> {t("login.or")} <span className="h-px flex-1 bg-line" />
          </div>
          <button className="btn w-full" onClick={google} disabled={busy || !firebaseConfigured}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            {t("login.google")}
          </button>

          {error && <p role="alert" className="mt-4 text-sm font-semibold text-bad">{error}</p>}
          <div id="recaptcha-box" />
          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
            Protected by reCAPTCHA · Google{" "}
            <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Privacy</a> &amp;{" "}
            <a className="underline" href="https://policies.google.com/terms" target="_blank" rel="noreferrer">Terms</a>
          </p>
        </div>

        {/* ---------- How many schemes: Central vs State / UT ---------- */}
        <SchemeStats schemes={schemes} />

        {/* ---------- Admin login ---------- */}
        <div className="card">
          {!showAdmin ? (
            <button type="button" className="flex w-full min-h-11 items-center justify-between gap-2 text-left" onClick={() => setShowAdmin(true)}>
              <span className="flex items-center gap-2.5">
                <Icon name="settings" className="text-brand" />
                <span><span className="text-muted">{t("adm.link")}</span> <strong className="text-brand">{t("adm.open")}</strong></span>
              </span>
              <span aria-hidden="true" className="text-brand">→</span>
            </button>
          ) : (
            <form onSubmit={adminLogin} className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="settings" className="text-brand" /> {t("adm.title")}</h2>
              <label>
                <span className="label">{t("adm.email")}</span>
                <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label>
                <span className="label">{t("adm.password")}</span>
                <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </label>
              <button className="btn btn-primary" disabled={busy || !firebaseConfigured}>{busy ? t("c.loading") : t("adm.btn")}</button>
              {adminError && <p role="alert" className="text-sm font-semibold text-bad">{adminError}</p>}
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

