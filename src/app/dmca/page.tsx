import type { Metadata } from "next";
import DmcaContent from "@/components/DmcaContent";
import JsonLd from "@/components/JsonLd";
import MarketingPageShell from "@/components/MarketingPageShell";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { APP_NAME } from "@/lib/constants";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "DMCA / Copyright";
const description = `Copyright and DMCA notice process for ${APP_NAME}, including our designated agent.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/dmca" },
};

export default function DmcaPage() {
  return (
    <MarketingPageShell>
      <JsonLd
        data={marketingPageGraphSchema({
          path: "/dmca",
          name: `${title} · ${APP_NAME}`,
          description,
        })}
      />
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
          DMCA / Copyright
        </h1>
        <div className="mt-8">
          <DmcaContent />
        </div>
      </main>
    </MarketingPageShell>
  );
}
