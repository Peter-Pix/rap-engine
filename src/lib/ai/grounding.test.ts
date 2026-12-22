import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGraphIndex, buildGrounding, computeFacts } from "./grounding";
import type { CacheEntities } from "@/lib/content/cache-builder";
import type { GraphEdge } from "@/lib/content/types";
import type { ResolvedEntity } from "./types";

/**
 * Regresní test: spolupráce se počítá ze SDÍLENÝCH SKLADEB (HAS_ARTIST/FEATURES),
 * NIKDY z RELATED_TO. Dřív AI hlásila „6 spolupracovníků" jen podle graph blízkosti,
 * i když spolu nic nenahráli → to byla chyba, kterou uživatel nahlásil.
 */

const ent = (id: string, type: string, title: string): CacheEntities[string] => ({
  id, type, slug: id.replace(/^[a-z]+_/, ""), title,
  description: `${title}`, content: `${title} content`, outbound: {},
});

const entities: CacheEntities = {
  artist_a: ent("artist_a", "artist", "A"),
  artist_b: ent("artist_b", "artist", "B"),
  artist_c: ent("artist_c", "artist", "C"),
  // 2 společné skladby A+B (1× primární+feat, 1× feat+feat)
  track_1: { ...ent("track_1", "track", "Společná 1"),
    outbound: { HAS_ARTIST: ["artist_a"], FEATURES: ["artist_b"] } },
  track_2: { ...ent("track_2", "track", "Společná 2"),
    outbound: { HAS_ARTIST: ["artist_x"], FEATURES: ["artist_a", "artist_b"] } },
  // 1 společná A+C
  track_3: { ...ent("track_3", "track", "Společná 3"),
    outbound: { HAS_ARTIST: ["artist_a", "artist_c"], FEATURES: [] } },
  // RELATED_TO blízkost A<->C, ale BEZ společné skladby → nesmí se počítat
  artist_d: ent("artist_d", "artist", "D"),
};

const graph: GraphEdge[] = [
  { from: "track_1", relation: "HAS_ARTIST", to: "artist_a" },
  { from: "track_1", relation: "FEATURES", to: "artist_b" },
  { from: "track_2", relation: "FEATURES", to: "artist_a" },
  { from: "track_2", relation: "FEATURES", to: "artist_b" },
  { from: "track_3", relation: "HAS_ARTIST", to: "artist_a" },
  { from: "track_3", relation: "HAS_ARTIST", to: "artist_c" },
  // blízkost bez featů:
  { from: "artist_a", relation: "RELATED_TO", to: "artist_d" },
];

const mk = (id: string, type: string): ResolvedEntity => ({
  id, type, title: entities[id]?.title ?? id, slug: id, score: 100, via: "exact",
});
const focus: ResolvedEntity[] = [mk("artist_a", "artist")];

test("computeFacts: spolupráce = počet sdílených skladeb, ne RELATED_TO", () => {
  const gi = buildGraphIndex(graph);
  const out = computeFacts(entities, gi, focus);
  assert.match(out, /B \(2 skl\.\)/, "A+B mají 2 společné skladby");
  assert.match(out, /C \(1 skl\.\)/, "A+C mají 1 společnou skladbu");
  assert.ok(!out.includes("D ("), "RELATED_TO bez společné skladby se nepočítá");
  assert.ok(!out.includes("spolupracovníkům"), "nesmí použít staré slovo");
});

test("computeFacts: bez společných skladeb vrátí explicitní nulu", () => {
  const gi = buildGraphIndex(graph);
  const out = computeFacts(entities, gi, [mk("artist_d", "artist")]);
  assert.match(out, /[Žž]ádné doložené společné skladby/);
});

test("follow-up kontext: nejnovější tracky jsou v computed i ve whitelistu", () => {
  const e: CacheEntities = {
    artist_x: { ...ent("artist_x", "artist", "X"), outbound: { HAS_ALBUM: ["album_old", "album_new"] } },
    album_old: { ...ent("album_old", "album", "Old"), extraMeta: { year: 2019 }, publishedAt: "2019-01-01" } as never,
    album_new: { ...ent("album_new", "album", "New"), extraMeta: { year: 2024 }, publishedAt: "2024-01-01" } as never,
    track_old: { ...ent("track_old", "track", "Old Track"), outbound: { HAS_ARTIST: ["artist_x"], BELONGS_TO_ALBUM: ["album_old"] } },
    track_new: { ...ent("track_new", "track", "New Track"), outbound: { HAS_ARTIST: ["artist_x"], BELONGS_TO_ALBUM: ["album_new"] } },
  };
  const g: GraphEdge[] = [
    { from: "artist_x", relation: "HAS_ALBUM", to: "album_old" },
    { from: "artist_x", relation: "HAS_ALBUM", to: "album_new" },
    { from: "track_old", relation: "HAS_ARTIST", to: "artist_x" },
    { from: "track_new", relation: "HAS_ARTIST", to: "artist_x" },
  ];
  const gi = buildGraphIndex(g);
  const focusX: ResolvedEntity[] = [{ id: "artist_x", type: "artist", title: "X", slug: "x", score: 70, via: "history" }];
  const ctx = buildGrounding(e, gi, focusX, { maxNeighbors: 5 });
  assert.match(ctx.computed, /Nejnovější skladby: New Track \(New, 2024\)/);
  assert.ok(ctx.allowedIds.has("track_new"), "nejnovější track musí být ve whitelistu");
  assert.ok(ctx.allowedIds.has("album_new"), "nejnovější album musí být ve whitelistu");
});
