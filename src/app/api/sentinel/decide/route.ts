import { NextResponse } from "next/server";
import { getPool } from "@/lib/sentinel/db";
import { requireAuth } from "@/lib/sentinel/auth";

export const runtime = "nodejs";

const STATUS_BY_DECISION: Record<string, string> = {
  approve: "approved",
  reject: "rejected",
  revoke: "revoked",
  request_evidence: "needs_evidence",
};

/**
 * POST /api/sentinel/decide — { factId, decision, reason }
 * Rozhodnutí je nevratná historie; status se mění jen podle decision.
 */
export async function POST(request: Request) {
  await requireAuth();
  const body = (await request.json().catch(() => ({}))) as {
    factId?: string;
    decision?: string;
    reason?: string;
  };

  const decision = body.decision;
  const factId = body.factId;
  if (!factId || !STATUS_BY_DECISION[decision ?? ""]) {
    return NextResponse.json({ ok: false, error: "Neplatný vstup" }, { status: 400 });
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT version, content_hash FROM sentinel.fact_version WHERE fact_id=$1 ORDER BY version DESC LIMIT 1`,
      [factId],
    );
    const fact = rows[0];
    if (!fact) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: false, error: "Fakt neexistuje" }, { status: 404 });
    }
    // Publikační pravidlo: approve vyžaduje aspoň jeden doložený důkaz.
    if (decision === "approve") {
      const { rows: evidence } = await client.query(
        `SELECT count(*)::int AS n FROM sentinel.fact_evidence WHERE fact_id=$1 AND version=$2`,
        [factId, fact.version],
      );
      if (Number(evidence[0].n) === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { ok: false, error: "approve vyžaduje aspoň jeden důkaz (fact_evidence) — nejdřív vyžádej důkaz" },
          { status: 400 },
        );
      }
    }
    await client.query(
      `INSERT INTO sentinel.decision (fact_id, version, decision, decided_by, reason, policy_version, reviewed_hash)
       VALUES ($1, $2, $3, 'petr', $4, 'pilot-1', $5)`,
      [factId, fact.version, decision, body.reason ?? "", fact.content_hash],
    );
    await client.query(
      `UPDATE sentinel.fact_version SET status=$1 WHERE fact_id=$2 AND version=$3`,
      [STATUS_BY_DECISION[decision!], factId, fact.version],
    );
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, status: STATUS_BY_DECISION[decision!] });
  } catch (error) {
    await client.query("ROLLBACK");
    return NextResponse.json({ ok: false, error: String(error) }, { status: 500 });
  } finally {
    client.release();
  }
}
