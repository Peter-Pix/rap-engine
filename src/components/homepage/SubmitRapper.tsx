"use client";

import { useRef, useState } from "react";

type State = "idle" | "sending" | "sent" | "error";

export function SubmitRapper() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);

  const [name, setName] = useState("");
  const [realName, setRealName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [releases, setReleases] = useState("");
  const [links, setLinks] = useState("");
  const [website, setWebsite] = useState(""); // honeypot

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/artist-application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, realName, birthDate, city, email, releases, links, website, role: "rapper" }),
      });
      if (res.ok) {
        setState("sent");
        return;
      }
      if (res.status === 503) {
        setError("Formulář je dočasně mimo provoz. Napiš přímo na info@petrpiskacek.cz (jméno, město, co má vydanýho).");
      } else {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Něco se pokazilo, zkus to znovu.");
      }
      setState("idle");
      submitLock.current = false;
    } catch {
      setError("Síťová chyba, zkus to znovu.");
      setState("idle");
      submitLock.current = false;
    }
  }

  const inputCls =
    "w-full rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-[#c8962e]/60 focus:outline-none transition-colors";

  if (state === "sent") {
    return (
      <div className="rounded-xl border border-[#c8962e]/30 bg-[#c8962e]/5 p-5 text-sm text-white/80">
        Díky! Přihláška je na cestě — projdu ji a ozvu se. 🎤
      </div>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-white/10 hover:border-[#c8962e]/40 transition-colors p-5 text-left group"
      >
        <div className="text-base font-bold text-white group-hover:text-[#c8962e] transition-colors">
          Znáš rappera, co tu chybí?
        </div>
        <div className="text-sm text-white/50 mt-1">
          Přidej ho — jméno, odkud je, co vydal a e-mail pro ověření. Orientačně 2 alba nebo 15+ tracků; výjimky posoudím individuálně.
        </div>
        <div className="text-sm text-[#c8962e] mt-3 font-semibold">Přidat →</div>
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-white/10 p-5 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-white/50">Stage name *</label>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required placeholder="např. Karel" />
        </div>
        <div>
          <label className="text-xs text-white/50">Občanské jméno</label>
          <input className={inputCls} value={realName} onChange={(e) => setRealName(e.target.value)} placeholder="nepovinné" />
        </div>
        <div>
          <label className="text-xs text-white/50">Datum narození</label>
          <input className={inputCls} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} placeholder="RRRR-MM-DD" />
        </div>
        <div>
          <label className="text-xs text-white/50">Odkud je (město) *</label>
          <input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} required placeholder="např. Praha" />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs text-white/50">Tvůj e-mail *</label>
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="kvůli ověření" />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs text-white/50">Co vydal (alba/singly)</label>
          <textarea className={inputCls} value={releases} onChange={(e) => setReleases(e.target.value)} rows={2} placeholder="aspoň 2 alba nebo 15+ tracků" />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs text-white/50">Odkazy (Spotify / YouTube / Deezer)</label>
          <input className={inputCls} value={links} onChange={(e) => setLinks(e.target.value)} placeholder="URL" />
        </div>
      </div>
      {/* honeypot */}
      <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" />
      {error && <div className="text-sm text-red-400">{error}</div>}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={state === "sending"}
          className="rounded-lg bg-[#c8962e] px-5 py-2 text-sm font-bold text-black hover:bg-[#e0a63c] transition-colors disabled:opacity-50"
        >
          {state === "sending" ? "Odesílám…" : "Odeslat"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-white/40 hover:text-white transition-colors">
          Zrušit
        </button>
      </div>
    </form>
  );
}
