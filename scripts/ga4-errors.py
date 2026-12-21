#!/usr/bin/env python3
"""Vyšetření eventu error_boundary_triggered v GA4 (4rap.cz).

Použití:
  GA4_KEY=/path/to/service-account.json GA4_PROPERTY=536851282 \
    .venv-analytics/bin/python scripts/ga4-errors.py [--days N]

Pokud jsou parametry message/digest registrované jako vlastní dimenze,
vypíše je; jinak aspoň datum + stránku + počet.
"""
import os
import sys

from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import (
    DateRange, Dimension, Filter, FilterExpression, Metric, RunReportRequest,
)
from google.oauth2 import service_account

KEY = os.environ.get("GA4_KEY")
PROP = os.environ.get("GA4_PROPERTY")
DAYS = 7
if "--days" in sys.argv:
    DAYS = int(sys.argv[sys.argv.index("--days") + 1])

if not KEY or not PROP:
    print("CHYBA: GA4_KEY + GA4_PROPERTY")
    sys.exit(1)

creds = service_account.Credentials.from_service_account_file(KEY)
client = BetaAnalyticsDataClient(credentials=creds)
prop = f"properties/{PROP}"

event_filter = FilterExpression(
    filter=Filter(
        field_name="eventName",
        string_filter=Filter.StringFilter(value="error_boundary_triggered", match_type=Filter.StringFilter.MatchType.EXACT),
    )
)


def run(dimensions):
    req = RunReportRequest(
        property=prop,
        dimensions=[Dimension(name=d) for d in dimensions],
        metrics=[Metric(name="eventCount")],
        date_ranges=[DateRange(start_date=f"{DAYS}daysAgo", end_date="today")],
        dimension_filter=event_filter,
        limit=200,
    )
    resp = client.run_report(req)
    for row in resp.rows:
        dims = [d.value for d in row.dimension_values]
        count = row.metric_values[0].value
        print(" | ".join(dims), "—", count)


print(f"=== error_boundary_triggered, posledních {DAYS} dní ===\n")
print("1) datum · stránka · počet:")
run(["date", "pagePath"])

print("\n2) stránka · message (pokud je registrovaná dimenze):")
try:
    run(["pagePath", "customEvent:message"])
except Exception as e:
    print(f"   parametry message nejsou v GA4 registrované jako dimenze: {e}")
    print("   → pro detail chyb bychom museli zaregistrovat vlastní dimenzi.")
