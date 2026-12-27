"use client";

// Layout for all logged-in pages: sidebar menu + top bar.
// Sends people to /login if not logged in, and to /onboarding if they have no profile yet.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ThemeToggle from "@/components/ThemeToggle";
import { InstallButton, Loading, VoiceButton } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { LANGS } from "@/lib/i18n";
import { useMatches } from "@/lib/use-matches";

const NAV = [
  { href: "/dashboard", key: "nav.dashboard", icon: "home" },
  { href: "/schemes?eligible=1", key: "nav.eligibility", icon: "check" },
  { href: "/schemes", key: "nav.schemes", icon: "grid" },
  { href: "/profile", key: "nav.profile", icon: "user" },
  { href: "/family", key: "nav.family", icon: "users" },
  { href: "/saved", key: "nav.saved", icon: "bookmark" },
  { href: "/applications", key: "nav.applications", icon: "clipboard" },
  { href: "/documents", key: "nav.documents", icon: "file" },
  { href: "/help-centres", key: "nav.help", icon: "pin" },
  { href: "/chat", key: "nav.chat", icon: "chat" },
];

export default function AppLayout({ children }) {
  const { user, authLoading, profile, isAdmin, logout, firebaseConfigured } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!firebaseConfigured || !user) router.replace("/login");
    else if (profile === null) router.replace("/onboarding");
  }, [authLoading, user, profile, router, firebaseConfigured]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Load every menu page in the background, so clicking them opens instantly
  useEffect(() => {
    if (!user || !profile) return;
    NAV.forEach((item) => router.prefetch(item.href.split("?")[0]));
  }, [user, profile, router]);

  if (authLoading || !user || profile === undefined || profile === null) return <Loading full />;

  return (
    <div className="flex min-h-screen">
      {/* Sidebar: fixed on big screens, slide-in on phones */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[270px] flex-col gap-5 overflow-y-auto border-r border-line/70 bg-white/95 px-4 py-5 shadow-[4px_0_24px_-18px_rgba(31,60,136,.35)] transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Sidebar isAdmin={isAdmin} pathname={pathname} logout={logout} onClose={() => setMenuOpen(false)} />
      </aside>
      {menuOpen && <button aria-label="Close menu" className="fade-in fixed inset-0 z-30 bg-[#0F172A]/40 backdrop-blur-[2px] lg:hidden" onClick={() => setMenuOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMenuOpen(true)} />
        <main key={pathname} className="fade-in mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
        <Footer />
      </div>
    </div>
  );
}

function Sidebar({ isAdmin, pathname, logout, onClose }) {
  const { t, simple, setSimple } = useLang();
  return (
    <>
      <div className="flex items-center gap-2.5 px-1.5">
        <div className="hero-gradient flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-[0_8px_18px_-8px_rgba(59,91,219,.9)]">
          <Icon name="logo" size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display font-semibold leading-tight">{t("app.name")}</div>
          <div className="text-xs text-muted">सरकारी योजना</div>
        </div>
        <button className="btn btn-icon lg:hidden" aria-label={t("c.close")} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>

      <nav aria-label={t("nav.menu")} className="flex flex-col gap-0.5">
        {[...NAV, ...(isAdmin ? [{ href: "/admin", key: "nav.admin", icon: "settings" }] : [])].map((item) => {
          const base = item.href.split("?")[0];
          const active = item.href.includes("?") ? false : pathname === base || (base !== "/dashboard" && pathname.startsWith(base + "/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-[15px] transition-colors ${
                active ? "bg-gradient-to-r from-brand-soft to-white font-semibold text-brand" : "text-[#3A4354] hover:bg-page hover:text-brand"
              }`}
            >
              {active && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-gradient-to-b from-brand to-brand-2" />}
              <Icon name={item.icon} className="transition-transform group-hover:scale-110" />
              {t(item.key)}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2.5 rounded-2xl border border-line bg-page/70 p-3">
        <label className="flex min-h-11 items-center justify-between gap-2 px-1.5 text-sm">
          {t("top.simple")}
          <input type="checkbox" className="h-5 w-5 accent-brand" checked={simple} onChange={(e) => setSimple(e.target.checked)} />
        </label>
        <ThemeToggle label className="w-full" />
        <InstallButton />
        <p className="text-center text-xs text-muted">{t("top.works")}</p>
        <button className="btn" onClick={logout}>
          <Icon name="logout" size={18} /> {t("nav.logout")}
        </button>
      </div>
    </>
  );
}

function Topbar({ onMenu }) {
  const { t, lang, setLang } = useLang();
  const { profile } = useApp();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const { deadlines, newForMe } = useMatches();
  const urgent = deadlines.filter((d) => d.days <= 7);
  const notifCount = urgent.length + newForMe.length;

  const search = (text) => {
    const value = (text ?? q).trim();
    router.push(value ? `/schemes?q=${encodeURIComponent(value)}` : "/schemes");
  };

  const initials = (profile?.name || "?").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <header className="glass sticky top-0 z-20 border-b border-line/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
        <button className="btn btn-icon lg:hidden" aria-label={t("nav.menu")} onClick={onMenu}>
          <Icon name="menu" />
        </button>

        <form className="flex min-w-0 flex-[1_1_220px] gap-2" onSubmit={(e) => { e.preventDefault(); search(); }} role="search">
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#CBD3E1] bg-white px-3">
            <Icon name="search" className="text-muted" />
            <span className="sr-only">{t("c.search")}</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("top.search")}
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
            />
          </label>
          <VoiceButton onText={(text) => { setQ(text); search(text); }} />
        </form>

        <div role="group" aria-label={t("top.language")} className="flex overflow-hidden rounded-xl border border-[#CBD3E1] bg-white">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={`min-h-11 min-w-12 px-2 text-sm font-semibold ${lang === l.code ? "bg-brand text-white" : "text-ink"}`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <button
            type="button"
            className="btn btn-icon relative"
            aria-label={`${t("top.notifications")} (${notifCount})`}
            onClick={() => setShowNotif((v) => !v)}
          >
            <Icon name="bell" />
            {notifCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-bad px-1 text-[11px] font-bold text-white">
                {notifCount}
              </span>
            )}
          </button>
          {showNotif && (
            <div className="pop absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-line bg-white p-3 shadow-[0_20px_40px_-16px_rgba(31,60,136,.35)]">
              <div className="mb-2 font-semibold">{t("notif.title")}</div>
              {notifCount === 0 && <p className="text-sm text-muted">{t("notif.empty")}</p>}
              {newForMe.map((s) => (
                <Link key={`new-${s.id}`} href={`/schemes/${s.id}`} onClick={() => setShowNotif(false)} className="block rounded-lg p-2 text-sm hover:bg-page">
                  <span className="pill mr-1 bg-ok-soft text-ok">{t("dash.newBadge")}</span> {t("notif.newScheme", { scheme: s.name })}
                </Link>
              ))}
              {urgent.map((d) => (
                <Link key={d.scheme.id} href={`/schemes/${d.scheme.id}`} onClick={() => setShowNotif(false)} className="block rounded-lg p-2 text-sm hover:bg-page">
                  {t("notif.deadline", { scheme: d.scheme.name, n: d.days })}
                </Link>
              ))}
            </div>
          )}
        </div>

        <Link href="/profile" aria-label={t("nav.profile")} className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#F8B26A] to-[#F59E42] font-bold text-white shadow-[0_6px_14px_-6px_rgba(245,158,66,.9)] transition-transform hover:scale-105">
          {initials}
        </Link>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useLang();
  return (
    <footer className="mx-auto w-full max-w-6xl border-t border-line px-4 py-4 text-sm text-muted sm:px-6">
      {t("footer.disclaimer")}
    </footer>
  );
}
