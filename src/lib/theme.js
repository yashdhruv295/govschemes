"use client";

// Light / dark mode.
// The choice is saved in this browser (localStorage "theme"). With no saved choice, the phone/computer setting is used.
// A tiny script in app/layout.js applies it before the page paints, so there is no white flash.

import { useEffect, useState } from "react";

const EVENT = "themechange";

function current() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem("theme", theme);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function useTheme() {
  const [theme, setTheme] = useState("light");
  useEffect(() => {
    const sync = () => setTheme(current());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return { theme, toggle: () => applyTheme(current() === "dark" ? "light" : "dark") };
}

// Runs in <head> before React loads (keep it tiny and dependency-free)
export const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
