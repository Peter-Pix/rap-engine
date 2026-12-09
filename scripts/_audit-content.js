const fs = require("fs");
const c = require("../.content-cache/entities.json");
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const tracks = Object.values(c).filter((e) => e.type === "track");
const albums = Object.values(c).filter((e) => e.type === "album");
const aiTrack = tracks.filter((e) => /je (skladba|singl|track) od|je skladba od/.test(e.description || ""));
const aiAlbum = albums.filter((e) => /je (album|deska|mixtape|ep) od|je album od/.test(e.description || ""));

console.log("=== AI POPISY ===");
console.log("tracky:", tracks.length, "| AI popis:", aiTrack.length);
console.log("alba:", albums.length, "| AI popis:", aiAlbum.length);

const labelCount = {};
for (const t of tracks) {
  const r = JSON.parse(fs.readFileSync("content/entities/" + t.id + "/relations.json", "utf8"));
  for (const l of (r.labels || [])) {
    const ln = c[l]?.title || l;
    labelCount[ln] = (labelCount[ln] || 0) + 1;
  }
}
console.log("\n=== LABELY (top 15) ===");
for (const [l, n] of Object.entries(labelCount).sort((a, b) => b[1] - a[1]).slice(0, 15)) {
  console.log("  " + n + "x " + l);
}

// gramatika: "od <Víceslovné Jméno>" v nominativu (místo genitivu)
const multiName = new RegExp("od ([A-ZÁ-Ž][a-zá-ž]+ [A-ZÁ-Ž][a-zá-ž]+)");
let odErr = 0;
for (const e of [...aiTrack, ...aiAlbum]) {
  if (multiName.test(e.description || "")) odErr++;
}
console.log("\n=== gramatika: popis s neskloněným 'od X Y' ===");
console.log("potenciálně neskloněných:", odErr);
