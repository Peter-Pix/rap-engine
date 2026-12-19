"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const ACTIONS = [
  { id: "approve", label: "Schválit", tone: "#2f9e44" },
  { id: "reject", label: "Zamítnout", tone: "#c92a2a" },
  { id: "revoke", label: "Odvolat", tone: "#c92a2a" },
  { id: "request_evidence", label: "Vyžádat důkaz", tone: "#e8590c" },
] as const;

export function DecideForm({ factId }: { factId: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function decide(decision: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await fetch("/api/sentinel/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factId, decision, reason }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Chyba");
        setBusy(false);
        return;
      }
      setDone(data.status);
      setReason("");
      router.refresh();
    } catch {
      setError("Síťová chyba");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <p className="text-xs font-mono uppercase tracking-widest text-white/40 mb-3">Rozhodnutí</p>
      {done && <p className="mb-3 text-xs text-green-400">Zapsáno — nový stav: {done}</p>}
      {error && <p className="mb-3 text-xs text-red-400">{error}</p>}
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Důvod rozhodnutí (povinný pro zamítnutí/odvolání)"
        rows={2}
        className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm outline-none focus:border-[#c8962e]"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {ACTIONS.map((action) => (
          <button
            key={action.id}
            type="button"
            disabled={busy}
            onClick={() => decide(action.id)}
            className="rounded-full border px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
            style={{ borderColor: `${action.tone}88`, color: action.tone }}
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}
