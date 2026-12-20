import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import BlogArticleList from "@/components/blog/BlogArticleList";
import { APP_NAME } from "@/lib/constants";
import { STATIC_GUIDE_PAGES, getAllGuides } from "@/lib/blog/guides";
import { guidesIndexPath } from "@/lib/blog/paths";
import { DEFAULT_OG_IMAGE } from "@/lib/og-image";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "Guides";
const description =
  "Practical guides for home producers, farm stands and small online sellers: payments, pre-orders, inventory, marketing and selling online.";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  const meta = await marketingMetadata("/guides", { title, description });
  return {
    ...meta,
    openGraph: {
      title: `${title} · ${APP_NAME}`,
      description,
      url: guidesIndexPath(),
      type: "website",
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

export default async function GuidesPage() {
  const guides = await getAllGuides();

  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: guidesIndexPath(),
          name: `${title} · ${APP_NAME}`,
          description,
          type: "CollectionPage",
        })}
      />
      <main className="mx-auto w-full max-w-6xl px-6 py-16">
        <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
          Guides
        </h1>
        <p className="mt-3 text-base text-[var(--muted)] sm:text-lg">
          How-tos for selling at the stand, online and everywhere in between.
        </p>

        <BlogArticleList items={[...guides, ...STATIC_GUIDE_PAGES]} />
      </main>
    </MarketingPageShell>
  );
}
