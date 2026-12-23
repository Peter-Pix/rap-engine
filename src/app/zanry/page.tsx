import { Metadata } from "next";
import { createListingPage, createListingMetadata } from "@/components/listing/EntityTypeListing";

export const metadata: Metadata = createListingMetadata(
  "Rapové žánry a styly – přehled",
  "Přehled rapových žánrů a stylů — od boom bapu po trap, drill nebo horrorcore. Co je pro který typický a kdo ho v Česku dělá.",
);

export const revalidate = 3600;

export default createListingPage({ type: "genre", title: "Žánry" });
