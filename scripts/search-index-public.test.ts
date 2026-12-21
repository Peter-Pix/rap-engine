import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

interface Entity {
  id: string;
  type: string;
  extraMeta?: Record<string, unknown>;
}
const entities = JSON.parse(readFileSync(".content-cache/entities.json", "utf8")) as Record<string, Entity>;
const searchIndex = JSON.parse(readFileSync(".content-cache/search-index.json", "utf8")) as Array<{ id: string }>;

describe("veřejný vyhledávací index — publikační pravidla", () => {
  it("neobsahuje žádné deprecated entity", () => {
    const failures = searchIndex
      .map((entry) => entry.id)
      .filter((id) => entities[id]?.extraMeta?.status === "deprecated" || id.startsWith("deprecated-"));
    assert.deepEqual(failures, []);
  });

  it("obsahuje jen approved claimy (neznámý stav = mimo)", () => {
    const failures = searchIndex
      .map((entry) => entry.id)
      .filter((id) => entities[id]?.type === "claim" && entities[id]?.extraMeta?.status !== "approved");
    assert.deepEqual(failures, []);
  });

  it("claimy mimo index zůstávají mimo veřejné vyhledávání", () => {
    const claimIds = Object.keys(entities).filter((id) => entities[id].type === "claim");
    const indexed = new Set(searchIndex.map((entry) => entry.id));
    const leaked = claimIds.filter((id) => entities[id].extraMeta?.status !== "approved" && indexed.has(id));
    assert.deepEqual(leaked, []);
  });
});
