"use client";

import { useRef, useState } from "react";
import { genitive } from "@/lib/content/city-cases";

/**
 * CTA pro interprety a producenty na městských stránkách:
 * „Chceš pomoct spojit scénu?"
 *
 * Formulář odešle přihlášku na /api/artist-application → e-mail správce.
 * Laťka: 2 alba / 15+ tracků. Alternativa: kdo scénu dobře zná a má co ukázat,
 * může napsat — posoudíme individuálně.
 */

interface ArtistApplicationProps {
  cityName: string;
}

type Role = "rapper" | "producent" | "oboji";
type State = "idle" | "sending" | "sent" | "error";

const ROLES: { id: Role; label: string }[] = [
  { id: "rapper", label: "Rapper" },
  { id: "producent", label: "Producent" },
  { id: "oboji", label: "Obojí" },
];

export default function ArtistApplication({ cityName }: ArtistApplicationProps) {
  const city = genitive(cityName);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);

  const [role, setRole] = useState<Role>("rapper");
  const [name, setName] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [email, setEmail] = useState("");
  const [releases, setReleases] = useState("");
  const [links, setLinks] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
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
        body: JSON.stringify({
          role,
          name,
          city: cityName,
          email,
          birthYear,
          releases,
          links,
          photoUrl,
          website,
        }),
      });

      if (res.ok) {
        setState("sent");
        return;
      }

      if (res.status === 503) {
        setError(
          `Formulář je dočasně mimo provoz. Napiš přímo na info@petrpiskacek.cz (jméno, město, co máš vydanýho).`,
        );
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
      <div className="mb-10 rounded-xl border border-[#c8962e]/30 bg-[#c8962e]/[0.06] p-5">
        <p className="text-sm font-semibold text-white">
          Díky, přihláška dorazila. 🎤
        </p>
        <p className="mt-1 text-sm text-white/55">
          Zkontrolujeme, co máš venku, a ozveme se na e-mail.
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="mb-10">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex w-full items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 text-left transition-colors hover:border-[#c8962e]/40"
        >
          <div>
            <p className="text-sm font-bold text-white">
              Chceš pomoct spojit scénu?
            </p>
            <p className="mt-0.5 text-xs text-white/50">
              Jsi rapper nebo producent z {city}? Přidej se do databáze.
            </p>
          </div>
          <span className="text-[#c8962e] transition-transform group-hover:translate-x-1">
            →
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
      <h2 className="mb-1 text-base font-bold text-white">
        Přihláška do databáze — {cityName}
      </h2>
      <p className="mb-4 text-xs text-white/45">
        Laťka: <strong className="text-white/70">2 alba (nebo 15+ tracků)</strong> na
        streamech. Kdo scénu dobře zná a má co ukázat, může napsat i tak — posoudíme
        individuálně.
      </p>

      <form onSubmit={submit} className="space-y-3">
        {/* Role: rapper / producent / obojí */}
        <div>
          <span className="mb-1.5 block text-[11px] font-mono uppercase tracking-wider text-white/45">
            Jsi *
          </span>
          <div className="flex flex-wrap gap-2">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                  role === r.id
                    ? "border-[#c8962e] bg-[#c8962e]/15 text-[#e0a63c]"
                    : "border-white/[0.12] text-white/65 hover:border-white/30"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-white/45">
              Jméno *
            </span>
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={100}
              placeholder="např. Willy Tea"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-white/45">
              Rok narození
            </span>
            <input
              className={inputCls}
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              maxLength={4}
              placeholder="např. 1998"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-white/45">
            Co máš venku (alba / tracky / beaty) *
          </span>
          <textarea
            className={`${inputCls} min-h-[70px]`}
            value={releases}
            onChange={(e) => setReleases(e.target.value)}
            required
            maxLength={2000}
            placeholder="např. 2 alba (Název 2022, Název 2024) + 4 singly"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-white/45">
            Odkazy — odkud tě známe (Spotify / YouTube / SoundCloud)
          </span>
          <input
            className={inputCls}
            value={links}
            onChange={(e) => setLinks(e.target.value)}
            maxLength={800}
            placeholder="https://…"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-white/45">
              Tvůj e-mail * (jen ověření a odpověď)
            </span>
            <input
              className={inputCls}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={150}
              placeholder="ty@email.cz"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-white/45">
              Odkaz na fotku
            </span>
            <input
              className={inputCls}
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              maxLength={400}
              placeholder="https://… (nebo pošleme e-mail)"
            />
          </label>
        </div>

        {/* Honeypot — lidé ho nevidí, boti ano */}
        <input
          type="text"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
        />

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={state === "sending"}
            className="rounded-full bg-[#c8962e] px-6 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#e0a63c] disabled:opacity-50"
          >
            {state === "sending" ? "Odesílám…" : "Odeslat přihlášku"}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-xs text-white/40 hover:text-white/70 transition-colors"
          >
            Zavřít
          </button>
        </div>
      </form>
    </div>
  );
}
