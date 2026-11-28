#!/usr/bin/env node
/**
 * Render the full scene network to a static PNG (screenshot) for the homepage hero.
 *
 * Reads .content-cache/graph-layout.json (nodes + positions from build-graph-layout.ts)
 * and renders a clean SVG → PNG via sharp. Colored nodes by type, thin edges,
 * dark background. Used as the hero background instead of a live canvas.
 *
 * Output: public/images/scene-network.png
 */

import * as fs from "node:fs";
import * as path from "node:path";
import sharp from "sharp";

const CACHE_DIR = path.join(process.cwd(), ".content-cache");
const OUT = path.join(process.cwd(), "public", "images", "scene-network.png");

const TYPE_COLORS = {
  artist: "#c8962e",
  album: "#4ecdc4",
  track: "#95e1d3",
  genre: "#a8e6cf",
  style: "#a8e6cf",
  theme: "#a8e6cf",
  mood: "#a8e6cf",
  scene: "#a8e6cf",
  label: "#ff6b6b",
  location: "#f38181",
  article: "#cccccc",
  collective: "#c8962e",
  producer: "#c8962e",
  event: "#cccccc",
};

function main() {
  const layout = JSON.parse(
    fs.readFileSync(path.join(CACHE_DIR, "graph-layout.json"), "utf-8"),
  );

  const W = layout.width;
  const H = layout.height;
  const nodes = layout.nodes;
  const edges = layout.edges;

  const maxDegree = Math.max(...nodes.map((n) => n.degree), 1);
  const radius = (n) => 4 + (Math.log(n.degree + 1) / Math.log(maxDegree + 1)) * 15;

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // Edges (thin, low opacity)
  const edgeSvg = edges
    .map((e) => {
      const a = nodeById.get(e.source);
      const b = nodeById.get(e.target);
      if (!a || !b) return "";
      return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    })
    .join("");

  // Nodes (colored circles by type)
  const nodeSvg = nodes
    .map((n) => {
      const c = TYPE_COLORS[n.type] ?? "#cccccc";
      const r = radius(n).toFixed(1);
      return `<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${r}" fill="${c}" fill-opacity="0.85"/>`;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#0a0a0a"/>
  <g stroke="#ffffff" stroke-opacity="0.10" stroke-width="1">${edgeSvg}</g>
  <g>${nodeSvg}</g>
</svg>`;

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  sharp(Buffer.from(svg), { density: 150 })
    .png()
    .toFile(OUT)
    .then((info) => {
      console.log(`✅ Network image written: ${OUT}`);
      console.log(`   ${info.width}x${info.height}, ${(info.size / 1024).toFixed(0)} KB`);
    })
    .catch((err) => {
      console.error("❌ sharp render failed:", err.message);
      process.exit(1);
    });
}

main();
