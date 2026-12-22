#!/usr/bin/env python3
"""4RAP Sentinel CLI — privátní evidence důkazů a verzí faktů (fáze 2).

Pilot nad trojicí Ektor / DJ Wich / Strapo na existujícím Supabase projektu.

Použití:
  python3 scripts/sentinel/cli.py seed     # načti zdroje, snapshoty, fakty (idempotentní)
  python3 scripts/sentinel/cli.py status   # souhrn stavu
  python3 scripts/sentinel/cli.py approve <fact_id> [--reason ...]   # ruční schválení
  python3 scripts/sentinel/cli.py revoke  <fact_id> --reason ...     # odvolání

Env (z .env.local, do repa se NEkomituje):
  SENTINEL_DATABASE_URL   — pooler URL (archiv_app)
  SENTINEL_EVIDENCE_DIR   — privátní úložiště snapshotů (default ~/Private/4rap-sentinel/evidence)
  SENTINEL_DECIDED_BY     — kdo rozhoduje (default: petr)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import psycopg2
import psycopg2.extras

ROOT = Path(__file__).resolve().parent.parent.parent

DECIDED_BY = os.environ.get("SENTINEL_DECIDED_BY", "petr")


def load_env() -> None:
    env_path = ROOT / ".env.local"
    if not env_path.exists():
        return
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key.strip(), value)


def evidence_dir() -> Path:
    default = Path.home() / "Private" / "4rap-sentinel" / "evidence"
    return Path(os.environ.get("SENTINEL_EVIDENCE_DIR", str(default)))


def connect():
    import urllib.parse

    url = os.environ.get("SENTINEL_DATABASE_URL")
    if not url:
        raise SystemExit("SENTINEL_DATABASE_URL chybí — doplň do .env.local")
    # Nepoužívat dsn řetězec přímo: heslo může obsahovat znaky, které parser rozbije.
    parsed = urllib.parse.urlparse(url)
    return psycopg2.connect(
        host=parsed.hostname,
        port=parsed.port or 5432,
        dbname=parsed.path.lstrip("/"),
        user=urllib.parse.unquote(parsed.username or ""),
        password=urllib.parse.unquote(parsed.password or ""),
        sslmode="require",
        connect_timeout=15,
    )


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "4rap-sentinel/0.1 (contact: info@petrpiskacek.cz)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def ensure_source(cur, source_id, domain, allowed, family, method, status):
    cur.execute(
        """INSERT INTO sentinel.source_registry
           (source_id, domain, allowed_fact_types, upstream_family, retrieval_method, status)
           VALUES (%s, %s, %s, %s, %s, %s)
           ON CONFLICT (source_id) DO NOTHING""",
        (source_id, domain, allowed, family, method, status),
    )


def snapshot_for(cur, source_id, url, external_id, fetched: bytes):
    content_hash = sha256(fetched)
    cur.execute(
        """SELECT snapshot_id FROM sentinel.source_snapshot
           WHERE source_id=%s AND url=%s AND content_hash=%s LIMIT 1""",
        (source_id, url, content_hash),
    )
    row = cur.fetchone()
    if row:
        return row[0], content_hash

    store = evidence_dir()
    store.mkdir(parents=True, exist_ok=True)
    (store / f"{content_hash}.body").write_bytes(fetched)

    cur.execute(
        """INSERT INTO sentinel.source_snapshot
           (source_id, url, external_id, retrieved_at, content_hash)
           VALUES (%s, %s, %s, %s, %s)
           RETURNING snapshot_id""",
        (source_id, url, external_id, datetime.now(timezone.utc), content_hash),
    )
    return cur.fetchone()[0], content_hash


def observation_for(cur, snapshot_id, excerpt, collector, json_pointer=None, run_id="pilot-1", media_ref=None):
    cur.execute(
        """SELECT observation_id FROM sentinel.observation
           WHERE snapshot_id=%s AND excerpt_hash=%s LIMIT 1""",
        (snapshot_id, sha256(excerpt.encode())),
    )
    row = cur.fetchone()
    if row:
        return row[0]
    cur.execute(
        """INSERT INTO sentinel.observation
           (snapshot_id, json_pointer, selector, media_ref, value_excerpt, excerpt_hash, collector, run_id)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
           RETURNING observation_id""",
        (snapshot_id, json_pointer, "page-text" if not media_ref else "video-segment", media_ref, excerpt, sha256(excerpt.encode()), collector, run_id),
    )
    return cur.fetchone()[0]


def upsert_fact(cur, fact_id, subject, predicate, value, value_type, **kw):
    content_hash = sha256(json.dumps([subject, predicate, value, value_type], ensure_ascii=False, sort_keys=True).encode())
    cur.execute(
        """INSERT INTO sentinel.fact_version
           (fact_id, version, subject, predicate, value, target_id, value_type, role,
            valid_from, date_precision, risk, original_value, content_hash, status)
           VALUES (%s, 1, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'pending_validation')
           ON CONFLICT (fact_id, version) DO NOTHING""",
        (
            fact_id, subject, predicate, value, kw.get("target_id"), value_type, kw.get("role"),
            kw.get("valid_from"), kw.get("date_precision"), kw.get("risk", "standard"),
            value, content_hash,
        ),
    )


def link_evidence(cur, fact_id, observation_id, transformation=None):
    cur.execute(
        """INSERT INTO sentinel.fact_evidence (fact_id, version, observation_id, transformation)
           VALUES (%s, 1, %s, %s) ON CONFLICT DO NOTHING""",
        (fact_id, observation_id, transformation),
    )


# ─── Pilot seed ────────────────────────────────────────────────────────────

def cmd_seed(cur) -> None:
    ensure_source(cur, "apple_music", "music.apple.com", ["release_metadata"], "apple", "http_get", "approved")
    ensure_source(cur, "strapo_official", "strapo.sk", ["artist_discography"], "official_artist_site", "http_get", "approved")

    seed = [
        {
            "source": "apple_music",
            "url": "https://music.apple.com/us/album/sativa/1778731473",
            "external_id": "1778731473",
            "facts": [
                ("fact_album_sativa.track_count.v1", "album_sativa", "track_count", "12", "count", {"valid_from": "2024-11-11", "date_precision": "day"}, "12 songs, 34 minutes"),
                ("fact_album_sativa.duration_min.v1", "album_sativa", "duration_min", "34", "minutes", {"valid_from": "2024-11-11", "date_precision": "day"}, "12 songs, 34 minutes"),
                ("fact_album_sativa.published_at.v1", "album_sativa", "published_at", "2024-11-11", "date", {"valid_from": "2024-11-11", "date_precision": "day"}, "November 11, 2024 12 songs, 34 minutes"),
            ],
        },
        {
            "source": "apple_music",
            "url": "https://music.apple.com/us/album/tetris/1539042686",
            "external_id": "1539042686",
            "facts": [
                ("fact_album_tetris.track_count.v1", "album_tetris", "track_count", "16", "count", {"valid_from": "2012-10-29", "date_precision": "day"}, "16 songs, 52 minutes"),
                ("fact_album_tetris.duration_min.v1", "album_tetris", "duration_min", "52", "minutes", {"valid_from": "2012-10-29", "date_precision": "day"}, "16 songs, 52 minutes"),
                ("fact_album_tetris.published_at.v1", "album_tetris", "published_at", "2012-10-29", "date", {"valid_from": "2012-10-29", "date_precision": "day"}, "October 29, 2012 16 songs, 52 minutes"),
                ("fact_album_tetris.has_artist.dj-wich.v1", "album_tetris", "has_artist", None, "target", {"target_id": "artist_dj-wich", "role": "artist", "valid_from": "2012-10-29", "date_precision": "day"}, "Tetris - Album by Ektor & DJ Wich"),
                ("fact_album_tetris.has_artist.ektor.v1", "album_tetris", "has_artist", None, "target", {"target_id": "artist_ektor", "role": "artist", "valid_from": "2012-10-29", "date_precision": "day"}, "Tetris - Album by Ektor & DJ Wich"),
            ],
        },
        {
            "source": "strapo_official",
            "url": "https://www.strapo.sk/",
            "external_id": "strapo-sk",
            "facts": [
                ("fact_album_mc.published_at.v1", "album_mc-ktory-vedel-privela", "published_at", "2007", "date", {"valid_from": "2007-01-01", "date_precision": "year"}, "V roku 2007 vydal EP MC, ktorý vedel priveľa"),
                ("fact_album_mc.has_artist.strapo.v1", "album_mc-ktory-vedel-privela", "has_artist", None, "target", {"target_id": "artist_strapo", "role": "artist", "valid_from": "2007-01-01", "date_precision": "year"}, "Strapo je slovenský raper a freestyler"),
            ],
        },
    ]

    for entry in seed:
        try:
            body = fetch(entry["url"])
        except Exception as e:
            print(f"⚠️ fetch selhal ({entry['source']} {entry['url']}): {e} — seed pokračuje")
            continue
        snapshot_id, _ = snapshot_for(cur, entry["source"], entry["url"], entry["external_id"], body)
        for fact_id, subject, predicate, value, value_type, kw, excerpt in entry["facts"]:
            obs = observation_for(cur, snapshot_id, excerpt, "doofy-pilot")
            upsert_fact(cur, fact_id, subject, predicate, value, value_type, **kw)
            link_evidence(cur, fact_id, obs)

    # Identity mapy
    for external_id, internal in (
        ("apple_music:album:1778731473", "album_sativa"),
        ("apple_music:album:1539042686", "album_tetris"),
        ("strapo.sk:release:mc-ktory-vedel-privela", "album_mc-ktory-vedel-privela"),
    ):
        system, kind, ext = external_id.split(":", 2)
        cur.execute(
            """INSERT INTO sentinel.identity (identity_id, kind, external_system, external_id, object_type, decision)
               VALUES (%s, %s, %s, %s, %s, 'confirmed')
               ON CONFLICT (identity_id) DO NOTHING""",
            (f"identity_{internal}", kind, system, ext, "album"),
        )

    # Review case: produkční kredit Tetrisu vyžaduje přímý kredit nahrávky
    cur.execute(
        """INSERT INTO sentinel.review_case (case_id, queue, priority, dependents, status)
           VALUES ('case_tetris_production_credit', 'identity_credits', 2, ARRAY['/alba/tetris'], 'open')
           ON CONFLICT (case_id) DO NOTHING"""
    )
    print("✅ seed pilotu hotov (Ektor / DJ Wich / Strapo)")
    seed_interviews(cur)
    seed_credit_cases(cur)


# ─── Rozhovory pilot (výroky s mluvčím a časem) ────────────────────────────

PILOT_INTERVIEWEES = {"artist_ektor", "artist_dj-wich", "artist_strapo"}
ENT = ROOT / "content" / "entities"


def seed_interviews(cur) -> None:
    iv_count = 0
    claim_count = 0
    for d in sorted(ENT.glob("interview_*")):
        tp = d / "transcript.json"
        if not tp.exists():
            continue
        rel_path = d / "relations.json"
        rel = json.loads(rel_path.read_text()) if rel_path.exists() else {}
        interviewees = rel.get("interviewee") or []
        if not any(i in PILOT_INTERVIEWEES for i in interviewees):
            continue
        meta = json.loads((d / "meta.json").read_text())
        vid = meta.get("youtubeId")
        if not vid:
            continue
        iv_count += 1
        source_id = f"youtube:{vid}"
        ensure_source(cur, source_id, "youtube.com", ["interview_statement"], "video_interview", "transcript_import", "approved")
        snapshot_id, _ = snapshot_for(
            cur, source_id, f"https://www.youtube.com/watch?v={vid}", vid, tp.read_bytes()
        )

        case_facts = []
        for cd in sorted(ENT.glob("claim_*")):
            cr = json.loads((cd / "relations.json").read_text())
            cm = json.loads((cd / "meta.json").read_text())
            if cm.get("status") != "approved":
                continue
            if d.name not in (cr.get("sourcedFrom") or []):
                continue
            said = cr.get("saidBy") or []
            if not any(s in PILOT_INTERVIEWEES for s in said):
                continue
            ts = cm.get("timestamp")
            quote = (cm.get("quote") or cm.get("value") or "").strip()
            if not quote:
                continue
            excerpt = quote[:400]
            # Neznámý čas = žádný odkaz na čas; nikdy t=0 (falešná přesnost).
            media_ref = f"{vid}#t={int(ts)}" if isinstance(ts, (int, float)) else vid
            obs = observation_for(cur, snapshot_id, excerpt, "claim-import", media_ref=media_ref)
            fact_id = f"fact_{cd.name}"
            about = (cr.get("about") or [])[:1]
            subject = about[0] if about else said[0]
            predicate = f"claim:{cm.get('predicate') or 'careerfact'}"
            content_hash = sha256(
                json.dumps([subject, predicate, cm.get("value") or "", "claim"], ensure_ascii=False, sort_keys=True).encode()
            )
            cur.execute(
                """INSERT INTO sentinel.fact_version
                   (fact_id, version, subject, predicate, value, value_type, role, risk,
                    original_value, content_hash, status)
                   VALUES (%s, 1, %s, %s, %s, 'claim', %s, 'standard', %s, %s, 'needs_review')
                   ON CONFLICT (fact_id, version) DO NOTHING""",
                (fact_id, subject, predicate, (cm.get("value") or cm.get("what") or "")[:200], said[0], quote, content_hash),
            )
            # Legacy claimy nemají doloženého mluvčího poslechem → transformace
            # to přiznává; fakt nikdy nedostane approved bez nového rozhodnutí.
            link_evidence(cur, fact_id, obs, transformation="speaker_unverified_legacy")
            case_facts.append(fact_id)
            claim_count += 1

        cur.execute(
            """INSERT INTO sentinel.review_case (case_id, queue, priority, dependents, status)
               VALUES (%s, 'claims_speaker', 2, %s, 'open')
               ON CONFLICT (case_id) DO NOTHING""",
            (f"case_speaker_review_{d.name}", case_facts),
        )
    print(f"✅ rozhovory: {iv_count} · claimy: {claim_count} (needs_review — mluvčí bez diarizace)")


def seed_credit_cases(cur) -> None:
    """Produkční kredit Tetrisu: Apple uvádí oba interprety, ne produkci po skladbách."""
    cur.execute(
        """SELECT snapshot_id FROM sentinel.source_snapshot WHERE source_id='apple_music' AND url LIKE '%1539042686%' LIMIT 1"""
    )
    row = cur.fetchone()
    if not row:
        return
    snapshot_id = row[0]
    excerpt = "Tetris - Album by Ektor & DJ Wich"
    obs = observation_for(cur, snapshot_id, excerpt, "doofy-pilot", media_ref="https://music.apple.com/us/album/tetris/1539042686")
    fact_id = "fact_album_tetris.produced_by.dj-wich.v1"
    content_hash = sha256(json.dumps(["album_tetris", "produced_by", "artist_dj-wich", "target"], sort_keys=True).encode())
    cur.execute(
        """INSERT INTO sentinel.fact_version
           (fact_id, version, subject, predicate, target_id, value_type, role, risk, original_value, content_hash, status)
           VALUES (%s, 1, 'album_tetris', 'produced_by', 'artist_dj-wich', 'target', 'producer', 'standard', %s, %s, 'needs_review')
           ON CONFLICT (fact_id, version) DO NOTHING""",
        (fact_id, excerpt, content_hash),
    )
    link_evidence(cur, fact_id, obs, transformation="album-credit-does-not-prove-track-production")
    cur.execute(
        """UPDATE sentinel.review_case SET dependents = dependents || %s::text[] WHERE case_id='case_tetris_production_credit'""",
        ([fact_id],),
    )
    print("✅ kreditní case Tetris: needs_review (chybí přímý kredit nahrávky)")


# ─── Status ────────────────────────────────────────────────────────────────

def cmd_status(cur) -> None:
    cur.execute("SELECT count(*) FROM sentinel.fact_version")
    facts = cur.fetchone()[0]
    cur.execute("SELECT status, count(*) FROM sentinel.fact_version GROUP BY status ORDER BY status")
    by_status = dict(cur.fetchall())
    cur.execute("SELECT count(*) FROM sentinel.source_snapshot")
    snapshots = cur.fetchone()[0]
    cur.execute("SELECT count(*) FROM sentinel.observation")
    observations = cur.fetchone()[0]
    cur.execute("SELECT count(*) FROM sentinel.decision")
    decisions = cur.fetchone()[0]

    print(f"fakty: {facts} {json.dumps(by_status, ensure_ascii=False)}")
    print(f"snapshoty: {snapshots} · observationy: {observations} · rozhodnutí: {decisions}")
    cur.execute(
        """SELECT f.fact_id, f.subject, f.predicate, coalesce(f.value, f.target_id) AS value,
                  f.role, f.status, count(e.observation_id) AS evidence
           FROM sentinel.fact_version f
           LEFT JOIN sentinel.fact_evidence e ON e.fact_id=f.fact_id AND e.version=f.version
           GROUP BY f.fact_id, f.subject, f.predicate, f.value, f.target_id, f.role, f.status
           ORDER BY f.fact_id"""
    )
    for fact_id, subject, predicate, value, role, status, evidence in cur.fetchall():
        print(f"  {fact_id:42s} {subject:26s} {predicate:14s} {str(value):16s} {role or '':6s} [{status}] ev:{evidence}")


def cmd_export(cur) -> None:
    """Schválené fakty s důkazy → reports/sentinel-approved-export.json."""
    cur.execute(
        """SELECT f.fact_id, f.version, f.subject, f.predicate, f.value, f.target_id,
                  f.value_type, f.role, f.risk, f.valid_from, f.date_precision
           FROM sentinel.fact_version f
           WHERE f.status='approved' ORDER BY f.fact_id"""
    )
    facts = []
    for row in cur.fetchall():
        cur.execute(
            """SELECT o.value_excerpt, o.media_ref, o.excerpt_hash, s.url, s.content_hash, s.retrieved_at,
                      sr.domain, e.transformation
               FROM sentinel.fact_evidence e
               JOIN sentinel.observation o ON o.observation_id=e.observation_id
               JOIN sentinel.source_snapshot s ON s.snapshot_id=o.snapshot_id
               JOIN sentinel.source_registry sr ON sr.source_id=s.source_id
               WHERE e.fact_id=%s AND e.version=%s ORDER BY s.retrieved_at""",
            (row[0], row[1]),
        )
        evidence = [
            {
                "excerpt": e[0], "media_ref": e[1], "excerpt_hash": e[2],
                "url": e[3], "content_hash": e[4], "retrieved_at": str(e[5]),
                "domain": e[6], "transformation": e[7],
            }
            for e in cur.fetchall()
        ]
        facts.append({
            "fact_id": row[0], "version": row[1], "subject": row[2], "predicate": row[3],
            "value": row[4], "target_id": row[5], "value_type": row[6], "role": row[7],
            "risk": row[8], "valid_from": str(row[9]) if row[9] else None,
            "date_precision": row[10], "evidence": evidence,
        })
    out_path = ROOT / "reports" / "sentinel-approved-export.json"
    out_path.parent.mkdir(exist_ok=True)
    out_path.write_text(json.dumps({"generated_at": datetime.now(timezone.utc).isoformat(), "facts": facts}, ensure_ascii=False, indent=2) + "\n")
    print(f"✅ export: {len(facts)} schválených faktů → {out_path.relative_to(ROOT)}")


# ─── Rozhodnutí ─────────────────────────────────────────────────────────────

def decide(cur, fact_id: str, decision: str, reason: str) -> None:
    cur.execute("SELECT fact_id, version, content_hash FROM sentinel.fact_version WHERE fact_id=%s ORDER BY version DESC LIMIT 1", (fact_id,))
    row = cur.fetchone()
    if not row:
        raise SystemExit(f"fakt {fact_id} neexistuje")
    _fid, version, content_hash = row
    cur.execute(
        """INSERT INTO sentinel.decision (fact_id, version, decision, decided_by, reason, policy_version, reviewed_hash)
           VALUES (%s, %s, %s, %s, %s, %s, %s)""",
        (fact_id, version, decision, DECIDED_BY, reason, "pilot-1", content_hash),
    )
    status = {"approve": "approved", "revoke": "revoked", "reject": "rejected"}.get(decision, "pending_validation")
    if status != "pending_validation":
        cur.execute("UPDATE sentinel.fact_version SET status=%s WHERE fact_id=%s AND version=%s", (status, fact_id, version))
    print(f"✅ {decision} {fact_id} (decided_by={DECIDED_BY}, policy=pilot-1)")


def main() -> None:
    load_env()
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("seed")
    sub.add_parser("status")
    sub.add_parser("export")
    ap = sub.add_parser("approve")
    ap.add_argument("fact_id")
    ap.add_argument("--reason", default="")
    rp = sub.add_parser("revoke")
    rp.add_argument("fact_id")
    rp.add_argument("--reason", required=True)
    args = parser.parse_args()
    if args.cmd not in ("status", "export"):
        raise SystemExit("Catalog freeze: Sentinel is read-only")

    conn = connect()
    conn.set_session(readonly=True)
    try:
        with conn:
            with conn.cursor() as cur:
                if args.cmd == "seed":
                    cmd_seed(cur)
                elif args.cmd == "status":
                    cmd_status(cur)
                elif args.cmd == "export":
                    cmd_export(cur)
                elif args.cmd == "approve":
                    decide(cur, args.fact_id, "approve", args.reason)
                elif args.cmd == "revoke":
                    decide(cur, args.fact_id, "revoke", args.reason)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
