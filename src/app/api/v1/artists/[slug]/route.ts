/**
 * GET /api/v1/artists/[slug] — get single artist by slug
 */

import { withAuth } from "@/lib/api/auth";
import { readEntityBySlug } from "@/lib/content/cache-reader";
import { unavailable } from "@/lib/api/disabled";

export const GET = withAuth(async (request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;
  const entity = readEntityBySlug("artist", slug);

  if (!entity) {
    return Response.json({ error: "Artist not found" }, { status: 404 });
  }

  return Response.json({
    id: entity.id,
    slug: entity.slug,
    name: entity.title,
    description: entity.description,
    realName: entity.extraMeta?.realName ?? null,
    origin: entity.extraMeta?.origin ?? null,
    birthDate: entity.extraMeta?.birthDate ?? null,
    activeSince: entity.extraMeta?.activeSince ?? null,
    status: entity.extraMeta?.status ?? null,
    image: entity.extraMeta?.image ?? null,
    profile: entity.profile ?? null,
    relations: entity.outbound,
    content: entity.content,
    url: `/raperi/${entity.slug}`,
  });
});

export const PUT = unavailable;

export const DELETE = unavailable;
