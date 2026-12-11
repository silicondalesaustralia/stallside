import type { Metadata } from "next";
import AboutStory from "@/components/AboutStory";
import JsonLd from "@/components/JsonLd";
import MarketingDashboardSection from "@/components/MarketingDashboardSection";
import MarketingPageShell from "@/components/MarketingPageShell";
import { APP_NAME } from "@/lib/constants";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";
import { marketingPageGraphSchema } from "@/lib/schema";

const title = "About";
const description =
  "It started with a kid, some chooks, and a roadside table. Vendl began about 500 metres from our front door.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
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
      <main className="mx-auto w-full max-w-2xl px-6 py-16">
        <h1 className={`${HOME_HEADING_FONT} text-[36px] leading-[1.08] text-[var(--field)] sm:text-[44px]`}>
          It started with a kid, some chooks, and a roadside table
        </h1>
        <div className="mt-10">
          <AboutStory />
        </div>
      </main>
      <MarketingDashboardSection />
    </MarketingPageShell>
  );
}
