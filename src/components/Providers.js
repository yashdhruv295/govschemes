"use client";

import { useEffect } from "react";
import { LangProvider } from "@/lib/lang-context";
import { AppProvider } from "@/lib/app-context";

export default function Providers({ children }) {
  // Register the service worker -> makes the site installable and work offline (PWA)
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <LangProvider>
      <AppProvider>{children}</AppProvider>
    </LangProvider>
  );
}
