/**
 * GET /api/v1 — API status and available endpoints
 */

import { withAuth } from "@/lib/api/auth";

export const GET = withAuth(async () => {
  return Response.json({
    name: "4rap Knowledge Graph API",
    version: "1.0",
    endpoints: {
      artists: {
        list: "GET /api/v1/artists?q=&limit=&offset=&sort=",
        get: "GET /api/v1/artists/[slug]",
      },
    },
    auth: "X-API-Key header required",
    cache: {
      entities: 1194,
      artists: 232,
      lastBuild: "See .content-cache/",
    },
  });
});
