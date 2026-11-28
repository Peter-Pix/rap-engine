#!/usr/bin/env node
/**
 * One-off: copy + optimize an external screenshot into the hero image.
 * Usage: node scripts/optimize-hero-screenshot.mjs <src> [maxWidth]
 */
import sharp from "sharp";

const src = process.argv[2];
const maxW = Number(process.argv[3] || 2000);

if (!src) {
  console.error("usage: node scripts/optimize-hero-screenshot.mjs <src> [maxWidth]");
  process.exit(2);
}

sharp(src)
  .resize({ width: maxW, withoutEnlargement: true })
  .png({ quality: 85, compressionLevel: 9, palette: true })
  .toFile("public/images/scene-network.png")
  .then((i) => console.log(`OK ${i.width}x${i.height} ${(i.size / 1024).toFixed(0)} KB`))
  .catch((e) => {
    console.error("ERR", e.message);
    process.exit(1);
  });
