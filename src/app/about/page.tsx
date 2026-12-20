import type { Metadata } from "next";
import AboutStory from "@/components/AboutStory";
import JsonLd from "@/components/JsonLd";
import MarketingDashboardSection from "@/components/MarketingDashboardSection";
import MarketingHtmlBody from "@/components/marketing/MarketingHtmlBody";
import MarketingPageShell from "@/components/MarketingPageShell";
import { APP_NAME } from "@/lib/constants";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { loadMarketingPage, marketingMetadata } from "@/lib/marketing-cms/load";
import { marketingPageGraphSchema } from "@/lib/schema";

const fallbackTitle = "About";
const fallbackDescription =
  "It started with a kid, some chooks, and a roadside table. Vendl began about 500 metres from our front door.";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata("/about", { title: fallbackTitle, description: fallbackDescription });
}

export default async function AboutPage() {
  const page = await loadMarketingPage("/about");
  const title = page?.seoTitle || fallbackTitle;
  const description = page?.seoDescription || fallbackDescription;
  const heading = page?.title || "It started with a kid, some chooks, and a roadside table";
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/about",
          name: `${title} · ${APP_NAME}`,
          description,
          type: "AboutPage",
        })}
      />
      {page?.bodyHtml ? (
        <MarketingHtmlBody title={heading} html={page.bodyHtml} />
      ) : (
        <main className="mx-auto w-full max-w-2xl px-6 py-16">
          <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
            It started with a kid, some chooks, and a roadside table
          </h1>
          <div className="mt-10">
            <AboutStory />
          </div>
        </main>
      )}
      <MarketingDashboardSection />
    </MarketingPageShell>
  );
}
