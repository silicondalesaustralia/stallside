import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import { APP_NAME } from "@/lib/constants";
import {
  loadAllAuJurisdictionRecords,
  loadJurisdictionCouncils,
} from "@/lib/jurisdictions/load";
import {
  AU_HUB_PATH,
  councilsPath,
  isPageIndexable,
  jurisdictionPath,
} from "@/lib/jurisdictions/paths";
import { jurisdictionHubSchema } from "@/lib/jurisdictions/hub-schema";

const title = "Sell food from home in Australia";
const description =
  "State and territory rules for home-based food businesses in Australia: who to notify, how to start, and where you can sell.";

function publishedJurisdictions() {
  return loadAllAuJurisdictionRecords()
    .filter(isPageIndexable)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  const meta = await marketingMetadata(AU_HUB_PATH, { title, description });
  return { ...meta, robots: meta.robots ?? { index: true, follow: true } };
}

export default function SellFoodFromHomeIndexPage() {
  const published = publishedJurisdictions();
  const listItems = published.map((r) => ({
    name: r.name,
    slug: r.slug,
    urlPath: jurisdictionPath(r.slug),
  }));

  return (
    <MarketingPageShell>
      <JsonLd
        data={jurisdictionHubSchema({
          name: `${title} · ${APP_NAME}`,
          description,
          items: listItems,
        })}
      />
      <main className="mx-auto w-full max-w-2xl px-5 py-12 sm:px-6 sm:py-16">
        {published.length === 0 ? (
          <p className="mb-6 rounded-[var(--radius)] border border-amber-700/30 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Draft hub: jurisdiction pages ship after human verification. Not submitted for
            indexing yet.
          </p>
        ) : null}
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight text-[var(--field)] sm:text-4xl sm:leading-tight">
          {title}
        </h1>
        <p className="mt-6 text-lg text-[var(--field)] leading-relaxed">
          Australia has no cottage food law. Each state and territory runs its own food
          business notification, registration or licensing rules for people who sell food
          they make at home.
        </p>
        <ul className="mt-10 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {published.map((r) => {
            const hasCouncils = loadJurisdictionCouncils(r.code, "AU") != null;
            return (
              <li
                key={r.code}
                className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <Link
                    href={jurisdictionPath(r.slug)}
                    className="font-semibold text-[var(--field)] underline-offset-2 hover:underline"
                  >
                    {r.name}
                  </Link>
                  {hasCouncils ? (
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      <Link
                        href={councilsPath(r.slug)}
                        className="underline underline-offset-2 hover:text-[var(--field)]"
                      >
                        Council food forms & rules
                      </Link>
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 text-sm text-[var(--muted)]">
                  {r.gate.type.replaceAll("_", " ")}
                </span>
              </li>
            );
          })}
        </ul>
      </main>
    </MarketingPageShell>
  );
}
