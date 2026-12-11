import { Metadata } from "next";
import { readEntities } from "@/lib/content/cache-reader";
import { InterviewsListing, type InterviewCard } from "@/components/interviews/InterviewsListing";

export const metadata: Metadata = {
  title: "Rozhovory",
  description: "Rozhovory a podcasty s českými a slovenskými rappery a producenty.",
};

export const revalidate = 3600;

export default function RozhovoryPage() {
  const entities = readEntities();
  if (!entities) return null;

  const all = Object.values(entities);

  const cards: InterviewCard[] = [];
  const intervieweeSet = new Set<string>();
  const channelSet = new Set<string>();

  for (const e of all) {
    if (e.type !== "interview") continue;
    const iveeIds = (e.outbound as any)?.INTERVIEWS ?? [];
    // resolve interviewee jména
    const names: string[] = [];
    for (const id of iveeIds) {
      const a = entities[id];
      if (a) names.push(a.title);
    }
    if (names.length === 0) names.push("—");
    const em = e.extraMeta as Record<string, unknown> | undefined;
    const durationMin = Math.round(((em?.durationSeconds as number) ?? 0) / 60);

    // hook — hlavní téma z analýzy (analysis.json)
    let hook: string | undefined;
    try {
      const fs = require("fs");
      const ap = `content/entities/${e.id}/analysis.json`;
      if (fs.existsSync(ap)) {
        const a = JSON.parse(fs.readFileSync(ap, "utf-8"));
        hook = a.topics?.[0]?.topic;
      }
    } catch {}

    cards.push({
      id: e.id,
      slug: e.slug,
      title: e.title,
      image: e.image ?? undefined,
      interviewees: names,
      channel: (em?.channel as string) ?? "—",
      year: e.publishedAt ? e.publishedAt.slice(0, 4) : "—",
      durationMin,
      hook,
    });
    names.forEach((n) => intervieweeSet.add(n));
    if (em?.channel) channelSet.add(em.channel as string);
  }

  cards.sort((a, b) => b.year.localeCompare(a.year));

  return (
    <main className="max-w-[1100px] mx-auto px-4 sm:px-8 py-10">
      <h1 className="text-3xl font-black text-white mb-2">Rozhovory</h1>
      <p className="text-sm text-white/50 mb-8 max-w-2xl">
Rozhovory s rappery a producenty — ověřené závěry, spolupráce a milníky, které z nich vyplývají. Bez zkomolených přepisů, jen to podstatné.
      </p>
      <InterviewsListing
        interviews={cards}
        interviewees={Array.from(intervieweeSet).sort((a, b) => a.localeCompare(b))}
        channels={Array.from(channelSet).sort((a, b) => a.localeCompare(b))}
      />
    </main>
  );
}
