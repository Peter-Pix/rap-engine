import { Metadata } from "next";
import { createListingPage, createListingMetadata } from "@/components/listing/EntityTypeListing";

export const metadata: Metadata = createListingMetadata(
  "Rapové labely v Česku a na Slovensku – přehled",
  "Přehled českých a slovenských rapových labelů — Milion+, Blakkwood, Ty Nikdy, Detektor Records a další. Roster, alba a katalog.",
);

export const revalidate = 3600;

export default createListingPage({ type: "label", title: "Labely" });
