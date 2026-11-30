/**
 * České/slovenské skloňování názvů měst — genitiv (2. pád).
 *
 * Používá se tam, kde se město pojí s předložkou „z" (z Ostravy, z Brna, z Prahy).
 * Standardní zeměpisné skloňování, ne žádný automatický překlad.
 */

const CITY_GENITIVE: Record<string, string> = {
  "Česko": "Česka",
  "Praha": "Prahy",
  "Slovensko": "Slovenska",
  "Bratislava": "Bratislavy",
  "Brno": "Brna",
  "Ostrava": "Ostravy",
  "Liberec": "Liberce",
  "Ústí nad Labem": "Ústí nad Labem",
  "Jihlava": "Jihlavy",
  "Cheb": "Chebu",
  "Košice": "Košic",
  "Plzeň": "Plzně",
  "Trnava": "Trnavy",
  "České Budějovice": "Českých Budějovic",
  "Handlová": "Handlové",
  "Hradec Králové": "Hradce Králové",
  "Karlovy Vary": "Karlových Varů",
  "Kladno": "Kladna",
  "Nitra": "Nitry",
  "Olomouc": "Olomouce",
  "Pardubice": "Pardubic",
  "Rychnov nad Kněžnou": "Rychnova nad Kněžnou",
  "Tábor": "Tábora",
  "Teplice": "Teplic",
  "Zlín": "Zlína",
  "Brandýs nad Labem": "Brandýsa nad Labem",
  "Chomutov": "Chomutova",
  "Dobřichovice": "Dobřichovic",
  "Francie (jižní)": "jižní Francie",
  "Hostivice": "Hostivic",
  "Kolín": "Kolína",
  "Kroměříž": "Kroměříže",
  "Londýn": "Londýna",
  "Lučenec": "Lučence",
  "Manchester": "Manchesteru",
  "Námestovo": "Námestova",
  "Nové Mesto nad Váhom": "Nového Mesta nad Váhom",
  "Ostrov": "Ostrova",
  "Partizánske": "Partizánskeho",
  "Piešťany": "Piešťan",
  "Prešov": "Prešova",
  "Ružomberok": "Ružomberka",
  "Slaný": "Slaného",
  "Starovice": "Starovic",
  "Trenčín": "Trenčína",
  "Zlaté Moravce": "Zlatých Moravců",
  "Kišiněv": "Kišiněva",
};

/** Vrátí genitiv města (2. pád). Neznámý název vrátí beze změny. */
export function genitive(city: string): string {
  return CITY_GENITIVE[city] ?? city;
}
