import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import EditorialPolicyContent from "@/components/blog/EditorialPolicyContent";
import { APP_NAME } from "@/lib/constants";
import { editorialPolicyPath } from "@/lib/blog/paths";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "Editorial policy";
const description =
  "How Vendl chooses, researches, fact-checks, reviews and updates its guides and news for home producers and small sellers.";

export async function generateMetadata(): Promise<Metadata> {
  const { marketingMetadata } = await import("@/lib/marketing-cms/load");
  return marketingMetadata(editorialPolicyPath(), { title, description });
}

export default function EditorialPolicyPage() {
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: editorialPolicyPath(),
          name: `${title} · ${APP_NAME}`,
          description,
        })}
      />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
          Editorial policy
        </h1>
        <div className="mt-8">
          <EditorialPolicyContent />
        </div>
      </main>
    </MarketingPageShell>
  );
}
