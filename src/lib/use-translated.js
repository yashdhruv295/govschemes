"use client";

// Translates scheme text (from the database) into Hindi/Marathi through /api/translate.
// Results are cached in the browser, so each sentence is translated only once.

import { useEffect, useState } from "react";
import { useLang } from "./lang-context";
import { getIdToken } from "./app-context";

const memory = {};

function cacheGet(lang, text) {
  const k = `${lang}|${text}`;
  if (memory[k]) return memory[k];
  try {
    const v = localStorage.getItem(`tr:${k}`);
    if (v) memory[k] = v;
    return v;
  } catch {
    return null;
  }
}

function cacheSet(lang, text, value) {
  const k = `${lang}|${text}`;
  memory[k] = value;
  try { localStorage.setItem(`tr:${k}`, value); } catch {}
}

/** Returns a function tr(text) giving the translated text (or the original while loading). */
export function useTranslated(texts) {
  const { lang } = useLang();
  const [, setVersion] = useState(0);
  const key = texts.join("\u0001");

  useEffect(() => {
    if (lang === "en") return;
    const missing = [...new Set(texts.filter((x) => x && !cacheGet(lang, x)))];
    if (!missing.length) return;
    let cancelled = false;
    (async () => {
      const token = await getIdToken().catch(() => null);
      if (!token) return;
      for (let i = 0; i < missing.length; i += 20) {
        const chunk = missing.slice(i, i + 20);
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ texts: chunk, target: lang }),
        }).catch(() => null);
        if (!res?.ok) return;
        const data = await res.json();
        if (data.untranslated) return; // Bhashini not configured: keep English
        chunk.forEach((orig, j) => data.texts[j] && cacheSet(lang, orig, data.texts[j]));
        if (!cancelled) setVersion((v) => v + 1);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, key]);

  return (text) => (lang === "en" || !text ? text : cacheGet(lang, text) || text);
}
