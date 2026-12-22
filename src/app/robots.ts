import type { MetadataRoute } from "next";

const BASE_URL = "https://4rap.cz";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // Let crawlers render public chunks, fonts and optimized images.
        allow: ["/", "/_next/static/", "/_next/image?"],
        disallow: ["/api/", "/_next/"],
      },
      // Bulk-těžaři dat (training datasety, necitují) — zakázat.
      // AI search agenti (Perplexity, ChatGPT, Claude…) necháváme — citují nás.
      ...[
        "CCBot", "Amazonbot", "Bytespider", "Google-Extended", "FacebookBot",
        "meta-externalagent", "ImagesiftBot", "Omgili", "Omgilibot", "Diffbot",
        "Barkrowler", "PetalBot", "MistralAI", "cohere-ai", "Timpi",
        "Sidetrade", "Magpie-crawler", "Applebot-Extended",
      ].map((agent) => ({
        userAgent: agent,
        disallow: ["/"],
      })),
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
