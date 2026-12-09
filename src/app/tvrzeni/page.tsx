import { Metadata } from "next";
import { createListingPage, createListingMetadata } from "@/components/listing/EntityTypeListing";

export const metadata: Metadata = createListingMetadata(
  "Tvrzení",
  "Tvrzení z rozhovorů českých a slovenských rapperů — co kdo řekl, se zdrojem.",
);

export const revalidate = 3600;

export default createListingPage({ type: "claim", title: "Tvrzení" });
