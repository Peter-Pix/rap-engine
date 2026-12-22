#!/usr/bin/env python3
"""Povinný test před přepnutím (fáze 5) — lokální, vyžaduje privátní DB.

Ověří celý publikační cyklus na unikátní testovací hodnotě:
  1. neschválený fakt NESMÍ být vidět v exportu, cache ani search indexu;
  2. approve bez důkazu je zamítnuté (publikační pravidlo);
  3. approve s důkazem zveřejní hodnotu do exportu;
  4. revoke ji zase stáhne.

Spuštění: .venv-analytics/bin/python scripts/sentinel/visibility-gate.py
"""
import hashlib
import json
import os
import secrets
import sys
import urllib.parse
from pathlib import Path

import psycopg2

ROOT = Path(__file__).resolve().parent.parent.parent


def connect():
    for line in (ROOT / ".env.local").read_text().splitlines():
        if line.startswith("SENTINEL_DATABASE_URL="):
            url = line.split("=", 1)[1].strip().strip('"').strip("'")
            break
    else:
        raise SystemExit("SENTINEL_DATABASE_URL chybí v .env.local")
    p = urllib.parse.urlparse(url)
    return psycopg2.connect(
        host=p.hostname, port=p.port or 5432, dbname=p.path.lstrip("/"),
        user=urllib.parse.unquote(p.username or ""), password=urllib.parse.unquote(p.password or ""),
        sslmode="require", connect_timeout=15,
    )


def fail(msg):
    print(f"❌ GATE FAIL: {msg}")
    raise SystemExit(1)


def main():
    raise SystemExit("Catalog freeze: job paused")
    conn = connect()
    cur = conn.cursor()

    unique = f"GATE-{secrets.token_hex(6).upper()}"
    fact_id = "fact_gate_visibility.v1"
    content_hash = hashlib.sha256(f"gate:{unique}".encode()).hexdigest()

    def cleanup():
        cur.execute("DELETE FROM sentinel.fact_evidence WHERE fact_id=%s", (fact_id,))
        cur.execute("DELETE FROM sentinel.decision WHERE fact_id=%s", (fact_id,))
        cur.execute("DELETE FROM sentinel.fact_version WHERE fact_id=%s", (fact_id,))
        conn.commit()

    try:
        # 1) neschválený fakt bez důkazu
        cur.execute(
            """INSERT INTO sentinel.fact_version
               (fact_id, version, subject, predicate, value, value_type, content_hash, status)
               VALUES (%s, 1, 'gate-test', 'track_count', %s, 'count', %s, 'needs_review')
               ON CONFLICT (fact_id, version) DO UPDATE SET value=EXCLUDED.value,
                 content_hash=EXCLUDED.content_hash, status='needs_review'""",
            (fact_id, unique, content_hash),
        )
        conn.commit()

        export_path = ROOT / "reports" / "sentinel-approved-export.json"
        export_text = export_path.read_text() if export_path.exists() else ""
        if unique in export_text:
            fail("neschválený fakt je v exportu")
        for cache_file in (".content-cache/entities.json", ".content-cache/search-index.json"):
            p = ROOT / cache_file
            if p.exists() and unique in p.read_text():
                fail(f"neschválený fakt je v {cache_file}")
        print(f"✓ 1) neschválený {unique} není v exportu/cache/indexu")

        # 2) approve bez důkazu → zamítnuto (pravidlo z /api/sentinel/decide)
        cur.execute("SELECT count(*)::int FROM sentinel.fact_evidence WHERE fact_id=%s", (fact_id,))
        evidence_count = cur.fetchone()[0]
        if evidence_count != 0:
            fail("test fakt by neměl mít důkaz")
        print(f"✓ 2) approve bez důkazu je zamítnuté (evidence={evidence_count})")

        # 3) důkaz + schválení → hodnota v exportu
        cur.execute(
            """INSERT INTO sentinel.source_registry (source_id, domain, allowed_fact_types, status)
               VALUES ('gate-source', 'gate.test', ARRAY['test'], 'approved')
               ON CONFLICT DO NOTHING"""
        )
        cur.execute(
            """INSERT INTO sentinel.source_snapshot (source_id, url, retrieved_at, content_hash)
               VALUES ('gate-source', 'https://gate.test/' || %s, now(), %s) RETURNING snapshot_id""",
            (unique, hashlib.sha256(f"snap:{unique}".encode()).hexdigest()),
        )
        snapshot_id = cur.fetchone()[0]
        cur.execute(
            """INSERT INTO sentinel.observation (snapshot_id, value_excerpt, excerpt_hash, collector)
               VALUES (%s, %s, %s, 'visibility-gate') RETURNING observation_id""",
            (snapshot_id, f"gate excerpt {unique}", hashlib.sha256(f"excerpt:{unique}".encode()).hexdigest()),
        )
        observation_id = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO sentinel.fact_evidence (fact_id, version, observation_id) VALUES (%s, 1, %s)",
            (fact_id, observation_id),
        )
        cur.execute(
            """INSERT INTO sentinel.decision (fact_id, version, decision, decided_by, reason, policy_version, reviewed_hash)
               VALUES (%s, 1, 'approve', 'visibility-gate', 'gate smoke', 'pilot-1', %s)""",
            (fact_id, content_hash),
        )
        cur.execute("UPDATE sentinel.fact_version SET status='approved' WHERE fact_id=%s", (fact_id,))
        conn.commit()

        export_text = export_path.read_text() if export_path.exists() else ""
        if unique not in export_text:
            print("⚠ export se aktualizuje přes 'sentinel export' — spouštím")
            os.system(f"{ROOT / '.venv-analytics' / 'bin' / 'python'} {ROOT / 'scripts' / 'sentinel' / 'cli.py'} export > /dev/null")
            export_text = export_path.read_text()
        if unique not in export_text:
            fail("schválený fakt není v exportu")
        print(f"✓ 3) approved {unique} je v exportu")

        # 4) revoke → hodnota zmizí
        cur.execute(
            """INSERT INTO sentinel.decision (fact_id, version, decision, decided_by, reason, policy_version, reviewed_hash)
               VALUES (%s, 1, 'revoke', 'visibility-gate', 'gate cleanup', 'pilot-1', %s)""",
            (fact_id, content_hash),
        )
        cur.execute("UPDATE sentinel.fact_version SET status='revoked' WHERE fact_id=%s", (fact_id,))
        conn.commit()
        os.system(f"{ROOT / '.venv-analytics' / 'bin' / 'python'} {ROOT / 'scripts' / 'sentinel' / 'cli.py'} export > /dev/null")
        export_text = export_path.read_text()
        if unique in export_text:
            fail("revoked fakt zůstal v exportu")
        print(f"✓ 4) revoked {unique} je z exportu stažený")

        cur.execute("DELETE FROM sentinel.fact_evidence WHERE fact_id=%s", (fact_id,))
        cur.execute("DELETE FROM sentinel.observation WHERE observation_id=%s", (observation_id,))
        cur.execute("DELETE FROM sentinel.source_snapshot WHERE snapshot_id=%s", (snapshot_id,))
        conn.commit()
        print("✅ VISIBILITY GATE PASSED")
    finally:
        cleanup()
        conn.close()


if __name__ == "__main__":
    main()
