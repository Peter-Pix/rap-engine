import { Metadata } from "next";
import { readEntities } from "@/lib/content/cache-reader";
import { ArtistsListing, type ArtistCard } from "@/components/artists/ArtistsListing";

export const metadata: Metadata = {
  title: "Rappeři",
  description: "Kompletní seznam českých a slovenských rapperů, producentů a kolektivů.",
};

export const revalidate = 3600;

export default function RaperiPage() {
  const entities = readEntities();
  if (!entities) return null;

  const all = Object.values(entities);
  const now = new Date().getFullYear();

  // last release: artistId → { title, year, full } (nejnovější album/track)
  const lastRelease: Record<string, { title: string; year: string; full: string }> = {};
  for (const e of all) {
    if (e.type !== "album" && e.type !== "track") continue;
    const artists = (e.outbound as Record<string, string[]> | undefined)?.HAS_ARTIST ?? [];
    if (!e.publishedAt) continue;
    for (const aid of artists) {
      const cur = lastRelease[aid];
      if (!cur || e.publishedAt > cur.full) {
        lastRelease[aid] = { title: e.title, year: e.publishedAt.slice(0, 4), full: e.publishedAt };
      }
    }
  }

  const cards: ArtistCard[] = all
    .filter((e) => e.type === "artist")
    .map((e) => {
      const em = (e.extraMeta ?? {}) as Record<string, unknown>;
      const birth = em.birthDate as string | undefined;
      const age = birth ? now - parseInt(birth.slice(0, 4), 10) : undefined;
      const lr = lastRelease[e.id];
      // degree = počet outbound vazeb
      const degree = Object.values(e.outbound ?? {}).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
      return {
        id: e.id,
        slug: e.slug,
        title: e.title,
        image: e.image ?? undefined,
        realName: (em.realName as string) || undefined,
        age: age && age > 0 && age < 100 ? age : undefined,
        city: (em.city as string) || undefined,
        lastRelease: lr ? `${lr.title} · ${lr.year}` : undefined,
        degree,
      };
    });

  return (
    <main className="max-w-[1100px] mx-auto px-4 sm:px-8 py-10">
      <h1 className="text-3xl font-black text-white mb-2">Rappeři</h1>
      <p className="text-sm text-white/50 mb-8 max-w-2xl">
        Interpreti, producenti a kolektivy české a slovenské rapové scény.
      </p>
      <ArtistsListing artists={cards} />
    </main>
  );
}
