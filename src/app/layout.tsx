import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { GoogleAnalytics, PageViewTracker, EngagementTracker, SectionTracking } from "@/components/analytics";
import { ChunkRecovery } from "@/components/system/chunk-recovery";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL ?? "https://4rap.cz"),
  title: {
    default: "4rap.cz — Mapa české rapové scény",
    template: "%s | 4rap.cz",
  },
  description:
    "Propojená databáze české a slovenské rapové scény — rapperi, alba, labely, lokality, producenti. Najdi koho hledáš, objev koho neznáš.",
  keywords: [
    "česká rapová scéna",
    "czech rap",
    "rapper",
    "hip hop",
    "drill",
    "trap",
  ],
  authors: [{ name: "4rap.cz", url: "https://4rap.cz" }],
  creator: "4rap.cz",
  icons: {
    icon: "/icon.png",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "cs_CZ",
    url: "https://4rap.cz",
    siteName: "4rap.cz",
    title: "4rap.cz — Mapa české rapové scény",
    description:
      "Propojená databáze české a slovenské rapové scény — rapperi, alba, labely, lokality, producenti. Najdi koho hledáš, objev koho neznáš.",
    images: [
      {
        url: "/og-image.png",
        width: 1024,
        height: 1024,
        alt: "4rap.cz — Mapa české rapové scény",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="cs">
      <body className="bg-zinc-950 text-zinc-100 antialiased">
        <ChunkRecovery />
        <GoogleAnalytics />
        <PageViewTracker />
        <EngagementTracker />
        <SectionTracking />
        <Header />
        <main className="min-h-screen">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
