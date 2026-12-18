import ProFeatureGate from "@/components/dashboard/ProFeatureGate";

export default function ProductFeedsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ProFeatureGate feature="productFeeds">{children}</ProFeatureGate>;
}
