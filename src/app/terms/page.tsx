import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import MarketingHtmlBody from "@/components/marketing/MarketingHtmlBody";
import MarketingPageShell from "@/components/MarketingPageShell";
import TermsContent from "@/components/TermsContent";
import { APP_NAME } from "@/lib/constants";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { loadMarketingPage, marketingMetadata } from "@/lib/marketing-cms/load";
import { marketingPageGraphSchema } from "@/lib/schema";

const fallbackTitle = "Terms";
const fallbackDescription = `Terms of use for ${APP_NAME}. SaaS agreement for stall owners, governed by South Australian and Australian law.`;

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata("/terms", { title: fallbackTitle, description: fallbackDescription });
}

export default async function TermsPage() {
  const page = await loadMarketingPage("/terms");
  const title = page?.title || fallbackTitle;
  const description = page?.seoDescription || fallbackDescription;
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/terms",
          name: `${page?.seoTitle || fallbackTitle} · ${APP_NAME}`,
          description,
        })}
      />
      {page?.bodyHtml ? (
        <MarketingHtmlBody title={title} html={page.bodyHtml} />
      ) : (
        <main className="mx-auto w-full max-w-2xl px-6 py-16">
          <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
            Terms
          </h1>
          <div className="mt-8">
            <TermsContent />
          </div>
        </main>
      )}
    </MarketingPageShell>
  );
}
