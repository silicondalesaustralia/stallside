import type { Metadata } from "next";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import MarketingHtmlBody from "@/components/marketing/MarketingHtmlBody";
import MarketingPageShell from "@/components/MarketingPageShell";
import { APP_NAME } from "@/lib/constants";
import { loadMarketingPage, marketingMetadata } from "@/lib/marketing-cms/load";
import { isCustomMarketingPath } from "@/lib/marketing-cms/reserved";
import { marketingPageGraphSchema } from "@/lib/schema";

type Props = { params: Promise<{ marketingSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { marketingSlug } = await params;
  const path = `/${marketingSlug}`;
  if (!isCustomMarketingPath(path)) return {};
  const page = await loadMarketingPage(path);
  if (!page || page.kind !== "CUSTOM" || page.status !== "PUBLISHED") return {};
  return marketingMetadata(path, {
    title: page.seoTitle || page.title,
    description: page.seoDescription,
  });
}

export default async function CustomMarketingPage({ params }: Props) {
  const { marketingSlug } = await params;
  const path = `/${marketingSlug}`;
  if (!isCustomMarketingPath(path)) notFound();
  const page = await loadMarketingPage(path);
  if (!page || page.kind !== "CUSTOM" || page.status !== "PUBLISHED") notFound();
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path,
          name: `${page.seoTitle || page.title} · ${APP_NAME}`,
          description: page.seoDescription,
        })}
      />
      <MarketingHtmlBody title={page.title} html={page.bodyHtml} />
    </MarketingPageShell>
  );
}
