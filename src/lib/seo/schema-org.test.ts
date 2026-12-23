import { test } from "node:test";
import assert from "node:assert/strict";
import { buildJsonLd, isGroupArtist, type SchemaEntity } from "./schema-org";

const BASE = "https://4rap.cz";

function artist(id: string, extra: Record<string, unknown> = {}, outbound: Record<string, string[]> = {}): SchemaEntity {
  return {
    id,
    type: "artist",
    slug: id.replace(/^artist_/, ""),
    title: id.replace(/^artist_/, ""),
    description: "generický popis",
    outbound,
    extraMeta: extra,
  };
}

const allEntities: Record<string, { type: string; slug: string }> = {
  location_brno: { type: "location", slug: "brno" },
  artist_dorian: { type: "artist", slug: "dorian" },
  label_milion: { type: "label", slug: "milion-plus" },
};

function artistLd(e: SchemaEntity) {
  const ld = buildJsonLd({ entity: e, inboundIds: [], allEntities: allEntities as never, baseUrl: BASE });
  return ld as Record<string, unknown>;
}

test("sólový interpret je Person, ne MusicGroup", () => {
  const ld = artistLd(artist("artist_calin", { occupation: ["rapper"] }));
  assert.equal(ld["@type"], "Person");
});

test("skupina zůstává MusicGroup", () => {
  const ld = artistLd(artist("artist_psh", { occupation: ["skupina"] }));
  assert.equal(ld["@type"], "MusicGroup");
  assert.equal(isGroupArtist(artist("artist_psh", { occupation: ["skupina"] })), true);
});

test("markup netvrdí, že je někdo členem někoho jiného", () => {
  const ld = artistLd(
    artist("artist_calin", { occupation: ["rapper"] }, { RELATED_TO: ["artist_dorian"] }),
  );
  // „member" v datech nemá oporu — RELAATED_TO je „příbuzný", ne „člen".
  assert.equal("member" in ld, false);
});

test("osoba má homeLocation, kapela foundingLocation", () => {
  const solo = artistLd(
    artist("artist_calin", { occupation: ["rapper"] }, { ORIGINATES_FROM: ["location_brno"] }),
  );
  assert.ok("homeLocation" in solo);
  assert.equal("foundingLocation" in solo, false);

  const group = artistLd(
    artist("artist_psh", { occupation: ["skupina"] }, { ORIGINATES_FROM: ["location_brno"] }),
  );
  assert.ok("foundingLocation" in group);
  assert.equal("homeLocation" in group, false);
});

test("datum narození jen jako validní ISO, jinak nic", () => {
  const ok = artistLd(artist("artist_calin", { occupation: ["rapper"], birthDate: "1997-08-11" }));
  assert.equal(ok.birthDate, "1997-08-11");

  for (const bad of ["NEUVEDENO", "1997", "", "11. 8. 1997"]) {
    const ld = artistLd(artist("artist_x", { occupation: ["rapper"], birthDate: bad }));
    assert.equal("birthDate" in ld, false, `nemělo projít: ${bad}`);
  }
});

test("sameAs se bere ze sourceUrls", () => {
  const ld = artistLd(
    artist("artist_calin", {
      occupation: ["rapper"],
      sourceUrls: ["https://www.discogs.com/artist/3578666", "https://www.instagram.com/calinpan/"],
    }),
  );
  assert.deepEqual(ld.sameAs, [
    "https://www.discogs.com/artist/3578666",
    "https://www.instagram.com/calinpan/",
  ]);
});

test("popis v markupu odpovídá cílenému override, ne generickému textu", () => {
  const e = artist("artist_calin", { occupation: ["rapper"] });
  const ld = artistLd(e);
  assert.match(String(ld.description), /nar\. 1997 v Kišiněvě/);
  assert.doesNotMatch(String(ld.description), /generický popis/);
});

test("recordLabel se bere z RELEASED_BY, když SIGNED_TO chybí", () => {
  const ld = artistLd(
    artist("artist_calin", { occupation: ["rapper"] }, { RELEASED_BY: ["label_milion"] }),
  );
  assert.deepEqual(ld.recordLabel, [{ "@id": `${BASE}/labely/milion-plus` }]);
});

test("@id a url zůstávají kanonické", () => {
  const ld = artistLd(artist("artist_calin", { occupation: ["rapper"] }));
  assert.equal(ld["@id"], `${BASE}/raperi/calin`);
  assert.equal(ld.url, `${BASE}/raperi/calin`);
});
