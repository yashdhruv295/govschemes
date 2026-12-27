"use client";

import Icon from "@/components/Icon";
import { useTheme } from "@/lib/theme";
import { useLang } from "@/lib/lang-context";

/** Sun / moon button that switches light and dark mode. `label` shows the text next to the icon. */
export default function ThemeToggle({ label = false, className = "" }) {
  const { theme, toggle } = useTheme();
  const { t } = useLang();
  const dark = theme === "dark";
  const text = dark ? t("theme.light") : t("theme.dark");
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={text}
      title={text}
      aria-pressed={dark}
      className={`btn ${label ? "" : "btn-icon"} ${className}`}
    >
      <Icon name={dark ? "sun" : "moon"} size={20} />
      {label && <span>{text}</span>}
    </button>
  );
}
