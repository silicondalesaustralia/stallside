import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import {
  CHANGELOG_ENTRIES,
  formatChangelogDate,
} from "@/lib/changelog";
import { APP_NAME } from "@/lib/constants";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "Changelog";
const description = `What is new in ${APP_NAME} — customer-facing releases, not every commit.`;

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata("/changelog", { title, description });
}

export default function ChangelogPage() {
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/changelog",
          name: `${title} · ${APP_NAME}`,
          description,
          type: "WebPage",
        })}
      />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1
          className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}
        >
          Changelog
        </h1>
        <p className="mt-3 text-base text-[var(--muted)] sm:text-lg">
          Notable updates sellers can see and use. We skip refactors, env
          tweaks and internal work.
        </p>

        <ol className="mt-12 space-y-12">
          {CHANGELOG_ENTRIES.map((entry) => (
            <li key={`${entry.date}:${entry.title}`}>
              <p className="text-sm text-[var(--muted)]">
                <time dateTime={entry.date}>
                  {formatChangelogDate(entry.date)}
                </time>
              </p>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold text-[var(--field)] sm:text-2xl">
                {entry.title}
              </h2>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-[var(--field)]/90">
                {entry.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </main>
    </MarketingPageShell>
  );
}
