import type { Metadata } from "next";
import ProductLpPage from "@/components/product-lp/ProductLpPage";
import { STALL_HUB } from "@/lib/product-lp";

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata("/stall", {
    title: STALL_HUB.metaTitle,
    description: STALL_HUB.metaDescription,
  });
}

export default function StallProductPage() {
  return <ProductLpPage content={STALL_HUB} />;
}
