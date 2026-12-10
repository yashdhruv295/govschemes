"use client";

// Small shared pieces used on many pages.

import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { categoryStyle } from "@/lib/category-style";
import { useLang } from "@/lib/lang-context";
import { useSpeaker, useVoiceInput } from "@/lib/speech";

export function StatusPill({ status }) {
  const { t } = useLang();
  const style = {
    eligible: "bg-ok-soft text-[#1E6B3E]",
    maybe: "bg-warn-soft text-[#93370D]",
    not: "bg-[#F2F4F7] text-[#475467]",
  }[status];
  return <span className={`pill ${style}`}>{t(`s.${status}`)}</span>;
}

export function AppStatusPill({ status }) {
  const { t } = useLang();
  const style = {
    applied: "bg-brand-soft text-brand",
    pending: "bg-warn-soft text-[#93370D]",
    approved: "bg-ok-soft text-[#1E6B3E]",
    rejected: "bg-bad-soft text-[#912018]",
  }[status] || "bg-page text-ink";
  return <span className={`pill ${style}`}>{t(`status.${status}`)}</span>;
}

export function FraudBanner() {
  const { t } = useLang();
  return (
    <section className="flex gap-3 rounded-[20px] border border-[#FDA29B] bg-gradient-to-br from-bad-soft to-white p-4">
      <span className="icon-tile bg-white text-bad shadow-sm"><Icon name="shield" size={22} /></span>
      <div>
        <h2 className="mb-1 text-base font-bold text-[#912018]">{t("fraud.title")}</h2>
        <p className="text-sm leading-relaxed text-[#5C1A14]">{t("fraud.text")}</p>
      </div>
    </section>
  );
}

export function PageTitle({ title, sub, children }) {
  return (
    <div className="fade-up flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function ListenButton({ text }) {
  const { t, speechLang } = useLang();
  const { speaking, speak, stop } = useSpeaker();
  return (
    <button
      type="button"
      className="btn btn-icon"
      aria-label={speaking ? t("c.stop") : t("c.listen")}
      title={speaking ? t("c.stop") : t("c.listen")}
      onClick={() => (speaking ? stop() : speak(text, speechLang))}
    >
      <Icon name={speaking ? "stop" : "speaker"} size={18} />
    </button>
  );
}

export function VoiceButton({ onText, className = "" }) {
  const { t, speechLang } = useLang();
  const { listening, supported, start, stop } = useVoiceInput(speechLang, onText);
  return (
    <button
      type="button"
      className={`btn btn-icon ${listening ? "border-bad text-bad" : ""} ${className}`}
      aria-label={t("top.voice")}
      title={supported ? (listening ? t("voice.listening") : t("top.voice")) : t("voice.notSupported")}
      onClick={() => (supported ? (listening ? stop() : start()) : alert(t("voice.notSupported")))}
    >
      <Icon name="mic" size={20} className={listening ? "" : "text-brand"} />
    </button>
  );
}

export function WhatsAppShare({ title, text, url, compact = false }) {
  const { t } = useLang();
  const share = () => {
    const msg = `${title}\n${text}\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };
  return (
    <button
      type="button"
      className={`btn ${compact ? "btn-icon" : ""}`}
      onClick={share}
      aria-label={t("c.shareWhatsapp")}
      title={t("c.shareWhatsapp")}
    >
      <Icon name="share" size={18} /> {!compact && t("c.shareWhatsapp")}
    </button>
  );
}

export function InstallButton() {
  const { t } = useLang();
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (installed) return null;

  const click = async () => {
    if (prompt) {
      prompt.prompt();
      await prompt.userChoice;
      setPrompt(null);
    } else {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      alert(ios ? t("install.ios") : t("install.other"));
    }
  };

  return (
    <button type="button" className="btn btn-primary w-full" onClick={click}>
      <Icon name="download" size={18} /> {t("top.install")}
    </button>
  );
}

export function Empty({ children, action }) {
  return (
    <div className="card fade-up flex flex-col items-center gap-3 py-10 text-center text-muted">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/empty.svg" alt="" width={180} height={131} className="float" />
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Grey shimmering boxes shown while a page loads (feels faster than a blank screen). */
export function Loading({ full = false }) {
  const { t } = useLang();
  return (
    <div className={`mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6 ${full ? "min-h-screen" : ""}`} aria-busy="true">
      <span className="sr-only">{t("c.loading")}</span>
      <div className="skeleton h-36 w-full" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}
      </div>
      <div className="skeleton h-56 w-full" />
    </div>
  );
}

/** Coloured icon square for a scheme category. */
export function CategoryIcon({ category, size = 20, className = "" }) {
  const st = categoryStyle(category);
  return (
    <span className={`icon-tile ${className}`} style={{ background: st.bg, color: st.fg }}>
      <Icon name={st.icon} size={size} />
    </span>
  );
}

export function LinkButton({ href, children, primary, className = "" }) {
  return (
    <Link href={href} className={`btn ${primary ? "btn-primary" : ""} ${className}`}>
      {children}
    </Link>
  );
}
