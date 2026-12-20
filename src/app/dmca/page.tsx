import type { Metadata } from "next";
import DmcaContent from "@/components/DmcaContent";
import JsonLd from "@/components/JsonLd";
import MarketingHtmlBody from "@/components/marketing/MarketingHtmlBody";
import MarketingPageShell from "@/components/MarketingPageShell";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { APP_NAME } from "@/lib/constants";
import { loadMarketingPage, marketingMetadata } from "@/lib/marketing-cms/load";
import { marketingPageGraphSchema } from "@/lib/schema";

const fallbackTitle = "DMCA / Copyright";
const fallbackDescription = `Copyright and DMCA notice process for ${APP_NAME}, including our designated agent.`;

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata("/dmca", { title: fallbackTitle, description: fallbackDescription });
}

export default async function DmcaPage() {
  const page = await loadMarketingPage("/dmca");
  const title = page?.title || fallbackTitle;
  const description = page?.seoDescription || fallbackDescription;
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/dmca",
          name: `${page?.seoTitle || fallbackTitle} · ${APP_NAME}`,
          description,
        })}
      />
      {page?.bodyHtml ? (
        <MarketingHtmlBody title={title} html={page.bodyHtml} />
      ) : (
        <main className="mx-auto w-full max-w-2xl px-6 py-16">
          <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
            DMCA / Copyright
          </h1>
          <div className="mt-8">
            <DmcaContent />
          </div>
        </main>
      )}
    </MarketingPageShell>
  );
}
