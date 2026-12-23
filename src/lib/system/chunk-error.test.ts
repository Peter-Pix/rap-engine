import { test } from "node:test";
import assert from "node:assert/strict";
import { isChunkLoadError } from "./chunk-error";

test("pozná chybu načtení chunku (Webpack i ESM)", () => {
  for (const msg of [
    "Loading chunk 5123 failed.",
    "Loading CSS chunk 412 failed.\n(https://4rap.cz/_next/static/css/abc.css)",
    "ChunkLoadError: Loading chunk app/raperi/page failed.",
    "Importing a module script failed.",
    "Failed to fetch dynamically imported module: https://4rap.cz/_next/static/chunks/x.js",
  ]) {
    assert.equal(isChunkLoadError(msg), true, msg);
  }
});

test("skutečné chyby aplikace nechá být", () => {
  for (const msg of [
    "Cannot read properties of undefined (reading 'map')",
    "Hydration failed because the server rendered HTML didn't match the client",
    "",
    undefined,
    null,
    42,
  ]) {
    assert.equal(isChunkLoadError(msg), false, String(msg));
  }
});
