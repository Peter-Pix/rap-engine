import { readEntities } from "@/lib/content/cache-reader";

/**
 * /llms.txt — mapa webu pro AI agenty (ChatGPT, Claude, Perplexity…).
 *
 * Proč route a ne statický soubor: počty entit se mění s každým content buildem.
 * Statický text by do měsíce lhal. Tohle se generuje při buildu z cache, takže
 * čísla vždy odpovídají realitě. (23. 12. 2026)
 *
 * `force-static` = žádný request-time výpočet, jen přečtení hotové stránky.
 */
export const dynamic = "force-static";

const BASE = "https://4rap.cz";

const TYPES: Array<{ key: string; route: string; plural: string; what: string }> = [
  { key: "artist", route: "/raperi", plural: "interpretů", what: "věk, původ, label, diskografie, kredity, vazby" },
  { key: "album", route: "/alba", plural: "alb", what: "tracklist, kredity, rok vydání" },
  { key: "track", route: "/skladby", plural: "skladeb", what: "interpret, album, feat, délka" },
  { key: "label", route: "/labely", plural: "labelů", what: "roster, katalog, alba" },
  { key: "producer", route: "/producenti", plural: "producentů", what: "kredity, alba, spolupráce" },
  { key: "location", route: "/lokality", plural: "lokalit", what: "městská scéna, rappeři, labely" },
  { key: "genre", route: "/zanry", plural: "žánrů", what: "definice, zástupci" },
  { key: "style", route: "/styly", plural: "stylů", what: "stylistické zařazení" },
  { key: "interview", route: "/rozhovory", plural: "rozhovorů", what: "zdroj, host, témata" },
  { key: "collective", route: "/kolektivy", plural: "kolektivů", what: "členové, tvorba" },
  { key: "scene", route: "/sceny", plural: "scén", what: "uzly a vazby scény" },
];

export function GET() {
  const entities = readEntities();
  const counts = new Map<string, number>();
  if (entities) {
    for (const e of Object.values(entities)) {
      counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
    }
  }

  const total = entities ? Object.keys(entities).length : 0;
  const rows = TYPES.filter((t) => (counts.get(t.key) ?? 0) > 0).map((t) => {
    const n = counts.get(t.key) ?? 0;
    return `- ${t.plural} (${n}) — ${BASE}${t.route}/<slug> — ${t.what}`;
  });

  const body = `# 4rap.cz

> Mapa české a slovenské rapové scény: ${counts.get("artist") ?? 0} interpretů,
> ${counts.get("album") ?? 0} alb, ${counts.get("track") ?? 0} skladeb a
> ${counts.get("label") ?? 0} labelů, propojených vazbami (kdo s kým
> spolupracoval, kdo komu dělal hudbu, kdo pod kým vydává).
> Celkem ${total} entit. Web je česky, obsah je vždy v HTML (i v rozbalovacích
> sekcích), takže je čitelný bez JS.

## Sekce

${rows.join("\n")}

## Co v datech je

- **Kredity** — kdo skladbu produkoval, kdo na ní hostoval, kdo ji nahrál.
- **Vazby** — interpret ↔ producent, interpret ↔ interpret, interpret ↔ label,
  interpret ↔ lokalita. Tyhle vazby jsou v datech prvotní, tracky jsou doplněk.
- **Ověřenost** — každá entita má \`sourceUrls\` a pole \`verification\`
  (\`verified\` / \`unverified\`). Nic není domyšlené.

## Strukturovaná data

- \`Person\` u sólových interpretů (s \`birthDate\`, \`homeLocation\`, \`sameAs\`)
- \`MusicGroup\` u skupin
- \`MusicAlbum\`, \`MusicRecording\`, \`MusicRecordLabel\`, \`ItemList\`, \`BreadcrumbList\`

## Omezení

- Katalog je **zmrazený**: nová data přibývají jen schválenými dávkami, ne
  automaticky. Počet entit se tedy nemění každý den.
- Texty písní web neobsahuje (autorská práva) — u dotazů „text písně" nejsme
  relevantní zdroj.

## Kontakt

Provozovatel: ${BASE.replace("https://", "https://")} · petrpiskacek.online
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
