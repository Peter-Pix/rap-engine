#!/usr/bin/env python3
"""Vygeneruje SVG grafy (kliky + imprese) pro článek — dark theme, zlatý akcent."""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "images" / "articles"
OUT.mkdir(parents=True, exist_ok=True)

GOLD = "#c8962e"
GRID = "rgba(255,255,255,0.08)"
TEXT = "rgba(255,255,255,0.45)"
WHITE = "#ffffff"

labels = ["Čvn", "Čvc", "Srp", "Zář", "Říj", "Lis"]


def chart(values, title, subtitle, bigval, delta, maxv, fname, fmt=lambda v: f"{v:.0f}"):
    W, H = 900, 470
    L, R, T, B = 64, 40, 92, 54
    pw, ph = W - L - R, H - T - B
    n = len(values)
    xs = [L + i * pw / (n - 1) for i in range(n)]
    ys = [T + ph - (v / maxv) * ph for v in values]

    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif">']
    parts.append(f'<rect width="{W}" height="{H}" fill="#0b0b0b"/>')
    # nadpis + velké číslo
    parts.append(f'<text x="{L}" y="34" fill="{TEXT}" font-size="14" font-weight="600">{title}</text>')
    parts.append(f'<text x="{L}" y="66" fill="{WHITE}" font-size="30" font-weight="800">{bigval}</text>')
    if delta:
        dx = L + len(bigval) * 19 + 14
        parts.append(f'<rect x="{dx}" y="44" rx="6" width="96" height="24" fill="rgba(60,180,90,0.15)"/>')
        parts.append(f'<text x="{dx+10}" y="61" fill="#5fce86" font-size="13" font-weight="700">{delta}</text>')
    parts.append(f'<text x="{L}" y="84" fill="{TEXT}" font-size="12">{subtitle}</text>')
    # grid + y labely
    ticks = 4
    for i in range(ticks + 1):
        val = maxv * i / ticks
        y = T + ph - (i / ticks) * ph
        parts.append(f'<line x1="{L}" y1="{y:.1f}" x2="{W-R}" y2="{y:.1f}" stroke="{GRID}" stroke-width="1"/>')
        parts.append(f'<text x="{L-10}" y="{y+4:.1f}" fill="{TEXT}" font-size="12" text-anchor="end">{fmt(val)}</text>')
    # plocha pod linkou
    poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys))
    parts.append(f'<polygon points="{xs[0]:.1f},{T+ph} {poly} {xs[-1]:.1f},{T+ph}" fill="{GOLD}" opacity="0.10"/>')
    # linka
    parts.append(f'<polyline points="{poly}" fill="none" stroke="{GOLD}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')
    # body + hodnoty + x labely
    for x, y, v, lb in zip(xs, ys, values, labels):
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="5" fill="{GOLD}"/>')
        parts.append(f'<text x="{x:.1f}" y="{y-14:.1f}" fill="{WHITE}" font-size="13" font-weight="700" text-anchor="middle">{fmt(v)}</text>')
        parts.append(f'<text x="{x:.1f}" y="{H-20}" fill="{TEXT}" font-size="13" text-anchor="middle">{lb}</text>')
    parts.append('</svg>')
    (OUT / fname).write_text("\n".join(parts), encoding="utf-8")
    print("✅", OUT / fname)


chart([5, 45, 51, 83, 146, 491], "Organické kliky z Googlu", "Červen – listopad 2026",
      "98,2×", "+9 720 %", 600, "top10-kliky.svg")
chart([595, 4420, 4485, 9506, 16737, 38107], "Zobrazení ve vyhledávání Googlu", "Červen – listopad 2026",
      "64×", "+6 306 %", 40000, "top10-imprese.svg", fmt=lambda v: f"{int(v/1000)}k" if v >= 1000 else f"{v:.0f}")
