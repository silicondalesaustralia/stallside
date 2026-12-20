import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import { APP_NAME } from "@/lib/constants";
import { FEATURED_ON_BADGES } from "@/lib/featured-on";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "Featured on";
const description = `Places where ${APP_NAME} has been listed and featured.`;

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata("/featured-on", { title, description });
}

export default function FeaturedOnPage() {
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/featured-on",
          name: `${title} · ${APP_NAME}`,
          description,
          type: "WebPage",
        })}
      />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1
          className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}
        >
          Featured on
        </h1>
        <p className="mt-3 text-base text-[var(--muted)] sm:text-lg">
          Directories and roundups that have listed {APP_NAME}.
        </p>
        <ul className="mt-10 flex flex-wrap items-center gap-6">
          {FEATURED_ON_BADGES.map((badge) => (
            <li key={badge.href}>
              <a href={badge.href} rel={badge.rel} target={badge.target}>
                {/* External directory badges must load from their host. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={badge.imgSrc}
                  alt={badge.alt}
                  width={badge.width}
                  height={badge.height}
                />
              </a>
            </li>
          ))}
        </ul>
      </main>
    </MarketingPageShell>
  );
}
