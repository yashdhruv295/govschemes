"use client";

import Icon from "@/components/Icon";
import { useLang } from "@/lib/lang-context";

// Three tiles: total, central and state / UT schemes (built-in + added by admin, updates live)
export default function SchemeStats({ schemes = [], card = true, title = true }) {
  const { t } = useLang();
  const stateSchemes = schemes.filter((s) => s.level === "state");
  const central = schemes.length - stateSchemes.length;
  const states = new Set(stateSchemes.map((s) => s.state || s.rules?.states?.[0]).filter(Boolean)).size;
  const tiles = [
    { n: schemes.length, label: t("login.statTotal"), sub: "", icon: "grid", cls: "bg-brand-soft text-brand" },
    { n: central, label: t("login.statCentral"), sub: t("login.statCentralSub"), icon: "landmark", cls: "bg-ok-soft text-ok" },
    { n: stateSchemes.length, label: t("login.statState"), sub: states === 1 ? t("login.statStates1") : states ? t("login.statStates", { n: states }) : "", icon: "map", cls: "bg-accent-soft text-warn" },
  ];
  return (
    <section className={card ? "card p-5" : ""} aria-label={t("login.statTitle")}>
      {title && <h2 className="mb-3 text-base font-bold">{t("login.statTitle")}</h2>}
      <div className="grid grid-cols-3 gap-2.5">
        {tiles.map((x) => (
          <div key={x.label} className={`flex flex-col items-center rounded-2xl px-2 py-3 text-center ${x.cls}`}>
            <Icon name={x.icon} size={20} />
            <span className="mt-1 font-display text-3xl font-bold leading-tight">{x.n}</span>
            <span className="text-xs font-semibold leading-snug text-ink">{x.label}</span>
            {x.sub && <span className="mt-0.5 text-[11px] leading-snug text-muted">{x.sub}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
