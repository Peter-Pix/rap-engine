import { Metadata } from "next";
import { createListingPage, createListingMetadata } from "@/components/listing/EntityTypeListing";

export const metadata: Metadata = createListingMetadata(
  "Rapové lokality – města a regiony CZ/SK scény",
  "Města a regiony české a slovenské rapové scény — Praha, Brno, Plzeň, Bratislava a další. Rappeři, labely a scéna podle místa.",
);

export const revalidate = 3600;

export default createListingPage({ type: "location", title: "Lokality" });
