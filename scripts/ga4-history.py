#!/usr/bin/env python3
"""Kompletní GA4 historie od 2026-04-01 — denní série + měsíční souhrny + kanály v čase."""
import json
import os
import sys
from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import (
    DateRange, Dimension, Metric, OrderBy, RunReportRequest,
)
from google.oauth2 import service_account

KEY = os.environ.get("GA4_KEY")
PROP = os.environ.get("GA4_PROPERTY")
START = os.environ.get("GA4_START", "2026-04-01")
END = os.environ.get("GA4_END", "today")

creds = service_account.Credentials.from_service_account_file(KEY)
client = BetaAnalyticsDataClient(credentials=creds)
P = f"properties/{PROP}"


def report(dims, mets, start, end, limit=100000, order_metric=None):
    req = RunReportRequest(
        property=P,
        dimensions=[Dimension(name=d) for d in dims],
        metrics=[Metric(name=m) for m in mets],
        date_ranges=[DateRange(start_date=start, end_date=end)],
        limit=limit,
    )
    if order_metric:
        req.order_bys = [OrderBy(metric=OrderBy.MetricOrderBy(metric_name=order_metric), desc=True)]
    resp = client.run_report(req)
    out = []
    for r in resp.rows:
        out.append({
            "d": [x.value for x in r.dimension_values],
            "m": [float(x.value) if "." in x.value else int(x.value) for x in r.metric_values],
        })
    return out


out = {}

# 1) denní série
daily = report(["date"], ["activeUsers", "sessions"], START, END)
out["daily"] = [{"date": r["d"][0], "users": r["m"][0], "sessions": r["m"][1]} for r in daily]

# 2) měsíční souhrn
monthly = report(["yearMonth"], ["activeUsers", "sessions", "engagementRate", "averageSessionDuration"], START, END)
out["monthly"] = [{
    "month": r["d"][0], "users": r["m"][0], "sessions": r["m"][1],
    "engagement": round(r["m"][2] * 100, 1), "avgSession": round(r["m"][3]),
} for r in monthly]

# 3) kanály po měsících
chan = report(["yearMonth", "sessionDefaultChannelGroup"], ["sessions"], START, END)
chmap = {}
for r in chan:
    month, ch = r["d"][0], r["d"][1]
    chmap.setdefault(month, {})[ch] = r["m"][0]
out["channels_by_month"] = chmap

# 4) zdroje (celé období)
src = report(["sessionSource", "sessionMedium"], ["sessions"], START, END, limit=60, order_metric="sessions")
out["sources"] = [{"source": r["d"][0] or "(direct)", "medium": r["d"][1] or "(none)", "sessions": r["m"][0]} for r in src]

# 5) top stránky (celé období)
pages = report(["pagePath"], ["screenPageViews"], START, END, limit=40, order_metric="screenPageViews")
out["pages"] = [{"path": r["d"][0], "views": r["m"][0]} for r in pages]

# 6) eventy (celé období)
ev = report(["eventName"], ["eventCount"], START, END, limit=40, order_metric="eventCount")
out["events"] = [{"event": r["d"][0], "count": r["m"][0]} for r in ev]

print(json.dumps(out, ensure_ascii=False))
