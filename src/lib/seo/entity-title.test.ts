import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEntityTitle } from "./entity-title";

test("label title includes label intent (Krimi Dawgz)", () => {
  assert.equal(buildEntityTitle({ type: "label", title: "Krimi Dawgz" }), "Krimi Dawgz – label, rappeři a alba");
});

test("artist title includes rapper intent (PTK, Calin)", () => {
  assert.equal(buildEntityTitle({ type: "artist", title: "PTK" }), "PTK – rapper, alba, tracky a spolupráce");
  assert.equal(buildEntityTitle({ type: "artist", title: "Calin" }), "Calin – rapper, alba, tracky a spolupráce");
});

test("location and genre titles match query intent", () => {
  assert.equal(buildEntityTitle({ type: "location", title: "Plzeň" }), "Plzeň – rapová scéna, rappeři a alba");
  assert.equal(buildEntityTitle({ type: "genre", title: "Horrorcore" }), "Horrorcore – žánr, rappeři a skladby");
});

test("title neobsahuje brand suffix (doplní ho layout)", () => {
  assert.ok(!buildEntityTitle({ type: "album", title: "Tetris" }).includes("4rap.cz"));
});

test("neznámý typ a prázdný title zůstanou bezpečné", () => {
  assert.equal(buildEntityTitle({ type: "article", title: "Text" }), "Text");
  assert.equal(buildEntityTitle({ type: "artist", title: "  " }), "");
});
