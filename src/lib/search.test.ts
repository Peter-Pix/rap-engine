import assert from "node:assert/strict";
import test from "node:test";
import { czechPlural, normalizeSearchText, searchTitleRank } from "./search";

test("normalizeSearchText sjednotí diakritiku, velikost a whitespace", () => {
  assert.equal(normalizeSearchText("  ŘEZNÍK   "), "reznik");
  assert.equal(normalizeSearchText("Milion+   Entertainment"), "milion+ entertainment");
  assert.equal(normalizeSearchText("Praha\n\t  Brno"), "praha brno");
});

test("searchTitleRank upřednostní přesný název, prefix a slovo", () => {
  assert.ok(searchTitleRank("Grime", "grime") < searchTitleRank("Grime wave", "grime"));
  assert.ok(searchTitleRank("Grime wave", "grime") < searchTitleRank("Czech grime", "grime"));
  assert.ok(searchTitleRank("Czech grime", "grime") < searchTitleRank("Nezmapovaný", "grime"));
});

test("czechPlural pokrývá 0, 1, 2, 4, 5 a 21", () => {
  const form = (n: number) => czechPlural(n, "výsledek", "výsledky", "výsledků");
  assert.equal(form(0), "výsledků");
  assert.equal(form(1), "výsledek");
  assert.equal(form(2), "výsledky");
  assert.equal(form(4), "výsledky");
  assert.equal(form(5), "výsledků");
  assert.equal(form(21), "výsledků");
});
