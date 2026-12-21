import Link from "next/link";
import type { Metadata } from "next";
import { requireAuth, SENTINEL_NOINDEX } from "@/lib/sentinel/auth";
import { getPool, getCounts, listFacts, listCases, listClientErrors } from "@/lib/sentinel/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sentinel — Data Integrity Center", ...SENTINEL_NOINDEX };

export default async function SentinelDashboard() {
  await requireAuth();
  const pool = getPool();
  const [counts, facts, cases, clientErrors] = await Promise.all([
    getCounts(pool),
    listFacts(pool),
    listCases(pool),
    listClientErrors(pool),
  ]);

  return (
    <main className="min-h-screen px-6 py-10" style={{ background: "#0b0b0b", color: "#eee" }}>
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#c8962e]">4rap · private</p>
            <h1 className="text-2xl font-bold">Data Integrity Center</h1>
          </div>
          <form action="/api/sentinel/logout" method="post">
            <button className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-white/60 hover:text-white">
              Odhlásit
            </button>
          </form>
        </header>

        <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(counts.byStatus).map(([status, n]) => (
            <div key={status} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-2xl font-bold tabular-nums">{n}</div>
              <div className="text-xs text-white/45">{status}</div>
            </div>
          ))}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-2xl font-bold tabular-nums">{counts.snapshots}</div>
            <div className="text-xs text-white/45">snapshoty</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-2xl font-bold tabular-nums">{counts.observations}</div>
            <div className="text-xs text-white/45">observationy</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-2xl font-bold tabular-nums">{counts.decisions}</div>
            <div className="text-xs text-white/45">rozhodnutí</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="text-2xl font-bold tabular-nums">{counts.open_cases}</div>
            <div className="text-xs text-white/45">otevřené case</div>
          </div>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-sm font-semibold">Otevřené review case</h2>
          <div className="space-y-2">
            {cases.map((c) => (
              <div key={c.case_id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-4 py-2.5">
                <div>
                  <div className="text-sm">{c.case_id}</div>
                  <div className="text-xs text-white/45">fronta {c.queue} · priorita {c.priority}</div>
                </div>
                <div className="text-xs text-white/45">{c.dependents.length} závislých faktů</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-sm font-semibold">Poslední client-side chyby</h2>
          <div className="space-y-2">
            {clientErrors.map((e) => (
              <div key={e.ts + e.message} className="rounded-lg border border-white/10 bg-white/[0.02] px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-3 text-xs text-white/45">
                  <span>{e.page ?? "—"}</span>
                  <span>{new Date(e.ts).toLocaleString("cs-CZ")}</span>
                </div>
                <div className="mt-1 text-white/80">{e.message}</div>
                {e.digest && <div className="text-xs text-white/40">digest: {e.digest}</div>}
              </div>
            ))}
            {clientErrors.length === 0 && <p className="text-sm text-white/40">Žádné zaznamenané chyby.</p>}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold">Fakty ({facts.length})</h2>
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-white/40">
                <tr>
                  <th className="px-4 py-2">Fakt</th>
                  <th className="px-4 py-2">Subjekt</th>
                  <th className="px-4 py-2">Predikát</th>
                  <th className="px-4 py-2">Hodnota</th>
                  <th className="px-4 py-2">Stav</th>
                  <th className="px-4 py-2 text-right">Důkazy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {facts.map((f) => (
                  <tr key={f.fact_id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2">
                      <Link href={`/sentinel/facts/${f.fact_id}`} className="text-[#c8962e] hover:underline">
                        {f.fact_id}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-white/70">{f.subject}</td>
                    <td className="px-4 py-2 text-white/70">{f.predicate}</td>
                    <td className="px-4 py-2 text-white/85 max-w-[260px] truncate">{f.target_id ?? f.value}</td>
                    <td className="px-4 py-2">
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs">{f.status}</span>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-white/50">{f.evidence_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
