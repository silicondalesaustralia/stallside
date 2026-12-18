import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import { HOME_SKOOL_URL } from "@/lib/home-page-copy";
import { requireOwner } from "@/lib/session";

export const metadata: Metadata = { title: "Guides" };

export default async function KnowledgeIndexPage() {
  await requireOwner();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 py-4">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-[var(--field)]">
          Guides
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--muted)]">
          All knowledge base articles and how-to videos now live in the Vendl community
          on Skool. Sign up once with the same email you use for Vendl, then open any
          guide from there whenever you need it.
        </p>
      </div>

      <div className="dash-card flex flex-col gap-4 p-5">
        <p className="text-sm leading-relaxed text-[var(--field)]">
          Step-by-step guides, walkthrough videos, and updates are posted in Skool so
          they stay current in one place. This app no longer opens the old in-app
          articles.
        </p>
        <a
          href={HOME_SKOOL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${dashCtaClass} inline-flex items-center justify-center gap-2`}
        >
          Open guides on Skool
          <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <p className="text-xs text-[var(--muted)]">
          Already a member? Use Go To Skool in the sidebar — you only need to join once.
        </p>
      </div>
    </main>
  );
}
