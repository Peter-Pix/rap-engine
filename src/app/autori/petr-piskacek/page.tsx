import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Petr Piskáček | Autor 4RAP",
  description:
    "Petr Piskáček (Willy Tea) — rapper, producent a autor 4RAP.cz. Staví strukturovanou databázi české a slovenské rapové scény.",
};

export default function PetrPiskacekAuthorPage() {
  return (
    <>
      {/* Schema.org Person markup */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Person",
            name: "Petr Piskáček",
            alternateName: "Willy Tea",
            birthDate: "1986-10-28",
            birthPlace: "Prachatice, Česká republika",
            description:
              "Rapper, hudební producent a autor 4RAP.cz — propojené databáze české a slovenské rapové scény.",
            url: "https://4rap.cz/autori/petr-piskacek",
            sameAs: [
              "https://www.youtube.com/@WillyTea",
              "https://open.spotify.com/artist/7Jt7WtDRfbICDGKrzakY2y",
              "https://bandlab.com/willytea",
            ],
            knowsAbout: ["Hip-hop", "Rap", "Hudební produkce", "Česká rapová scéna"],
          }),
        }}
      />

      <main className="min-h-screen bg-zinc-950">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16">
          {/* Header */}
          <div className="flex items-start gap-6 mb-14">
            <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-full bg-zinc-800 ring-2 ring-white/[0.08]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/author-petr-piskacek.jpg"
                alt="Petr Piskáček (Willy Tea)"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-[#c8962e] mb-2">
                Autor
              </p>
              <h1 className="text-3xl font-black text-white tracking-tight">
                Petr Piskáček
              </h1>
              <p className="mt-3 text-zinc-400 leading-relaxed max-w-xl">
                Rapuju a produkuju jako <strong className="text-zinc-200">Willy Tea</strong>.
                Na 4RAP skládám českou a slovenskou rapovou scénu do jednoho propojeného
                celku — interprety, desky, skladby i vztahy mezi nimi.
              </p>
            </div>
          </div>

          {/* Příběh */}
          <section className="mb-14">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-widest text-zinc-400 mb-4">
              Proč to dělám
            </h2>
            <div className="space-y-4 text-zinc-300 leading-relaxed">
              <p>
                Začínal jsem v Prachaticích, deset let žil v Nottinghamu a sedm v Praze.
                Hudebně jsem přišel od taneční produkce — techno, house, dubstep — než mě
                před pár lety pohltil hip-hop.
              </p>
              <p>
                Rap u nás má víc souvislostí, než se na první pohled zdá. Kdo s kým nahrál,
                kdo odkud je, jaký label stojí za kterým zvukem. Právě tyhle nitky mě baví
                rozplétat — a 4RAP je místo, kde je to vidět celý.
              </p>
            </div>
          </section>

                    {/* Kontakt / odkazy */}
          <section>
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-widest text-zinc-400 mb-4">
              Kde mě najdeš
            </h2>
            <ul className="space-y-2">
              <li>
                <a
                  href="https://www.youtube.com/@WillyTea"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-zinc-400 hover:text-[#c8962e] transition-colors inline-flex items-center gap-2"
                >
                  → Willy Tea na YouTube
                </a>
              </li>
              <li>
                <a
                  href="https://open.spotify.com/artist/7Jt7WtDRfbICDGKrzakY2y"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-zinc-400 hover:text-[#c8962e] transition-colors inline-flex items-center gap-2"
                >
                  → Willy Tea na Spotify
                </a>
              </li>
              <li>
                <a
                  href="https://bandlab.com/willytea"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-zinc-400 hover:text-[#c8962e] transition-colors inline-flex items-center gap-2"
                >
                  → Willy Tea na BandLabu
                </a>
              </li>
              <li>
                <Link
                  href="/"
                  className="text-sm text-zinc-400 hover:text-[#c8962e] transition-colors inline-flex items-center gap-2"
                >
                  ← Zpět na 4RAP
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
