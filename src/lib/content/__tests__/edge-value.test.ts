import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EDGE_VALUE,
  ENTITY_VALUE,
  egoScore,
  groupInbound,
  selectEgoNeighbors,
  sortRelationGroups,
  type EgoCandidate,
} from "@/lib/content/edge-value";

const C = (id: string, type: string, edgeType?: string): EgoCandidate => ({ id, type, edgeType });

test("producent a host mají vyšší hodnotu než track", () => {
  assert.ok(egoScore(C("p1", "producer")) > egoScore(C("t1", "track")));
  assert.ok(egoScore(C("a1", "artist")) > egoScore(C("al1", "album")));
  assert.ok(egoScore(C("l1", "label")) > egoScore(C("g1", "genre")));
});

test("track s vazbou FEATURING je cennější než track bez vazby", () => {
  assert.ok(egoScore(C("t1", "track", "FEATURING")) > egoScore(C("t2", "track")));
});

test("claim se do veřejné sítě nedostane", () => {
  assert.equal(ENTITY_VALUE.claim, 0);
  const picked = selectEgoNeighbors([C("c1", "claim"), C("a1", "artist")], 8);
  assert.deepEqual(picked.map((p) => p.id), ["a1"]);
});

test("skladby nedostanou víc než dva sloty, i když je jich nejvíc", () => {
  const many = Array.from({ length: 20 }, (_, i) => C(`track_${i}`, "track"));
  const picked = selectEgoNeighbors([...many, C("producer_1", "producer")], 8);
  assert.equal(picked.filter((p) => p.type === "track").length, 2);
  assert.equal(picked[0].id, "producer_1");
});

test("pořadí je stabilní (tie-break podle id)", () => {
  const a = selectEgoNeighbors([C("x2", "track"), C("x1", "track")], 8);
  assert.deepEqual(a.map((p) => p.id), ["x1", "x2"]);
});

test("limit funguje a duplicity se sloučí", () => {
  const picked = selectEgoNeighbors(
    [C("a1", "artist"), C("a1", "artist"), C("l1", "label"), C("p1", "producer")],
    2,
  );
  assert.equal(picked.length, 2);
  assert.equal(new Set(picked.map((p) => p.id)).size, 2);
});

test("skupiny vazeb se řadí podle hodnoty — hosté a producenti první", () => {
  const groups = [
    { key: "HAS_GENRE", targets: [1, 2] },
    { key: "FEATURING", targets: [3] },
    { key: "HAS_ALBUM", targets: [4] },
    { key: "RELEASED_BY", targets: [5] },
  ];
  assert.deepEqual(
    sortRelationGroups(groups).map((g) => g.key),
    ["FEATURING", "RELEASED_BY", "HAS_ALBUM", "HAS_GENRE"],
  );
});

test("neznámá vazba nespadne a nevyhraje", () => {
  assert.equal(EDGE_VALUE["NĚCO_NOVÉHO"], undefined);
  const picked = selectEgoNeighbors([C("u1", "unknown"), C("a1", "artist")], 8);
  assert.deepEqual(picked.map((p) => p.id), ["a1"]);
});

test("zpětné odkazy se seskupí podle hodnoty a claimy zmizí", () => {
  const byId: Record<string, { id: string; type: string }> = {
    artist_1: { id: "artist_1", type: "artist" },
    producer_1: { id: "producer_1", type: "producer" },
    label_1: { id: "label_1", type: "label" },
    track_1: { id: "track_1", type: "track" },
    claim_1: { id: "claim_1", type: "claim" },
  };
  const groups = groupInbound(Object.keys(byId), (id) => byId[id]);
  assert.deepEqual(
    groups.map((g) => g.label),
    ["Producenti", "Rappeři", "Labely", "Skladby"],
  );
  assert.ok(!groups.some((g) => g.type === "claim"));
});

test("velká skupina skladeb zůstane celá v DOM, jen se vizuálně zkrátí", () => {
  const byId: Record<string, { id: string; type: string }> = {};
  for (let i = 0; i < 20; i += 1) byId[`track_${i}`] = { id: `track_${i}`, type: "track" };
  const [tracks] = groupInbound(Object.keys(byId), (id) => byId[id]);
  // Žádný odkaz se nesmí ztratit — jinak přijdeme o interní prolinkování.
  assert.equal(tracks.items.length, 20);
  assert.equal(tracks.visibleCount, 12);
  assert.equal(tracks.hidden, 8);
});
