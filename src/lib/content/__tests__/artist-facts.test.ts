import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ageFromBirthDate,
  buildArtistFacts,
  cleanInterviewTitle,
  extractQuotedTitle,
  formatAge,
  formatBirthDate,
  localizeCountry,
  parseOrigin,
  pickHookSentence,
  splitSentences,
} from "@/lib/content/artist-facts";

const NOW = new Date("2026-12-23T00:00:00Z");

describe("formatBirthDate", () => {
  it("naformátuje ISO datum do české podoby", () => {
    assert.equal(formatBirthDate("1997-08-11"), "11. 8. 1997");
    assert.equal(formatBirthDate("1985-12-04"), "4. 12. 1985");
  });

  it("neplatné nebo chybějící datum nechá prázdné", () => {
    assert.equal(formatBirthDate(undefined), null);
    assert.equal(formatBirthDate("11. 8. 1997"), null);
    assert.equal(formatBirthDate("1997-13-01"), null);
  });
});

describe("ageFromBirthDate", () => {
  it("spočítá věk, dokud narozeniny letos nebyly", () => {
    assert.equal(ageFromBirthDate("1997-08-11", NOW), 29);
  });

  it("odečte rok, když narozeniny teprve přijdou", () => {
    assert.equal(ageFromBirthDate("1997-12-31", NOW), 28);
  });

  it("zvládne narozeniny přesně v den", () => {
    assert.equal(ageFromBirthDate("1997-12-23", NOW), 29);
  });

  it("nesmysly vrací null", () => {
    assert.equal(ageFromBirthDate("", NOW), null);
    assert.equal(ageFromBirthDate(1997, NOW), null);
    assert.equal(ageFromBirthDate("1800-01-01", NOW), null);
  });
});

describe("formatAge", () => {
  it("skloňuje česky", () => {
    assert.equal(formatAge(1), "1 rok");
    assert.equal(formatAge(3), "3 roky");
    assert.equal(formatAge(29), "29 let");
  });
});

describe("parseOrigin", () => {
  it("rozbalí závorku a přesune 'žije v' do města", () => {
    const o = parseOrigin("Kišiněv (Moldavsko); žije v Brně", "Brno");
    assert.equal(o.place, "Kišiněv, Moldavsko");
    assert.equal(o.city, "Brno");
  });

  it("bez pole city nechá lokál v celé frázi", () => {
    const o = parseOrigin("Kišiněv (Moldavsko); žije v Brně", undefined);
    assert.equal(o.place, "Kišiněv, Moldavsko");
    assert.equal(o.city, null);
    assert.equal(o.lives, "žije v Brně");
  });

  it("nechá samotné město", () => {
    const o = parseOrigin("Pardubice", "Pardubice");
    assert.equal(o.place, "Pardubice");
    assert.equal(o.city, "Pardubice");
  });

  it("bez dat nic nevymyslí", () => {
    assert.deepEqual(parseOrigin(undefined, undefined), { place: null, city: null, lives: null });
  });
});

describe("localizeCountry", () => {
  it("převede anglický název země na český", () => {
    assert.equal(localizeCountry("Bratislava-Petržalka, Slovakia"), "Bratislava-Petržalka, Slovensko");
  });

  it("nechá být, co už je česky nebo co nezná", () => {
    assert.equal(localizeCountry("Cheb, Česko"), "Cheb, Česko");
    assert.equal(localizeCountry("Kišiněv, Moldavsko"), "Kišiněv, Moldavsko");
  });
});

describe("splitSentences / pickHookSentence", () => {
  it("rozdělí kontext na věty", () => {
    assert.deepEqual(splitSentences("První věta. Druhá věta!"), ["První věta.", "Druhá věta!"]);
  });

  it("vybere konkrétní větu, ne první", () => {
    const note =
      "Rapper z Brna. Debut Svědomí (2020). Roadtrip s Viktorem Sheenem (2023) = nejprodávanější česká deska roku.";
    const hook = pickHookSentence(note);
    assert.equal(hook, "Roadtrip s Viktorem Sheenem (2023) = nejprodávanější česká deska roku.");
  });

  it("nezlomí větu na zkratce „ft.“", () => {
    const sentences = splitSentences("Debut 7 (2018, Hvězdy ft. Calin). Fatamorgana (2019).");
    assert.deepEqual(sentences, ["Debut 7 (2018, Hvězdy ft. Calin).", "Fatamorgana (2019)."]);
  });

  it("nedá přednost výčtu releasů před konkrétním úspěchem", () => {
    const note =
      "Debut Airon Meidan (2008, s DJ Enemym), první sólové Topství (2011). První český sólový rapper na O2 areně (2024).";
    assert.equal(pickHookSentence(note), "První český sólový rapper na O2 areně (2024).");
  });

  it("radši nic než nudu", () => {
    assert.equal(pickHookSentence("Je to oblíbený rapper."), null);
    assert.equal(pickHookSentence(undefined), null);
  });

  it("nevybere poznámku o kvalitě dat ani řetěz alb přes šipky", () => {
    assert.equal(
      pickHookSentence("Přesné datum narození není veřejné (pravděpodobně 1994)."),
      null,
    );
    assert.equal(
      pickHookSentence("→ Kapitán Láska → Moby Dick → DOWN4LIFE → Done (2025, s Ideou)."),
      null,
    );
  });

  it("nevybere statistický útržek", () => {
    assert.equal(pickHookSentence("Deezer fanoušků: 200. Label Bigg Boss."), null);
  });
});

describe("extractQuotedTitle / cleanInterviewTitle", () => {
  it("vytáhne repliku v uvozovkách", () => {
    assert.equal(
      extractQuotedTitle('James Cole - "Český rap je k*nda, co smrdí jako tuňák"'),
      "Český rap je k*nda, co smrdí jako tuňák",
    );
    assert.equal(
      extractQuotedTitle('DOKKEYTINO : „Cítim sa rovnako rapper, ako producent."'),
      "Cítim sa rovnako rapper, ako producent.",
    );
  });

  it("bez repliky vrací null", () => {
    assert.equal(extractQuotedTitle("Annet X: Pro svoje dušení zdraví vypínám internet"), null);
  });

  it("uklidí suffix z názvu rozhovoru", () => {
    assert.equal(cleanInterviewTitle('ADISS : "Nová škola" | ROZHOVOR'), 'ADISS : "Nová škola"');
  });
});

describe("buildArtistFacts", () => {
  it("Calin: věk, datum, odkud, od kdy, label, jméno", () => {
    const { facts } = buildArtistFacts(
      {
        extraMeta: {
          realName: "Călin Panfili",
          birthDate: "1997-08-11",
          origin: "Kišiněv (Moldavsko); žije v Brně",
          city: "Brno",
          activeSince: "2016",
          label: "Rychlí kluci / Warner Music",
        },
      },
      { now: NOW },
    );
    const keys = facts.map((f) => f.key);
    assert.deepEqual(keys, ["vek", "narozeni", "puvod", "scena", "label", "jmeno"]);
    assert.equal(facts[0].value, "29 let");
    assert.equal(facts[1].value, "11. 8. 1997");
    assert.equal(facts[2].value, "Kišiněv, Moldavsko → Brno");
  });

  it("bez data narození nevyrobí prázdný věk", () => {
    const { facts } = buildArtistFacts(
      { extraMeta: { origin: "Námestovo, Slovensko", activeSince: "2014" } },
      { now: NOW },
    );
    const keys = facts.map((f) => f.key);
    assert.ok(!keys.includes("vek"));
    assert.ok(!keys.includes("narozeni"));
    assert.equal(facts[0].key, "puvod");
  });

  it("prázdná entita nevyhodí ani nespadne", () => {
    assert.deepEqual(buildArtistFacts({}, { now: NOW }), { facts: [], hook: null });
  });

  it("hák z rozhovoru má přednost před kontextem", () => {
    const { hook } = buildArtistFacts(
      { extraMeta: { note: "Debut (2020)." } },
      {
        now: NOW,
        interviews: [{ title: 'Ektor - "Rap je pro mě terapie."', slug: "ektor-rap" }],
      },
    );
    assert.equal(hook?.text, "Rap je pro mě terapie.");
    assert.equal(hook?.kind, "quote");
    assert.equal(hook?.href, "/rozhovory/ektor-rap");
  });

  it("bez rozhovoru použije kontext profilu", () => {
    const { hook } = buildArtistFacts(
      { extraMeta: { note: "Absolvent Masarykovy univerzity v Brně. Alter ego Skippy McDippy." } },
      { now: NOW },
    );
    assert.equal(hook?.attribution, "kontext profilu");
    assert.equal(hook?.kind, "fact");
    assert.ok(hook?.text.includes("Skippy"));
  });
});
