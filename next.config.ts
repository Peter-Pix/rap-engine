import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Turbopack — explicit root to avoid watching entire /Users/
  turbopack: {
    root: process.cwd(),
  },
  // Dev: povolit přístup z lokální sítě (testování na mobilu).
  // Bez tohoto Next.js blokuje cross-origin HMR/JS requesty a klientský
  // JS se nikdy nenahydratuje → tlačítka (lupa, menu) jsou mrtvá.
  allowedDevOrigins: [
    "172.20.10.6",
    "172.20.10.*",
    "192.168.*",
    "10.*",
    "*.local",
    "localhost",
  ],
  // Obrázky: lokální /public/images přes next/image; vzdálené jen Deezer CDN.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn-images.dzcdn.net" },
    ],
  },
  // Static export-friendly — no server runtime needed
  output: "standalone",
  staticPageGenerationTimeout: 180, // 3 min (default 60s) — heavy entity pages
  experimental: {
    // Globální 404 — Next.js 16 nezachytí notFound() z dynamických rout do
    // app/not-found.tsx (v SSR vrací prázdný shell). global-not-found se
    // renderuje na úrovni routingu a vrací kompletní HTML. (12. 10. 2026)
    globalNotFound: true,
    // Omezení paralelních SSG workerů — 8GB MacBook Air padá na OOM,
    // když 7 workerů naráz renderuje obří rapper stránky (Yzomandias 271 tracků).
    // 2 workery = pomalejší build, ale bez swap death. (11. 10. 2026)
    cpus: 2,
  },
  // Bezpečnostní hlavičky (globálně, vč. statických assetů).
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
        ],
      },
    ];
  },
  // Legacy URL vzory (staré odkazy/index) → aktuální routy. Oprava 404 z GA4.
  async redirects() {
    return [
      { source: "/artist/:slug", destination: "/raperi/:slug", permanent: true },
      { source: "/tag/:slug", destination: "/hledat?q=:slug", permanent: false },
      { source: "/theme/:slug", destination: "/temata/:slug", permanent: true },
      { source: "/scena", destination: "/sceny", permanent: true },
      { source: "/autori", destination: "/autori/petr-piskacek", permanent: false },
      { source: "/labely/:slug/raperi", destination: "/labely/:slug", permanent: true },
      { source: "/raperi/:slug/alba", destination: "/raperi/:slug", permanent: true },
      // Sloučené duplicity (22. 12. 2026) — zachovat staré odkazy
      { source: "/raperi/fatte", destination: "/raperi/dj-fatte", permanent: true },
      { source: "/raperi/modr-hory", destination: "/raperi/modre-hory", permanent: true },
      { source: "/raperi/nicholas-nais", destination: "/raperi/nicholas-naison", permanent: true },
      { source: "/raperi/regie-257", destination: "/raperi/regie", permanent: true },
      { source: "/raperi/koukr", destination: "/raperi/kamil-hoffmann", permanent: true },
      { source: "/raperi/mike-roft", destination: "/raperi/indigo", permanent: true },
      { source: "/alba/2-mouchy-1-ranou-2026", destination: "/alba/2-mouchy-1-ranou", permanent: true },
      { source: "/alba/al-capone-s-vault", destination: "/alba/al-capones-vault", permanent: true },
      { source: "/alba/diamant-2018", destination: "/alba/diamant", permanent: true },
      { source: "/alba/done-2025", destination: "/alba/done", permanent: true },
      { source: "/alba/human-writes-2009", destination: "/alba/human-writes", permanent: true },
      { source: "/alba/koupili-jsme-boha-aby-za-nas-makal-2026", destination: "/alba/koupili-jsme-boha-aby-za-nas-makal", permanent: true },
      { source: "/alba/melodrama-2025", destination: "/alba/melodrama", permanent: true },
      { source: "/alba/mixdown-season-2025", destination: "/alba/mixdown-season", permanent: true },
      { source: "/alba/mladej-hladovej-2020", destination: "/alba/mladej-hladovej", permanent: true },
      { source: "/alba/monarchia-2026", destination: "/alba/monarchia", permanent: true },
      { source: "/alba/nomad-2-the-long-way-home", destination: "/alba/nomad-2", permanent: true },
      { source: "/alba/reflex-2022", destination: "/alba/reflex", permanent: true },
      { source: "/alba/rev-2024", destination: "/alba/rev", permanent: true },
      { source: "/alba/tetris-2012", destination: "/alba/tetris", permanent: true },
      { source: "/alba/to-je-vrazda-napsal-2023", destination: "/alba/to-je-vrazda-napsal", permanent: true },
      { source: "/alba/trap-menu-2023", destination: "/alba/trap-menu", permanent: true },
    ];
  },
};

export default nextConfig;
