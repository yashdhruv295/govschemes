"use client";

// Scheme Mitra: AI chat. The browser sends the question + family profile + scheme list
// to our own /api/chat route, which calls Gemini with the secret key.

import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { ListenButton, PageTitle, VoiceButton } from "@/components/ui";
import { getIdToken, useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";
import { useMatches } from "@/lib/use-matches";

export default function ChatPage() {
  const { t, lang } = useLang();
  const { schemes } = useApp();
  const { perPerson } = useMatches();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  // Compact context for the AI: who is in the family and what the rule engine says for each scheme
  const context = useMemo(() => ({
    family: perPerson.map(({ person }) => ({
      name: person.name, relation: person.relation, age: person.age, gender: person.gender,
      occupation: person.occupation, state: person.state,
    })),
    schemes: schemes.map((s) => ({
      name: s.name, category: s.category, benefits: s.benefits, documents: s.documents,
      howToApply: s.howToApply, checkAlso: s.checkAlso, officialLink: s.officialLink, deadline: s.deadline,
      status: Object.fromEntries(perPerson.map(({ person, results }) => [person.name, results.find((r) => r.scheme.id === s.id)?.match.status])),
    })),
  }), [perPerson, schemes]);

  const send = async (text) => {
    const question = (text ?? input).trim();
    if (!question || busy) return;
    const next = [...messages, { role: "user", text: question }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: next, lang, context }),
      });
      const data = await res.json();
      setMessages([...next, { role: "model", text: res.ok ? data.reply : `${t("chat.error")} (${data.error || res.status})` }]);
    } catch {
      setMessages([...next, { role: "model", text: t("chat.error") }]);
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageTitle title={t("chat.title")} sub={t("chat.sub")} />

      <section className="card fade-up flex min-h-[420px] flex-col gap-3 bg-gradient-to-b from-white to-page/40" aria-live="polite">
        <Bubble role="model" text={t("chat.welcome")} />
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {["chat.ex1", "chat.ex2", "chat.ex3"].map((k) => (
              <button key={k} className="btn rounded-full border-brand-2/30 bg-brand-soft/60 text-left text-brand" onClick={() => send(t(k))}>{t(k)}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => <Bubble key={i} role={m.role} text={m.text} />)}
        {busy && <p className="text-sm text-muted">{t("chat.thinking")}</p>}
        <div ref={endRef} />
      </section>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label className="flex-1">
          <span className="sr-only">{t("chat.placeholder")}</span>
          <input className="input min-h-12" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("chat.placeholder")} />
        </label>
        <VoiceButton onText={(text) => send(text)} className="min-h-12 w-12" />
        <button className="btn btn-primary min-h-12" disabled={busy || !input.trim()}>
          <Icon name="send" size={18} /> {t("chat.send")}
        </button>
      </form>
    </div>
  );
}

function Bubble({ role, text }) {
  const mine = role === "user";
  return (
    <div className={`flex max-w-[88%] items-end gap-1.5 ${mine ? "self-end" : "self-start"}`}>
      <div className={`whitespace-pre-wrap px-3.5 py-2.5 text-[15px] leading-relaxed ${
        mine ? "pop rounded-2xl rounded-br-md bg-gradient-to-br from-brand to-brand-2 text-white shadow-[0_8px_18px_-10px_rgba(59,91,219,.9)]" : "pop rounded-2xl rounded-bl-md border border-line bg-page"
      }`}>
        {text}
      </div>
      {!mine && <ListenButton text={text} />}
    </div>
  );
}
