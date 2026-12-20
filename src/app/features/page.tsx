import type { Metadata } from "next";
import FeatureHub from "@/components/features/FeatureHub";

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata("/features", {
    title: "Product Features",
    description:
      "Explore Vendl product features — online shop, pre-orders, stall checkout, costing, email, social and more.",
  });
}

export default function FeaturesPage() {
  return <FeatureHub />;
}
