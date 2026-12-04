import type { SmsAudienceCustomer, SmsAudienceFilter } from "@/lib/sms/audience";
import type { SmsOverviewStats } from "@/lib/sms/stats";
import SmsSectionTabs, { type SmsSection } from "./SmsSectionTabs";
import SmsOverviewPanel from "./SmsOverviewPanel";
import SmsComposePanel from "./SmsComposePanel";
import SmsAudiencePanel from "./SmsAudiencePanel";
import SmsHistoryPanel, { type SmsHistoryRow } from "./SmsHistoryPanel";

export default function SmsDashboard({
  section,
  customers,
  composeCustomers,
  messages,
  practiceCreditsRemaining,
  practiceCreditsUsed,
  stats,
  businessName,
  eligibleCount,
  audience,
  history,
}: {
  section: SmsSection;
  customers: SmsAudienceCustomer[];
  composeCustomers: SmsAudienceCustomer[];
  messages: SmsHistoryRow[];
  practiceCreditsRemaining: number;
  practiceCreditsUsed: number;
  stats: SmsOverviewStats;
  businessName: string;
  eligibleCount: number;
  audience: {
    total: number;
    page: number;
    pageCount: number;
    filter: SmsAudienceFilter;
    query: string;
    counts: {
      all: number;
      eligibleMarketing: number;
      missingPhone: number;
      optedOut: number;
      noConsent: number;
      suppressed: number;
    };
  };
  history: {
    total: number;
    page: number;
    pageCount: number;
    query: string;
    purpose: "all" | "MARKETING" | "TRANSACTIONAL";
    mode: "all" | "practice" | "test" | "live";
  };
}) {
  return (
    <div className="flex flex-col gap-5">
      <SmsSectionTabs active={section} />
      {section === "overview" ? (
        <SmsOverviewPanel
          practiceCreditsRemaining={practiceCreditsRemaining}
          practiceCreditsUsed={practiceCreditsUsed}
          stats={stats}
          recent={messages}
          eligibleCount={eligibleCount}
        />
      ) : null}
      {section === "compose" ? (
        <SmsComposePanel
          customers={composeCustomers}
          businessName={businessName}
          practiceCreditsRemaining={practiceCreditsRemaining}
        />
      ) : null}
      {section === "audience" ? (
        <SmsAudiencePanel
          customers={customers}
          total={audience.total}
          page={audience.page}
          pageCount={audience.pageCount}
          filter={audience.filter}
          query={audience.query}
          counts={audience.counts}
        />
      ) : null}
      {section === "history" ? (
        <SmsHistoryPanel
          messages={messages}
          total={history.total}
          page={history.page}
          pageCount={history.pageCount}
          query={history.query}
          purpose={history.purpose}
          mode={history.mode}
        />
      ) : null}
    </div>
  );
}
