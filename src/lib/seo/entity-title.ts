// Cílené SEO override pouze pro stránky s nízkým CTR.
// Ostatní entity vracejí původní title/description — funkční stránky neměníme.

export interface TitleEntity {
  id?: string;
  type: string;
  title: string;
}

const TITLE_OVERRIDES: Record<string, string> = {
  // Calin: 23 834 zobrazení, CTR 0,193 %, pozice 8,44 — dotazy míří
  // na rappera, alba a písničky, ne na holé jméno.
  artist_calin: "Calin – rapper z Brna, alba, písničky a spolupráce",
};

const DESCRIPTION_OVERRIDES: Record<string, string> = {
  artist_calin:
    "Calin je brněnský rapper známý melodickým trapem a texty o lásce. Přehled alb, písniček a spoluprací na 4rap.cz.",
};

export function buildEntityTitle(entity: TitleEntity): string {
  const title = String(entity.title ?? "").trim();
  if (!title) return title;
  return (entity.id && TITLE_OVERRIDES[entity.id]) || title;
}

export function buildEntityDescription(entity: TitleEntity): string | undefined {
  if (entity.id && DESCRIPTION_OVERRIDES[entity.id]) return DESCRIPTION_OVERRIDES[entity.id];
  return undefined;
}
