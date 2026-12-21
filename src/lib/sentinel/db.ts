import { Pool } from "pg";

/**
 * Server-only přístup k privátní Sentinel databázi (Supabase, schema sentinel).
 * Pool je singleton — serverless buildy by jinak držely desítky spojení.
 */
const globalForPool = globalThis as unknown as { sentinelPool?: Pool };

export function getPool(): Pool {
  if (!globalForPool.sentinelPool) {
    const url = process.env.SENTINEL_DATABASE_URL;
    if (!url) {
      throw new Error("SENTINEL_DATABASE_URL chybí — doplň do .env.local / Vercel env");
    }
    // Explicitní pole místo connectionString: pg by si sslmode v URL vykládal
    // jako verify-full a Supabase pooler to nesplní (SELF_SIGNED_CERT_IN_CHAIN).
    const parsed = new URL(url);
    globalForPool.sentinelPool = new Pool({
      host: parsed.hostname,
      port: Number(parsed.port || 5432),
      database: parsed.pathname.replace(/^\//, ""),
      user: decodeURIComponent(parsed.username ?? ""),
      password: decodeURIComponent(parsed.password ?? ""),
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForPool.sentinelPool;
}

export interface FactRow {
  fact_id: string;
  version: number;
  subject: string;
  predicate: string;
  value: string | null;
  target_id: string | null;
  value_type: string;
  role: string | null;
  risk: string;
  original_value: string | null;
  status: string;
  created_at: string;
  evidence_count: number;
}

export interface EvidenceRow {
  observation_id: string;
  url: string;
  media_ref: string | null;
  value_excerpt: string;
  transformation: string | null;
  relation: string;
  source_id: string;
  domain: string;
  content_hash: string;
  retrieved_at: string;
}

export interface DecisionRow {
  decision: string;
  decided_by: string;
  reason: string | null;
  policy_version: string | null;
  decided_at: string;
}

export interface CaseRow {
  case_id: string;
  queue: string;
  priority: number;
  status: string;
  dependents: string[];
}

export async function getCounts(pool: Pool): Promise<{
  byStatus: Record<string, number>;
  snapshots: number;
  observations: number;
  decisions: number;
  open_cases: number;
}> {
  const { rows } = await pool.query(
    `SELECT status, count(*)::int AS n FROM sentinel.fact_version GROUP BY status ORDER BY status`,
  );
  const byStatus = Object.fromEntries(rows.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
  const singles = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM sentinel.source_snapshot) AS snapshots,
       (SELECT count(*)::int FROM sentinel.observation) AS observations,
       (SELECT count(*)::int FROM sentinel.decision) AS decisions,
       (SELECT count(*)::int FROM sentinel.review_case WHERE status='open') AS open_cases`,
  );
  const s = singles.rows[0] as Record<string, number>;
  return {
    byStatus,
    snapshots: Number(s.snapshots),
    observations: Number(s.observations),
    decisions: Number(s.decisions),
    open_cases: Number(s.open_cases),
  };
}

export async function listFacts(pool: Pool): Promise<FactRow[]> {
  const { rows } = await pool.query(
    `SELECT f.fact_id, f.version, f.subject, f.predicate, f.value, f.target_id,
            f.value_type, f.role, f.risk, f.original_value, f.status, f.created_at,
            count(e.observation_id)::int AS evidence_count
     FROM sentinel.fact_version f
     LEFT JOIN sentinel.fact_evidence e ON e.fact_id=f.fact_id AND e.version=f.version
     GROUP BY f.fact_id, f.version
     ORDER BY (f.status='needs_review') DESC, f.created_at DESC`,
  );
  return rows;
}

export async function getFact(pool: Pool, factId: string) {
  const { rows } = await pool.query(
    `SELECT * FROM sentinel.fact_version WHERE fact_id=$1 ORDER BY version DESC LIMIT 1`,
    [factId],
  );
  return rows[0] ?? null;
}

export async function listEvidence(pool: Pool, factId: string, version?: number): Promise<EvidenceRow[]> {
  const { rows } = await pool.query(
    `SELECT o.observation_id, s.url, o.media_ref, o.value_excerpt, e.transformation, e.relation,
            s.source_id, sr.domain, s.content_hash, s.retrieved_at
     FROM sentinel.fact_evidence e
     JOIN sentinel.observation o ON o.observation_id = e.observation_id
     JOIN sentinel.source_snapshot s ON s.snapshot_id = o.snapshot_id
     JOIN sentinel.source_registry sr ON sr.source_id = s.source_id
     WHERE e.fact_id=$1 AND ($2::int IS NULL OR e.version=$2)
     ORDER BY s.retrieved_at DESC`,
    [factId, version ?? null],
  );
  return rows;
}

export async function listDecisions(pool: Pool, factId: string): Promise<DecisionRow[]> {
  const { rows } = await pool.query(
    `SELECT decision, decided_by, reason, policy_version, decided_at
     FROM sentinel.decision WHERE fact_id=$1 ORDER BY decided_at DESC`,
    [factId],
  );
  return rows;
}

export async function listCases(pool: Pool): Promise<CaseRow[]> {
  const { rows } = await pool.query(
    `SELECT case_id, queue, priority, status, dependents
     FROM sentinel.review_case WHERE status='open' ORDER BY priority, case_id`,
  );
  return rows;
}

export async function listClientErrors(pool: Pool): Promise<Array<{ ts: string; page: string | null; message: string; digest: string | null }>> {
  const { rows } = await pool.query(
    `SELECT ts, page, message, digest FROM sentinel.client_error ORDER BY ts DESC LIMIT 10`,
  );
  return rows;
}
