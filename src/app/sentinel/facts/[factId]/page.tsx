import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAuth, SENTINEL_NOINDEX } from "@/lib/sentinel/auth";
import { getPool, getFact, listEvidence, listDecisions } from "@/lib/sentinel/db";
import { DecideForm } from "@/components/sentinel/DecideForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sentinel — fakt", ...SENTINEL_NOINDEX };

export default async function SentinelFactPage({
  params,
}: {
  params: Promise<{ factId: string }>;
}) {
  await requireAuth();
  const { factId } = await params;
  const pool = getPool();
  const fact = await getFact(pool, factId);
  if (!fact) notFound();
  // Evidence jen pro aktuální verzi faktu — důkaz z jiné verze nesmí
  // podporovat tohle zobrazení.
  const [evidence, decisions] = await Promise.all([
    listEvidence(pool, factId, fact.version),
    listDecisions(pool, factId),
  ]);

  return (
    <main className="min-h-screen px-6 py-10" style={{ background: "#0b0b0b", color: "#eee" }}>
      <div className="mx-auto max-w-3xl">
        <Link href="/sentinel" className="text-xs text-white/50 hover:text-white">← zpět na dashboard</Link>

        <h1 className="mt-4 text-xl font-bold">{fact.fact_id}</h1>
        <p className="mt-1 text-sm text-white/60">
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs">{fact.status}</span>{" "}
          · verze {fact.version} · riziko {fact.risk}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Subjekt" value={fact.subject} />
          <Field label="Predikát" value={fact.predicate} />
          <Field label="Hodnota" value={fact.value ?? fact.target_id ?? "—"} />
          <Field label="Role" value={fact.role ?? "—"} />
          <Field label="Typ hodnoty" value={fact.value_type} />
          <Field label="Původní hodnota" value={fact.original_value ?? "—"} />
        </div>

        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold">Důkazy ({evidence.length})</h2>
          <div className="space-y-3">
            {evidence.map((e) => (
              <div key={e.observation_id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/45">
                  <span className="text-white/70">{e.domain}</span>
                  {e.media_ref ? (
                    <a href={mediaUrl(e.media_ref)} target="_blank" rel="noopener noreferrer" className="text-[#c8962e] hover:underline">
                      {e.media_ref}
                    </a>
                  ) : (
                    <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-[#c8962e] hover:underline">
                      {e.url}
                    </a>
                  )}
                  <span>·</span>
                  <span>sha256 {e.content_hash.slice(0, 10)}…</span>
                  <span>·</span>
                  <span>{new Date(e.retrieved_at).toLocaleString("cs-CZ")}</span>
                </div>
                <p className="mt-2 text-sm text-white/80">„{e.value_excerpt}“</p>
                {e.transformation && (
                  <p className="mt-1 text-xs text-amber-400/80">transformace: {e.transformation}</p>
                )}
              </div>
            ))}
            {evidence.length === 0 && <p className="text-sm text-white/40">Žádné důkazy.</p>}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold">Historie rozhodnutí</h2>
          <div className="space-y-2">
            {decisions.map((d, i) => (
              <div key={i} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-4 py-2 text-sm">
                <span>{d.decision}</span>
                <span className="text-xs text-white/45">{d.decided_by} · {d.reason || "—"} · {new Date(d.decided_at).toLocaleString("cs-CZ")}</span>
              </div>
            ))}
            {decisions.length === 0 && <p className="text-sm text-white/40">Zatím žádné rozhodnutí.</p>}
          </div>
        </section>

        <div className="mt-8">
          <DecideForm factId={fact.fact_id} />
        </div>
      </div>
    </main>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <div className="text-xs text-white/40">{label}</div>
      <div className="mt-1 text-sm break-words">{value}</div>
    </div>
  );
}

function mediaUrl(mediaRef: string): string {
  if (mediaRef.startsWith("http")) return mediaRef;
  const [videoId, time] = mediaRef.split("#");
  const seconds = time?.replace("t=", "");
  return seconds ? `https://www.youtube.com/watch?v=${videoId}&t=${seconds}s` : `https://www.youtube.com/watch?v=${videoId}`;
}
