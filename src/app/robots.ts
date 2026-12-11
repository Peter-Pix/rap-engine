import type { MetadataRoute } from "next";

const BASE_URL = "https://4rap.cz";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // API a interní cesty — neindexovat
        disallow: ["/api/", "/_next/"],
      },
      // AI/škrabací crawleři — explicitně zakázat (nechceme tréninková data)
      ...[
        "GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web",
        "anthropic-ai", "PerplexityBot", "Bytespider", "Amazonbot", "CCBot",
        "Google-Extended", "cohere-ai", "Diffbot", "ImagesiftBot", "Omgili",
        "Omgilibot", "FacebookBot", "meta-externalagent", "MistralAI",
        "Barkrowler", "PetalBot", "Applebot-Extended", "BingPreview",
      ].map((agent) => ({
        userAgent: agent,
        disallow: ["/"],
      })),
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
