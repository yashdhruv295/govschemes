"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import Icon from "@/components/Icon";
import { CategoryIcon, FraudBanner } from "@/components/ui";
import { useLang } from "@/lib/lang-context";
import { useApp } from "@/lib/app-context";
import { LANGS } from "@/lib/i18n";
import { SCHEME_CATEGORIES } from "@/lib/options";

export default function Landing() {
  const { t, lang, setLang } = useLang();
  const { user, schemes } = useApp();
  const startHref = user ? "/dashboard" : "/login";

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* Top bar */}
      <header className="glass sticky top-0 z-20 border-b border-line/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="hero-gradient flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-[0_8px_18px_-8px_rgba(59,91,219,.9)]"><Icon name="logo" size={22} /></div>
            <span className="font-display text-lg font-semibold">{t("app.name")}</span>
          </div>
          <div className="flex items-center gap-2">
            <div role="group" aria-label={t("top.language")} className="flex overflow-hidden rounded-xl border border-[#CBD3E1] bg-white">
              {LANGS.map((l) => (
                <button key={l.code} type="button" onClick={() => setLang(l.code)} aria-pressed={lang === l.code}
                  className={`min-h-11 min-w-12 px-2 text-sm font-semibold transition-colors ${lang === l.code ? "bg-brand text-white" : "hover:bg-brand-soft"}`}>
                  {l.label}
                </button>
              ))}
            </div>
            <Link href={startHref} className="btn btn-primary">{user ? t("nav.dashboard") : t("land.login")}</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-16 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        {/* Hero */}
        <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr]">
          <div className="stagger flex flex-col gap-5">
            <span className="pill w-fit gap-1.5 bg-accent-soft px-3 py-1 text-sm text-[#9A4B07]">
              <Icon name="sparkle" size={14} /> {t("land.badge")}
            </span>
            <h1 className="text-4xl font-bold leading-[1.15] sm:text-5xl">
              <span className="bg-gradient-to-r from-brand to-brand-2 bg-clip-text text-transparent">{t("land.title")}</span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted">{t("land.sub")}</p>
            <div className="flex flex-wrap gap-3">
              <Link href={startHref} className="btn btn-accent min-h-12 px-6 text-base">
                {t("land.start")} <Icon name="arrow" size={18} />
              </Link>
              <a href="#how" className="btn min-h-12 px-6 text-base">{t("land.how")}</a>
            </div>
            <div className="grid max-w-lg grid-cols-3 gap-3 pt-2">
              {[
                [`${schemes.length}+`, t("land.statSchemes")],
                ["3", t("land.statLang")],
                ["₹0", t("land.statFree")],
              ].map(([n, label]) => (
                <div key={label} className="rounded-2xl border border-line bg-white/80 p-3 text-center shadow-[var(--shadow-card)]">
                  <div className="font-display text-2xl font-bold text-brand">{n}</div>
                  <div className="text-xs text-muted">{label}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="fade-up relative" style={{ animationDelay: ".15s" }}>
            <img src="/images/hero.svg" alt="" width={560} height={470} className="float mx-auto w-full max-w-[560px]" />
          </div>
        </section>

        {/* Categories */}
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-bold sm:text-3xl">{t("dash.browse").replace(":", "")}</h2>
          <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {SCHEME_CATEGORIES.map((c) => (
              <Link key={c} href={user ? `/schemes?cat=${c}` : "/login"} className="card card-hover flex flex-col items-center gap-2 p-4 text-center">
                <CategoryIcon category={c} size={22} className="h-12 w-12" />
                <span className="text-sm font-semibold">{t(`scat.${c}`)}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-24">
          <h2 className="mb-5 text-2xl font-bold sm:text-3xl">{t("land.how")}</h2>
          <ol className="stagger grid gap-4 sm:grid-cols-3">
            {[["land.how1", "user"], ["land.how2", "check"], ["land.how3", "file"]].map(([k, icon], i) => (
              <li key={k} className="card card-hover relative flex flex-col gap-3 overflow-hidden">
                <span className="absolute -right-3 -top-6 font-display text-[88px] font-bold text-brand-soft">{i + 1}</span>
                <span className="icon-tile relative hero-gradient text-white"><Icon name={icon} /></span>
                <span className="relative text-[15px] font-medium leading-relaxed">{t(k)}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section className="stagger grid gap-4 sm:grid-cols-3">
          {[["land.f1", "land.f1d", "sparkle", "#FFF4E8", "#B45309"], ["land.f2", "land.f2d", "users", "#E7F6EC", "#15803D"], ["land.f3", "land.f3d", "shield", "#EAF0FB", "#1F3C88"]].map(([h, d, icon, bg, fg]) => (
            <div key={h} className="card card-hover">
              <span className="icon-tile" style={{ background: bg, color: fg }}><Icon name={icon} size={22} /></span>
              <h3 className="mt-4 text-lg font-semibold">{t(h)}</h3>
              <p className="mt-1 text-muted">{t(d)}</p>
            </div>
          ))}
        </section>

        {/* Call to action */}
        <section className="hero-gradient relative overflow-hidden rounded-[28px] px-6 py-10 text-white sm:px-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-20 right-40 h-48 w-48 rounded-full bg-accent/20" />
          <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">{t("land.ctaTitle")}</h2>
              <p className="mt-2 text-[#DCE4F5]">{t("land.ctaSub")}</p>
            </div>
            <Link href={startHref} className="btn btn-accent min-h-12 px-6 text-base">{t("land.start")} <Icon name="arrow" size={18} /></Link>
          </div>
        </section>

        <FraudBanner />
        <p className="text-center text-sm text-muted">{t("footer.disclaimer")}</p>
      </main>
    </div>
  );
}
