import { test } from "node:test";
import assert from "node:assert/strict";
import { getFollowUpSuggestions, getInitialSuggestions } from "./suggestions";

function labels(turns: Parameters<typeof getFollowUpSuggestions>[0]): string[] {
  return getFollowUpSuggestions(turns).map((s) => s.label);
}

test("initial suggestions are unique and non-empty", () => {
  const initial = getInitialSuggestions();
  assert.ok(initial.length >= 4);
  assert.equal(new Set(initial.map((s) => s.label)).size, initial.length);
});

test("artist answer leads to albums/collaborations", () => {
  const out = labels([{ question: "Kdo je Smack?", sources: [{ title: "Smack", type: "artist" }] }]);
  assert.ok(out.includes("Jaká alba Smack vydal?"), out.join(" | "));
  assert.ok(out.includes("S kým nejvíc spolupracoval Smack?"), out.join(" | "));
  assert.ok(!out.includes("Kdo je Smack?"), "už položenou otázku nenabízet");
  assert.equal(new Set(out).size, out.length);
});

test("album answer leads to production and guests", () => {
  const out = labels([{ question: "Co je Tetris?", sources: [{ title: "Tetris", type: "album" }] }]);
  assert.ok(out.includes("Kdo produkoval album Tetris?"), out.join(" | "));
  assert.ok(out.includes("Kteří hosté jsou na albu Tetris?"), out.join(" | "));
});

test("asked follow-ups are filtered and generic questions fill the gap", () => {
  const asked = [
    "Jaká alba Smack vydal?",
    "S kým nejvíc spolupracoval Smack?",
    "Kolik skladeb má Smack?",
    "Odkud je Smack?",
    "Jaké žánry dělá Smack?",
  ];
  const out = labels([
    ...asked.map((q) => ({ question: q, sources: [{ title: "Smack", type: "artist" }] })),
    { question: "Kdo je Smack?", sources: [{ title: "Smack", type: "artist" }] },
  ]);
  assert.equal(out.length, 4);
  for (const q of asked) assert.ok(!out.includes(q), `nesmí nabídnout už položené: ${q}`);
  assert.equal(new Set(out).size, out.length);
});

test("refused answer falls back to discovery questions", () => {
  const out = labels([{ question: "Něco neznámého", sources: [] }]);
  assert.equal(out.length, 4);
  assert.equal(new Set(out).size, 4);
  assert.ok(out.some((q) => q.includes("nejvíc") || q.includes("Nejstarší") || q.includes("žánry")));
});
