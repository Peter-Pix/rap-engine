#!/usr/bin/env python3
"""Import GSC exportu (XLSX z 4rap-fronta-SEO.xlsx) do verzovaných reportů.

Náhrada za nedostupný Search Console API: zdroj = ruční export z GSC.
Výstup: reports/seo/gsc-pages.json, gsc-priority-a.csv, gsc-summary.md
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_XLSX = Path.home() / "Downloads" / "4rap-fronta-SEO.xlsx"
OUT_DIR = ROOT / "reports" / "seo"
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
T = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"


def colnum(ref: str) -> int:
    m = re.match(r"([A-Z]+)", ref)
    if not m:
        return 0
    n = 0
    for c in m.group(1):
        n = n * 26 + ord(c) - 64
    return n - 1


def read_sheet(z: zipfile.ZipFile, name: str) -> list[list[str]]:
    shared = [
        "".join(t.text or "" for t in si.iter(T))
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS)
    ]
    rows: list[list[str]] = []
    for row in ET.fromstring(z.read(name)).findall(".//m:row", NS):
        vals: dict[int, str] = {}
        for c in row.findall("m:c", NS):
            attr_t = c.attrib.get("t")
            v = c.find("m:v", NS)
            ref = c.attrib.get("r", "A1")
            val = ""
            if attr_t == "s" and v is not None:
                val = shared[int(v.text)]
            elif v is not None:
                val = v.text or ""
            elif c.find("m:is", NS) is not None:
                val = "".join(x.text or "" for x in c.find("m:is", NS).iter(T))
            vals[colnum(ref)] = val
        if vals:
            rows.append([vals.get(i, "") for i in range(max(vals) + 1)])
    return rows


def num(s: str) -> float:
    try:
        return float(str(s).replace(",", "."))
    except Exception:
        return 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--xlsx", default=str(DEFAULT_XLSX))
    args = ap.parse_args()
    src = Path(args.xlsx)
    if not src.exists():
        raise SystemExit(f"Chybí GSC export: {src}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    z = zipfile.ZipFile(src)
    rows = read_sheet(z, "xl/worksheets/sheet2.xml")
    header = rows[1]
    index = {name: i for i, name in enumerate(header)}
    data = []
    for r in rows[2:]:
        if len(r) <= index["URL"] or not r[index["URL"]].startswith("http"):
            continue
        url = r[index["URL"]]
        data.append({
            "wave": r[index.get("Vlna", 0)],
            "url": url,
            "path": url.replace("https://4rap.cz", "") or "/",
            "clicks": int(num(r[index.get("Kliky", 2)])),
            "impressions": int(num(r[index.get("Zobrazení", 3)])),
            "ctr": num(r[index.get("CTR", 4)]),
            "position": num(r[index.get("Pozice", 5)]),
            "firstCheck": r[index.get("První kontrola", 6)] if "První kontrola" in index else "",
            "status": r[index.get("Stav", 7)] if "Stav" in index else "",
            "verifiedQuery": r[index.get("Dotaz ověřený pro URL", 8)] if "Dotaz ověřený pro URL" in index else "",
            "finding": r[index.get("Důvod / nález", 9)] if "Důvod / nález" in index else "",
        })
    clicks = sum(x["clicks"] for x in data)
    impressions = sum(x["impressions"] for x in data)
    ctr = clicks / impressions if impressions else None
    waves = {}
    for x in data:
        w = waves.setdefault(x["wave"], {"count": 0, "clicks": 0, "impressions": 0})
        w["count"] += 1
        w["clicks"] += x["clicks"]
        w["impressions"] += x["impressions"]

    priority_a = [x for x in data if x["wave"] == "A"]
    priority_a.sort(key=lambda x: x["impressions"], reverse=True)
    opportunities = [
        x for x in priority_a
        if x["impressions"] >= 500 and x["position"] <= 15 and x["ctr"] < 0.02
    ]
    protected = [x for x in priority_a if x["ctr"] >= 0.04]

    payload = {
        "source": str(src),
        "generatedFrom": "GSC Pages export 16. 6. – 15. 12. 2026",
        "totals": {"urls": len(data), "clicks": clicks, "impressions": impressions, "ctr": ctr},
        "waves": waves,
        "priorityA": priority_a,
        "opportunities": opportunities,
        "protected": protected,
    }
    (OUT_DIR / "gsc-pages.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")

    # Všech 1 000 URL pro měření kohort. `gsc-pages.json` drží jen priority A
    # (46 URL) — na měření kontrolních skupin to nestačí a tiše to měnilo
    # základy procent. (23. 12. 2026)
    (OUT_DIR / "gsc-all-pages.json").write_text(
        json.dumps(
            {
                "source": str(src),
                "generatedFrom": payload["generatedFrom"],
                "totals": payload["totals"],
                "pages": [
                    {k: x[k] for k in ("path", "clicks", "impressions", "ctr", "position", "wave")}
                    for x in data
                ],
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n"
    )

    with (OUT_DIR / "gsc-priority-a.csv").open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["url", "clicks", "impressions", "ctr", "position", "first_check", "status"])
        for x in priority_a:
            w.writerow([x["url"], x["clicks"], x["impressions"], f"{x['ctr']:.6f}", f"{x['position']:.2f}", x["firstCheck"], x["status"]])

    lines = [
        "# GSC export — souhrn (16. 6. – 15. 12. 2026)", "",
        f"- URL: **{len(data)}**",
        f"- kliky: **{clicks}**",
        f"- zobrazení: **{impressions}**",
        f"- CTR: **{ctr * 100:.2f} %**" if ctr is not None else "- CTR: —",
        "",
        "## Vlny", "",
        "| Vlna | URL | Kliky | Zobrazení |",
        "|---|---:|---:|---:|",
    ]
    for key in ("A", "B", "C"):
        if key in waves:
            v = waves[key]
            lines.append(f"| {key} | {v['count']} | {v['clicks']} | {v['impressions']} |")
    lines += ["", "## Priority A — top 20 podle zobrazení", "", "| URL | Kliky | Zobrazení | CTR | Pozice |", "|---|---:|---:|---:|---:|"]
    for x in priority_a[:20]:
        lines.append(f"| {x['path']} | {x['clicks']} | {x['impressions']} | {x['ctr'] * 100:.3f} % | {x['position']:.2f} |")
    lines += ["", "## Příležitosti (imprese ≥500, pozice ≤15, CTR <2 %)", "", "| URL | Kliky | Zobrazení | CTR | Pozice |", "|---|---:|---:|---:|---:|"]
    for x in sorted(opportunities, key=lambda y: y["impressions"], reverse=True)[:25]:
        lines.append(f"| {x['path']} | {x['clicks']} | {x['impressions']} | {x['ctr'] * 100:.3f} % | {x['position']:.2f} |")
    lines += ["", "## Chráněné (CTR ≥4 %, neměnit v první vlně)", ""]
    for x in sorted(protected, key=lambda y: y["clicks"], reverse=True):
        lines.append(f"- {x['path']} — {x['clicks']} kliků, CTR {x['ctr'] * 100:.2f} %")
    (OUT_DIR / "gsc-summary.md").write_text("\n".join(lines) + "\n")

    print(json.dumps({"urls": len(data), "clicks": clicks, "impressions": impressions, "ctr": round((ctr or 0) * 100, 3), "priorityA": len(priority_a), "opportunities": len(opportunities), "protected": len(protected)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
