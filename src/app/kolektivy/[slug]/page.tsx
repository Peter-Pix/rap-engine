import type { Metadata } from "next";
import type { EntityType } from "@/lib/content/constants";
import { EntityPage, generatePageMetadata, generatePageStaticParams } from "@/lib/content/page-helpers";

const TYPE: EntityType = "collective";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return generatePageMetadata(TYPE, slug) ?? {};
}

export function generateStaticParams() {
  return generatePageStaticParams(TYPE);
}

// Neindexovatelné entity se renderují on-demand; neexistující slug → 404 přes notFound.
export const dynamicParams = true;

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <EntityPage type={TYPE} slug={slug} />;
}
