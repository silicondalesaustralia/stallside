import type { SmsAudienceCustomer } from "@/lib/sms/audience";
import { countSmsAudience } from "@/lib/sms/audience";
import type { SmsCreditSummary } from "@/lib/sms/ledger";
import type { SmsOverviewStats } from "@/lib/sms/stats";
import SmsSectionTabs, { type SmsSection } from "./SmsSectionTabs";
import SmsOverviewPanel from "./SmsOverviewPanel";
import SmsComposePanel from "./SmsComposePanel";
import SmsAudiencePanel from "./SmsAudiencePanel";
import SmsHistoryPanel, { type SmsHistoryRow } from "./SmsHistoryPanel";

export default function SmsDashboard({
  section,
  customers,
  messages,
  practiceCredits,
  liveCredits,
  stats,
  businessName,
}: {
  section: SmsSection;
  customers: SmsAudienceCustomer[];
  messages: SmsHistoryRow[];
  practiceCredits: SmsCreditSummary;
  liveCredits: SmsCreditSummary;
  stats: SmsOverviewStats;
  businessName: string;
}) {
  const eligibleCount = countSmsAudience(customers).eligibleMarketing;

  return (
    <div className="flex flex-col gap-5">
      <SmsSectionTabs active={section} />
      {section === "overview" ? (
        <SmsOverviewPanel
          practiceCredits={practiceCredits}
          liveCredits={liveCredits}
          stats={stats}
          recent={messages.slice(0, 8)}
          eligibleCount={eligibleCount}
        />
      ) : null}
      {section === "compose" ? (
        <SmsComposePanel
          customers={customers}
          businessName={businessName}
          practiceCreditsAvailable={practiceCredits.available}
        />
      ) : null}
      {section === "audience" ? <SmsAudiencePanel customers={customers} /> : null}
      {section === "history" ? <SmsHistoryPanel messages={messages} /> : null}
    </div>
  );
}
