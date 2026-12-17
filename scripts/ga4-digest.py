#!/usr/bin/env python3
"""
GA4 denní/týdenní/měsíční digest pro 4rap.cz.

Použití:
  GA4_KEY=/path/to/service-account.json GA4_PROPERTY=123456789 \
    .venv-analytics/bin/python scripts/ga4-digest.py

Volitelně --json (strojový výstup) / --days N (okno pro top stránky, default 7).

Vyžaduje: service account s GA4 Data API + přidaný jako Viewer na GA4 property.
"""
import json
import os
import sys
from datetime import date

from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import (
    DateRange, Dimension, Metric, OrderBy, RunReportRequest,
)
from google.oauth2 import service_account

KEY = os.environ.get("GA4_KEY")
PROP = os.environ.get("GA4_PROPERTY")
AS_JSON = "--json" in sys.argv
DAYS = 7
if "--days" in sys.argv:
    DAYS = int(sys.argv[sys.argv.index("--days") + 1])

if not KEY or not PROP:
    print("CHYBA: nastav GA4_KEY (cesta k service account JSON) a GA4_PROPERTY (numerické ID).")
    sys.exit(1)

creds = service_account.Credentials.from_service_account_file(KEY)
client = BetaAnalyticsDataClient(credentials=creds)
property_path = f"properties/{PROP}"


def report(dimensions, metrics, start, end, limit=100, order_metric=None):
    req = RunReportRequest(
        property=property_path,
        dimensions=[Dimension(name=d) for d in dimensions],
        metrics=[Metric(name=m) for m in metrics],
        date_ranges=[DateRange(start_date=start, end_date=end)],
        limit=limit,
    )
    if order_metric:
        req.order_bys = [OrderBy(metric=OrderBy.MetricOrderBy(metric_name=order_metric), desc=True)]
    resp = client.run_report(req)
    out = []
    for r in resp.rows:
        out.append({
            "dims": [d.value for d in r.dimension_values],
            "mets": [float(m.value) if "." in m.value else int(m.value) for m in r.metric_values],
        })
    return out


def totals(start, end):
    r = report([], ["activeUsers", "sessions", "engagementRate", "averageSessionDuration", "screenPageViews"], start, end, limit=1)
    if not r:
        return {"users": 0, "sessions": 0, "engagement": 0, "avgSession": 0, "views": 0}
    m = r[0]["mets"]
    return {"users": m[0], "sessions": m[1], "engagement": round(m[2] * 100, 1), "avgSession": round(m[3], 0), "views": m[4]}


def pct(cur, prev):
    if not prev:
        return "▲ nové" if cur else "—"
    d = (cur - prev) / prev * 100
    return f"{'▲' if d >= 0 else '▼'} {abs(d):.0f} %"


def fmt_sec(s):
    s = int(s or 0)
    return f"{s // 60}m {s % 60}s"


# ── Období ──────────────────────────────────────────────────────────────
today = totals("today", "today")
yest = totals("yesterday", "yesterday")
d7 = totals("7daysAgo", "yesterday")
d7_prev = totals("14daysAgo", "8daysAgo")
d28 = totals("28daysAgo", "yesterday")
d28_prev = totals("56daysAgo", "29daysAgo")

# ── Kanály + zdroje (posledních 7 dní) ───────────────────────────────────
channels = report(["sessionDefaultChannelGroup"], ["sessions"], f"{DAYS}daysAgo", "yesterday", limit=20, order_metric="sessions")
sources = report(["sessionSource", "sessionMedium"], ["sessions"], f"{DAYS}daysAgo", "yesterday", limit=25, order_metric="sessions")
pages = report(["pagePath"], ["screenPageViews"], f"{DAYS}daysAgo", "yesterday", limit=12, order_metric="screenPageViews")
events = report(["eventName"], ["eventCount"], f"{DAYS}daysAgo", "yesterday", limit=15, order_metric="eventCount")

if AS_JSON:
    print(json.dumps({
        "today": today, "yesterday": yest, "d7": d7, "d7_prev": d7_prev,
        "d28": d28, "d28_prev": d28_prev,
        "channels": channels, "sources": sources, "pages": pages, "events": events,
    }, ensure_ascii=False))
    sys.exit(0)

# ── Markdown digest ──────────────────────────────────────────────────────
lines = []
lines.append(f"📊 **4rap.cz — přehled** ({date.today().strftime('%d. %m. %Y')})")
lines.append("")
lines.append("**Návštěvnost**")
lines.append(f"· Dnes: {today['users']} lidí · {today['sessions']} relací")
lines.append(f"· Včera: {yest['users']} lidí · {yest['sessions']} relací")
lines.append(f"· 7 dní: {d7['users']} lidí ({pct(d7['users'], d7_prev['users'])}) · {d7['sessions']} relací")
lines.append(f"· 28 dní: {d28['users']} lidí ({pct(d28['users'], d28_prev['users'])}) · {d28['sessions']} relací")
lines.append("")
lines.append(f"**Odkud přišli** (posledních {DAYS} dní)")
for c in channels:
    lines.append(f"· {c['dims'][0]}: {c['mets'][0]}")
lines.append("")
lines.append("**Zdroje** (top)")
for s in sources[:12]:
    src, med = s["dims"][0] or "(direct)", s["dims"][1] or "(none)"
    lines.append(f"· {src} / {med}: {s['mets'][0]}")
lines.append("")
lines.append(f"**Zapojení** (posledních {DAYS} dní)")
lines.append(f"· Míra zapojení: {d7['engagement']} %")
lines.append(f"· Ø doba na relaci: {fmt_sec(d7['avgSession'])}")
lines.append("")
lines.append(f"**Top stránky** (posledních {DAYS} dní)")
for p in pages[:10]:
    lines.append(f"· {p['dims'][0]} — {p['mets'][0]}")
lines.append("")
lines.append(f"**Co dělají** (eventy, top)")
for e in events[:10]:
    lines.append(f"· {e['dims'][0]}: {e['mets'][0]}")

print("\n".join(lines))
