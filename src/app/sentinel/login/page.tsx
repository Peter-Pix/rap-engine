"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SentinelLoginPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sentinel/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Neplatný token");
        setBusy(false);
        return;
      }
      router.replace("/sentinel");
      router.refresh();
    } catch {
      setError("Síťová chyba");
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6" style={{ background: "#0b0b0b", color: "#eee" }}>
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/[0.03] p-6">
        <h1 className="text-lg font-bold mb-1">4RAP Sentinel</h1>
        <p className="text-xs text-white/50 mb-5">Privátní Data Integrity Center — přístup jen s operátorským tokenem.</p>
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Operátorský token"
          autoFocus
          className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm outline-none focus:border-[#c8962e]"
        />
        {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={busy || !token}
          className="mt-4 w-full rounded-full bg-[#c8962e] py-2 text-sm font-semibold text-black disabled:opacity-40"
        >
          {busy ? "Ověřuji…" : "Vstoupit"}
        </button>
      </form>
    </main>
  );
}
