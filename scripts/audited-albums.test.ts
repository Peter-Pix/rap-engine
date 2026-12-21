import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

interface Entity {
  id: string;
  type: string;
  title: string;
  publishedAt?: string;
  outbound?: Record<string, string[]>;
  extraMeta?: Record<string, unknown>;
}
const entities = JSON.parse(readFileSync(".content-cache/entities.json", "utf8")) as Record<string, Entity>;
const norm = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");

describe("audited albums — trvalá datová smlouva", () => {
  it("žádné album nemá duplicitní název+interpreta v tracklistu", () => {
    const failures: string[] = [];
    for (const album of Object.values(entities)) {
      if (album.type !== "album") continue;
      const seen = new Set<string>();
      for (const trackId of album.outbound?.HAS_TRACK ?? []) {
        const track = entities[trackId];
        if (!track) continue;
        const artists = [...(track.outbound?.HAS_ARTIST ?? [])].sort().join(",");
        const signature = `${norm(track.title)}::${artists}`;
        if (seen.has(signature)) failures.push(`${album.id}: ${track.title}`);
        seen.add(signature);
      }
    }
    assert.deepEqual(failures, []);
  });

  it("Sativa má ověřených 12 skladeb, 34 minut a přesné datum", () => {
    const album = entities.album_sativa;
    assert.equal(album.outbound?.HAS_TRACK?.length, 12);
    assert.equal(album.publishedAt, "2024-11-11");
    assert.equal(album.extraMeta?.durationSec, 2040);
  });

  it("Airon Meidan má po deduplikaci 13 skladeb", () => {
    assert.equal(entities["album_airon-meidan"].outbound?.HAS_TRACK?.length, 13);
  });

  it("Strapovo EP a všech 10 tracků mají Strapa, ne Ektora", () => {
    const album = entities["album_mc-ktory-vedel-privela"];
    assert.deepEqual(album.outbound?.RELATED_ARTIST, ["artist_strapo"]);
    assert.ok(!entities.artist_ektor.outbound?.HAS_ALBUM?.includes(album.id));
    for (const trackId of album.outbound?.HAS_TRACK ?? []) {
      assert.deepEqual(entities[trackId].outbound?.HAS_ARTIST, ["artist_strapo"], trackId);
    }
  });

  it("Tetris je společné album Ektora a DJ Wiche", () => {
    const album = entities.album_tetris;
    assert.deepEqual(album.outbound?.RELATED_ARTIST, ["artist_ektor", "artist_dj-wich"]);
    assert.ok(album.outbound?.PRODUCED_BY?.includes("artist_dj-wich"));
    assert.equal(album.outbound?.HAS_TRACK?.length, 16);
    assert.equal(album.publishedAt, "2012-10-29");
  });

  it("žádné album nezveřejňuje UPC z odmítnutého importu", () => {
    const failures: string[] = [];
    for (const album of Object.values(entities)) {
      if (album.type !== "album") continue;
      const rejectedPath = join("content/entities", album.id, "tracks.rejected.json");
      const mdxPath = join("content/entities", album.id, "entity.mdx");
      let rejectedUpc = "";
      try {
        rejectedUpc = String(JSON.parse(readFileSync(rejectedPath, "utf8")).upc ?? "").trim();
      } catch {}
      if (rejectedUpc.length < 8) continue;
      try {
        if (readFileSync(mdxPath, "utf8").includes(rejectedUpc)) {
          failures.push(`${album.id}: ${rejectedUpc}`);
        }
      } catch {}
    }
    assert.deepEqual(failures, []);
  });

  it("každý track v albu má zpětný belongsToAlbum", () => {
    const failures: string[] = [];
    for (const album of Object.values(entities)) {
      if (album.type !== "album") continue;
      for (const trackId of album.outbound?.HAS_TRACK ?? []) {
        const track = entities[trackId];
        if (!track) continue;
        if (!track.outbound?.BELONGS_TO_ALBUM?.includes(album.id)) {
          failures.push(`${album.id} ← ${trackId}`);
        }
      }
    }
    assert.deepEqual(failures, []);
  });

  it("žádná entita nemá image na neexistujícím /images/alba/ (správný je /images/albums/)", () => {
    const failures: string[] = [];
    for (const [id, entity] of Object.entries(entities)) {
      const image = (entity as { image?: string }).image;
      if (typeof image === "string" && image.startsWith("/images/alba/")) {
        failures.push(`${id}: ${image}`);
      }
    }
    assert.deepEqual(failures, []);
  });
});
