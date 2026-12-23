import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEntityDescription, buildEntityTitle } from "./entity-title";

test("Calin má cílený title na rappera, alba, písničky a texty", () => {
  assert.equal(
    buildEntityTitle({ id: "artist_calin", type: "artist", title: "Calin" }),
    "Calin – rapper z Brna, alba, písničky a spolupráce",
  );
});

test("Calin má popis s brněnským původem a obsahem", () => {
  const d = buildEntityDescription({ id: "artist_calin", type: "artist", title: "Calin" });
  assert.match(d ?? "", /brněnský rapper/);
  assert.match(d ?? "", /Přehled alb, písniček a spoluprací/);
});

test("ostatní funkční stránky zůstávají beze změny", () => {
  for (const [id, title] of [
    ["artist_ptk", "PTK"],
    ["label_krimi-dawgz", "Krimi Dawgz"],
    ["location_plzen", "Plzeň"],
    ["genre_horrorcore", "Horrorcore"],
  ]) {
    assert.equal(buildEntityTitle({ id, type: "artist", title }), title);
    assert.equal(buildEntityDescription({ id, type: "artist", title }), undefined);
  }
});

test("title neobsahuje brand suffix (doplní ho layout)", () => {
  assert.ok(!buildEntityTitle({ id: "artist_calin", type: "artist", title: "Calin" }).includes("4rap.cz"));
});

test("prázdný title zůstane bezpečný", () => {
  assert.equal(buildEntityTitle({ type: "artist", title: "  " }), "");
});
