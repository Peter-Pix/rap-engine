import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchSentinelQuery } from "./answer";

const entities = {
  album_sativa: { id: "album_sativa", type: "album", title: "Sativa", slug: "sativa" },
  album_tetris: { id: "album_tetris", type: "album", title: "Tetris", slug: "tetris" },
  artist_ektor: { id: "artist_ektor", type: "artist", title: "Ektor", slug: "ektor" },
  artist_dj_wich: { id: "artist_dj-wich", type: "artist", title: "DJ Wich", slug: "dj-wich" },
};

describe("matchSentinelQuery — šablony faktů (fáze 5)", () => {
  it("rozpozná počet skladeb u alba", () => {
    const m = matchSentinelQuery("Kolik skladeb má album Sativa?", entities);
    assert.deepEqual(m, { entityId: "album_sativa", entityTitle: "Sativa", predicate: "track_count" });
  });

  it("rozpozná datum vydání i se skloňováním slovesa", () => {
    const m = matchSentinelQuery("Kdy vyšel Tetris?", entities);
    assert.deepEqual(m, { entityId: "album_tetris", entityTitle: "Tetris", predicate: "published_at" });
  });

  it("rozpozná produkci", () => {
    const m = matchSentinelQuery("Kdo produkoval Tetris?", entities);
    assert.deepEqual(m, { entityId: "album_tetris", entityTitle: "Tetris", predicate: "produced_by" });
  });

  it("preferuje delší název entity (DJ Wich > Wich)", () => {
    const withShort = { ...entities, artist_wich: { id: "artist_wich", type: "artist", title: "Wich", slug: "wich" } };
    const m = matchSentinelQuery("Kdo dělal beat DJ Wichovi?", withShort);
    assert.equal(m?.entityId, "artist_dj-wich");
  });

  it("nechytí obecný dotaz bez entity ani bez predikátu", () => {
    assert.equal(matchSentinelQuery("Jak se máš?", entities), null);
    assert.equal(matchSentinelQuery("Sativa je super, co myslíš?", entities), null);
  });

  it("rozpozná produkci i u skladby, ne jen interpreta", () => {
    const withTrack = {
      ...entities,
      track_psh_trening: { id: "track_psh-trening", type: "track", title: "Tréning", slug: "psh-trening" },
    };
    const m = matchSentinelQuery("Kdo produkoval Tréning od PSH?", withTrack);
    assert.deepEqual(m, { entityId: "track_psh-trening", entityTitle: "Tréning", predicate: "produced_by" });
  });

  it("ignoruje diakritiku a velikost písmen", () => {
    const m = matchSentinelQuery("  KOLIK SKLADEB má SATIVA??", entities);
    assert.equal(m?.predicate, "track_count");
  });
});
