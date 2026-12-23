import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  buildEntityDescription,
  buildEntityTitle,
  listSeoOverrides,
} from "./entity-title";

const ENTITY = (id: string, title: string) => ({ id, type: "artist", title });

test("Calin má cílený title na rappera, alba a písničky", () => {
  assert.equal(
    buildEntityTitle(ENTITY("artist_calin", "Calin")),
    "Calin – rapper z Brna, alba, písničky a spolupráce",
  );
});

test("Calinův popis vede konkrétnem, ne žánrovou frází", () => {
  const d = buildEntityDescription(ENTITY("artist_calin", "Calin")) ?? "";
  assert.match(d, /nar\. 1997 v Kišiněvě/);
  assert.match(d, /Roadtrip s Viktorem Sheenem/);
  assert.doesNotMatch(d, /melodickým trapem/);
});

test("ostatní funkční stránky zůstávají beze změny", () => {
  for (const [id, title] of [
    ["label_krimi-dawgz", "Krimi Dawgz"],
    ["location_plzen", "Plzeň"],
    ["genre_drill", "Drill"],
    ["artist_forest_blunt", "Forest Blunt"],
    ["artist_dokkeytino", "Dokkeytino"],
  ]) {
    assert.equal(buildEntityTitle(ENTITY(id, title)), title);
    assert.equal(buildEntityDescription(ENTITY(id, title)), undefined);
  }
});

test("title neobsahuje brand suffix (doplní ho layout)", () => {
  for (const id of listSeoOverrides()) {
    assert.ok(!buildEntityTitle(ENTITY(id, "X")).includes("4rap.cz"));
  }
});

test("prázdný title zůstane bezpečný", () => {
  assert.equal(buildEntityTitle({ type: "artist", title: "  " }), "");
});

test("každý override drží limity pro SERP", () => {
  for (const id of listSeoOverrides()) {
    const t = buildEntityTitle(ENTITY(id, "X"));
    const d = buildEntityDescription(ENTITY(id, "X")) ?? "";
    assert.ok(t.length <= 60, `${id}: title ${t.length} znaků`);
    assert.ok(d.length >= 120, `${id}: popis moc krátký (${d.length})`);
    assert.ok(d.length <= 160, `${id}: popis ${d.length} znaků`);
  }
});

test("popisy neobsahují vatu ani vaty typu 'je známý'", () => {
  const banned = [
    /známý (melodickým|agresivním|street|svým)/i,
    /masivní/i,
    /oblíben/i,
    /jeden z nejlepších/i,
    /kombinujícím/i,
  ];
  for (const id of listSeoOverrides()) {
    const d = buildEntityDescription(ENTITY(id, "X")) ?? "";
    for (const re of banned) assert.doesNotMatch(d, re, `${id}: ${re}`);
  }
});

test("popisy neslibují neověřené věci (koncerty, ceny, prodeje)", () => {
  const banned = [/koncert/i, /vstupenk/i, /turné/i, /nejprodávanější/i];
  for (const id of listSeoOverrides()) {
    const d = buildEntityDescription(ENTITY(id, "X")) ?? "";
    // Calin je výjimka: „nejprodávanější česká deska roku" je doložené v datech
    // (Roadtrip 2023) a je to hlavní hák profilu.
    const text = id === "artist_calin" ? d.replace(/nejprodávanější[^.]*\./i, "") : d;
    for (const re of banned) assert.doesNotMatch(text, re, `${id}: ${re}`);
  }
});

test("top 20 pokrývá 15 profilů s cílenými metadaty", () => {
  // 15 profilů interpretů (1. vlna) + 8 stránek labelů/žánrů/lokalit/skladeb (2. vlna)
  assert.equal(listSeoOverrides().length, 23);
});

test("každé id override skutečně existuje v katalogu", () => {
  // Překlep v id = override se nikdy neuplatní a nikdo si toho nevšimne.
  for (const id of listSeoOverrides()) {
    const dir = join(process.cwd(), "content", "entities", id);
    assert.ok(existsSync(join(dir, "meta.json")), `chybí entita ${id}`);
  }
});

test("track override vrací interpreta v titulku, ne jen název skladby", () => {
  const t = buildEntityTitle(ENTITY("track_calin-pistacie", "Pistácie (feat. Sofian Medjmedj)"));
  assert.match(t, /^Calin – Pistácie/);
  const d = buildEntityDescription(ENTITY("track_calin-pistacie", "Pistácie (feat. Sofian Medjmedj)")) ?? "";
  assert.match(d, /Bieber Fever Tour Life/);
});
