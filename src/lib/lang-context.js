"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { LANGS, translate, reasonText } from "./i18n";

const LangContext = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState("en");
  const [simple, setSimpleState] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("lang");
      if (saved && LANGS.some((l) => l.code === saved)) setLangState(saved);
      setSimpleState(localStorage.getItem("simpleMode") === "1");
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle("simple", simple);
  }, [simple]);

  const setLang = useCallback((code) => {
    setLangState(code);
    try { localStorage.setItem("lang", code); } catch {}
  }, []);

  const setSimple = useCallback((on) => {
    setSimpleState(on);
    try { localStorage.setItem("simpleMode", on ? "1" : "0"); } catch {}
  }, []);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  const rt = useCallback((reason) => reasonText(lang, reason), [lang]); // eligibility reason -> words
  const speechLang = LANGS.find((l) => l.code === lang)?.speech || "en-IN";

  return (
    <LangContext.Provider value={{ lang, setLang, t, rt, speechLang, simple, setSimple }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside LangProvider");
  return ctx;
}
