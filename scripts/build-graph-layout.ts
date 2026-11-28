#!/usr/bin/env -S npx tsx

/**
 * Build-time network graph layout for the homepage "Celá scéna" hero.
 *
 * Reads .content-cache/graph.json, picks the FULL scene (all artists + top
 * albums + top labels + top locations, pruned to connected nodes), runs a
 * deterministic Fruchterman–Reingold force-directed layout, and writes
 * positions to .content-cache/graph-layout.json.
 *
 * Usage:
 *   npx tsx scripts/build-graph-layout.ts
 *
 * Output schema (graph-layout.json):
 * {
 *   width, height,
 *   nodes: [{ id, type, slug, title, image, degree, x, y }, ...],
 *   edges: [{ source, target }, ...]   // source/target = index into nodes
 * }
 */

import * as fs from "node:fs";
import * as path from "node:path";

const CACHE_DIR = path.join(process.cwd(), ".content-cache");
const OUTPUT_FILE = path.join(CACHE_DIR, "graph-layout.json");
const WIDTH = 1200;
const HEIGHT = 800;
const ITERATIONS = 600;
const TOP_ALBUMS = 50;
const TOP_LABELS = 20;
const TOP_LOCATIONS = 20;

// Deterministic PRNG (mulberry32) for reproducible layouts
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Edge { from: string; relation: string; to: string }
interface Entity { id: string; type: string; slug: string; title: string; image?: string }

interface LayoutNode {
  id: string;
  type: string;
  slug: string;
  title: string;
  image?: string;
  degree: number;
  x: number;
  y: number;
}

interface LayoutEdge {
  source: string;
  target: string;
}

interface LayoutOutput {
  width: number;
  height: number;
  nodes: LayoutNode[];
  edges: LayoutEdge[];
}

function main() {
  if (!fs.existsSync(CACHE_DIR)) {
    console.error(`❌ Cache dir not found: ${CACHE_DIR}. Run build-content-cache first.`);
    process.exit(2);
  }

  const entities: Record<string, Entity> = JSON.parse(
    fs.readFileSync(path.join(CACHE_DIR, "entities.json"), "utf-8"),
  );
  const graph: Edge[] = JSON.parse(
    fs.readFileSync(path.join(CACHE_DIR, "graph.json"), "utf-8"),
  );

  // 1) Degree (edge count) per entity
  const degree: Record<string, number> = {};
  for (const e of graph) {
    degree[e.from] = (degree[e.from] ?? 0) + 1;
    degree[e.to] = (degree[e.to] ?? 0) + 1;
  }

  // 2) Select the FULL scene: all artists + top albums + top labels + top locations
  const selected = new Set<string>();
  const addTop = (type: string, n: number) => {
    const ids = Object.values(entities)
      .filter((e) => e.type === type)
      .map((e) => e.id)
      .sort((a, b) => (degree[b] ?? 0) - (degree[a] ?? 0))
      .slice(0, n);
    ids.forEach((id) => selected.add(id));
  };

  for (const e of Object.values(entities)) {
    if (e.type === "artist") selected.add(e.id);
  }
  addTop("album", TOP_ALBUMS);
  addTop("label", TOP_LABELS);
  addTop("location", TOP_LOCATIONS);

  // 3) Prune isolated nodes (iteratively — removing a node can orphan its neighbours)
  let visibleEdges = graph.filter(
    (e) => selected.has(e.from) && selected.has(e.to),
  );
  for (;;) {
    const connected = new Set<string>();
    for (const e of visibleEdges) {
      connected.add(e.from);
      connected.add(e.to);
    }
    const orphans = [...selected].filter((id) => !connected.has(id));
    if (orphans.length === 0) break;
    for (const id of orphans) selected.delete(id);
    visibleEdges = graph.filter(
      (e) => selected.has(e.from) && selected.has(e.to),
    );
  }

  // 4) Build nodes (sorted deterministically by degree desc, then title)
  const nodes: LayoutNode[] = Array.from(selected)
    .map((id) => {
      const e = entities[id];
      return {
        id,
        type: e.type,
        slug: e.slug,
        title: e.title,
        image: e.image,
        degree: degree[id] ?? 0,
        x: 0,
        y: 0,
      };
    })
    .sort((a, b) => b.degree - a.degree || a.title.localeCompare(b.title, "cs"));

  const nodeById = new Map(nodes.map((n) => [n.id, n] as const));
  const edges = visibleEdges
    .map((e) => ({ a: e.from, b: e.to }))
    .filter((e) => nodeById.has(e.a) && nodeById.has(e.b) && e.a !== e.b);

  const nodeCount = nodes.length;
  const AREA = WIDTH * HEIGHT;
  const K = Math.sqrt(AREA / nodeCount) * 1.1; // ideal edge length

  // 5) Fruchterman–Reingold layout
  const rng = mulberry32(42);
  for (const n of nodes) {
    n.x = WIDTH / 2 + (rng() - 0.5) * WIDTH * 0.6;
    n.y = HEIGHT / 2 + (rng() - 0.5) * HEIGHT * 0.6;
  }

  const temperature = Math.min(WIDTH, HEIGHT) * 0.1;
  const cooling = temperature / ITERATIONS;

  for (let iter = 0; iter < ITERATIONS; iter++) {
    // Repulsive forces (O(n²) — fine for ~400 nodes at build time)
    for (let i = 0; i < nodeCount; i++) {
      const v = nodes[i];
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < nodeCount; j++) {
        if (i === j) continue;
        const u = nodes[j];
        let dx = v.x - u.x;
        let dy = v.y - u.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.01) {
          dx = (rng() - 0.5) * 0.1;
          dy = (rng() - 0.5) * 0.1;
          dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        }
        const force = (K * K) / dist;
        fx += (dx / dist) * force;
        fy += (dy / dist) * force;
      }
      v.x += (fx / nodeCount) * 0.01;
      v.y += (fy / nodeCount) * 0.01;
    }

    // Attractive forces along edges
    for (const e of edges) {
      const a = nodeById.get(e.a);
      const b = nodeById.get(e.b);
      if (!a || !b) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const force = (dist * dist) / K;
      const fx = (dx / dist) * force * 0.01;
      const fy = (dy / dist) * force * 0.01;
      a.x -= fx;
      a.y -= fy;
      b.x += fx;
      b.y += fy;
    }

    // Bounds
    const margin = 40;
    for (const n of nodes) {
      n.x = Math.max(margin, Math.min(WIDTH - margin, n.x));
      n.y = Math.max(margin, Math.min(HEIGHT - margin, n.y));
    }
  }

  // 6) Re-index edges after sort
  const idToIdx = new Map(nodes.map((n, i) => [n.id, String(i)] as const));
  const layoutEdges: LayoutEdge[] = edges
    .map((e) => ({
      source: idToIdx.get(e.a)!,
      target: idToIdx.get(e.b)!,
    }))
    .filter((e) => e.source != null && e.target != null);

  const output: LayoutOutput = {
    width: WIDTH,
    height: HEIGHT,
    nodes,
    edges: layoutEdges,
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));
  console.log(`✅ Graph layout written: ${OUTPUT_FILE}`);
  console.log(`   ${nodes.length} nodes, ${layoutEdges.length} edges`);
}

main();
