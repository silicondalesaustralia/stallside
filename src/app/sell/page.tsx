import type { Metadata } from "next";
import SellHub from "@/components/sell/SellHub";
import { SITE_URL } from "@/lib/legal";
import { sellDocumentTitle, sellSocialTitle } from "@/lib/sell/page-title";

const FALLBACK_TITLE = "Sell What You Make Online — Tools for Makers";

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  const meta = await marketingMetadata("/sell", {
    title: FALLBACK_TITLE,
    description:
      "Make products from ingredients, materials or parts? Explore Vendl for 120 maker businesses, with tools for selling, costing, orders and marketing.",
  });
  const title = sellDocumentTitle(
    typeof meta.title === "string" ? meta.title : FALLBACK_TITLE,
  );
  const socialTitle = sellSocialTitle(title);
  return {
    ...meta,
    title,
    openGraph: {
      title: socialTitle,
      description:
        "Find the Vendl tools for your kind of maker business — shop, costs, orders and marketing.",
      url: `${SITE_URL}/sell`,
    },
    twitter: {
      title: socialTitle,
    },
  };
}

export default function SellHubPage() {
  return <SellHub />;
}
