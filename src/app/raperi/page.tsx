import { Metadata } from "next";
import { readEntities } from "@/lib/content/cache-reader";
import { ArtistsListing, type ArtistCard } from "@/components/artists/ArtistsListing";

export const metadata: Metadata = {
  // 9 336 zobrazení, CTR 0,739 %, pozice 8,03 — titulek „Rappeři" nese nulu
  // informace, v SERPu nemá čím zaujmout.
  title: "Čeští a slovenští rappeři – seznam interpretů",
  description:
    "Seznam českých a slovenských rapperů, producentů a kolektivů na 4rap.cz — profily s alby, písničkami a vazbami. Od Ektora po PTK.",
};

export const revalidate = 3600;

export default function RaperiPage() {
  const entities = readEntities();
  if (!entities) return null;

  const all = Object.values(entities);
  const now = new Date().getFullYear();

  const cards: ArtistCard[] = all
    .filter((e) => e.type === "artist")
    .map((e) => {
      const em = (e.extraMeta ?? {}) as Record<string, unknown>;
      const birth = em.birthDate as string | undefined;
      const age = birth ? now - parseInt(birth.slice(0, 4), 10) : undefined;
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
        degree,
      };
    });

  return (
    <main className="max-w-[1100px] mx-auto px-4 sm:px-8 py-10">
      {/* ItemList — rozcestník je pro Google jen hromada odkazů, dokud mu
          neřekneme „tohle je seznam interpretů v tomhle pořadí". Ostatní
          rozcestníky to mají přes createListingPage; /raperi je vlastní
          komponenta, takže si ho staví sám. (23. 12. 2026) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Čeští a slovenští rappeři",
            numberOfItems: cards.length,
            itemListElement: cards.slice(0, 50).map((c, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: c.title,
              url: `https://4rap.cz/raperi/${c.slug}`,
            })),
          }).replace(/</g, "\\u003c"),
        }}
      />
      <h1 className="text-3xl font-black text-white mb-2">Rappeři</h1>
      <p className="text-sm text-white/50 mb-8 max-w-2xl">
        Interpreti, producenti a kolektivy české a slovenské rapové scény.
      </p>
      <ArtistsListing artists={cards} />
    </main>
  );
}
