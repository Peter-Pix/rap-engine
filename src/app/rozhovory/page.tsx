import { Metadata } from "next";
import { createListingPage, createListingMetadata } from "@/components/listing/EntityTypeListing";

export const metadata: Metadata = createListingMetadata(
  "Rozhovory",
  "Rozhovory a podcasty s českými a slovenskými rappery a producenty.",
);

export const revalidate = 3600;

export default createListingPage({ type: "interview", title: "Rozhovory" });
