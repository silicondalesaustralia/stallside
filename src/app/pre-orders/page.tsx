import type { Metadata } from "next";
import ProductLpPage from "@/components/product-lp/ProductLpPage";
import { PRE_ORDERS_HUB } from "@/lib/product-lp";

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata("/pre-orders", {
    title: PRE_ORDERS_HUB.metaTitle,
    description: PRE_ORDERS_HUB.metaDescription,
  });
}

export default function PreOrdersProductPage() {
  return <ProductLpPage content={PRE_ORDERS_HUB} />;
}
