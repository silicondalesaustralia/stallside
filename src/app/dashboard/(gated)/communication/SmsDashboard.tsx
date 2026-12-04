import type { SmsAudienceCustomer, SmsAudienceFilter } from "@/lib/sms/audience";
import type { SmsOverviewStats } from "@/lib/sms/stats";
import type { SmsCampaignListItem } from "@/lib/sms/campaigns";
import type { SmsCampaignStatus } from "@/generated/prisma/client";
import SmsSectionTabs, { type SmsSection } from "./SmsSectionTabs";
import SmsOverviewPanel from "./SmsOverviewPanel";
import SmsComposePanel from "./SmsComposePanel";
import SmsAudiencePanel from "./SmsAudiencePanel";
import SmsHistoryPanel, { type SmsHistoryRow } from "./SmsHistoryPanel";
import SmsCampaignsPanel from "./SmsCampaignsPanel";
import SmsCampaignComposer from "./SmsCampaignComposer";
import SmsAutomationsPanel, {
  type AutomationActivityRow,
  type AutomationRow,
} from "./SmsAutomationsPanel";
import SmsCreditsPanel from "./SmsCreditsPanel";
import SmsConversationsPanel, {
  type ConversationListRow,
  type ConversationMessageRow,
} from "./SmsConversationsPanel";
import type { SmsCreditSummary } from "@/lib/sms/ledger";
import type { BillingCurrency } from "@/lib/saas-pricing";

type CreditHistoryClientRow = {
  id: string;
  source: string;
  reason: string;
  delta: number;
  segments: number | null;
  packId: string | null;
  amountCents: number | null;
  currency: string | null;
  note: string | null;
  actionId: string;
  createdAt: string;
};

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
  campaigns,
  campaignFilter,
  showCampaignComposer,
  campaignComposeOptions,
  campaignEdit,
  timezone,
  automations,
  automationActivity,
  liveCredits,
  practiceCreditsSummary,
  creditCurrency,
  isPro,
  purchaseEnabled,
  creditHistory,
  commercialCreditsAvailable,
  commercialCreditsLow,
  conversations,
}: {
  section: SmsSection;
  customers: SmsAudienceCustomer[];
  composeCustomers: SmsAudienceCustomer[];
  messages: SmsHistoryRow[];
  practiceCreditsRemaining: number;
  practiceCreditsUsed: number;
  stats: SmsOverviewStats;
  businessName: string;
  timezone: string;
  eligibleCount: number;
  liveCredits?: SmsCreditSummary | null;
  practiceCreditsSummary?: SmsCreditSummary | null;
  creditCurrency?: BillingCurrency;
  isPro?: boolean;
  purchaseEnabled?: boolean;
  creditHistory?: CreditHistoryClientRow[];
  commercialCreditsAvailable?: number;
  commercialCreditsLow?: boolean;
  conversations?: {
    rows: ConversationListRow[];
    total: number;
    page: number;
    pageCount: number;
    query: string;
    archivedOnly: boolean;
    unreadOnly: boolean;
    selectedThreadId: string | null;
    selected: ConversationListRow | null;
    messages: ConversationMessageRow[];
    hasOlder: boolean;
    oldestCursor: string | null;
    practiceSimulatorAllowed: boolean;
  };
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
  campaigns: SmsCampaignListItem[];
  campaignFilter: SmsCampaignStatus | "all";
  showCampaignComposer: boolean;
  campaignComposeOptions: {
    lists: { id: string; name: string }[];
    products: { id: string; name: string }[];
    templates: { id: string; name: string; body: string }[];
  };
  campaignEdit?: {
    id: string;
    name: string;
    body: string;
    audienceType: string;
    audienceRefId: string | null;
    audienceCustomerIds: string[];
    scheduledAt: string | null;
    estimatedCredits: number;
    recipientCount: number;
  } | null;
  automations: AutomationRow[];
  automationActivity: AutomationActivityRow[];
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
      {section === "conversations" && conversations ? (
        <SmsConversationsPanel
          rows={conversations.rows}
          total={conversations.total}
          page={conversations.page}
          pageCount={conversations.pageCount}
          query={conversations.query}
          archivedOnly={conversations.archivedOnly}
          unreadOnly={conversations.unreadOnly}
          selectedThreadId={conversations.selectedThreadId}
          selected={conversations.selected}
          messages={conversations.messages}
          hasOlder={conversations.hasOlder}
          oldestCursor={conversations.oldestCursor}
          practiceCreditsRemaining={practiceCreditsRemaining}
          businessName={businessName}
          practiceSimulatorAllowed={conversations.practiceSimulatorAllowed}
          composeCustomers={composeCustomers.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            email: c.email ?? null,
          }))}
        />
      ) : null}
      {section === "campaigns" ? (
        showCampaignComposer ? (
          <SmsCampaignComposer
            businessName={businessName}
            practiceCreditsRemaining={practiceCreditsRemaining}
            commercialCreditsAvailable={commercialCreditsAvailable ?? 0}
            commercialCreditsLow={commercialCreditsLow ?? false}
            lists={campaignComposeOptions.lists}
            products={campaignComposeOptions.products}
            templates={campaignComposeOptions.templates}
            customers={composeCustomers}
            timezone={timezone}
            initial={campaignEdit ?? undefined}
          />
        ) : (
          <SmsCampaignsPanel campaigns={campaigns} filter={campaignFilter} />
        )
      ) : null}
      {section === "automations" ? (
        <SmsAutomationsPanel automations={automations} activity={automationActivity} />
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
      {section === "credits" && liveCredits && practiceCreditsSummary ? (
        <SmsCreditsPanel
          liveSummary={liveCredits}
          practiceSummary={practiceCreditsSummary}
          isPro={isPro ?? false}
          currency={creditCurrency ?? "AUD"}
          purchaseEnabled={purchaseEnabled ?? false}
          history={(creditHistory ?? []).map((row) => ({
            ...row,
            createdAt: new Date(row.createdAt),
          }))}
        />
      ) : null}
    </div>
  );
}
