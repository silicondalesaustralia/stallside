import { Suspense } from "react";
import Link from "next/link";
import { requireOwner } from "@/lib/session";
import {
  listOwnerCampaigns,
  listOwnerStandingLists,
} from "@/lib/communication/load";
import { listOwnerAbandonedCartSequences } from "@/lib/communication/abandoned-cart-sequence";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { loadEmailCreditSummary } from "@/lib/emailCredits/ledger";
import { countSentToday } from "@/lib/emailCredits/usage";
import { creditCurrency, dailyEmailCap } from "@/lib/emailCredits/packs";
import PageHeader from "@/components/dashboard/ui/PageHeader";
import DashPrimaryCta from "@/components/DashPrimaryCta";
import CampaignsTable from "./CampaignsTable";
import StandingListsTable from "./StandingListsTable";
import CommunicationTabs, { communicationTabFrom } from "./CommunicationTabs";
import SmsDashboard from "./SmsDashboard";
import SmsComingSoon from "./SmsComingSoon";
import CampaignStatusTabs, { messageFilterFrom } from "./CampaignStatusTabs";
import EmailCreditsPanel from "./EmailCreditsPanel";
import EmailKindTabs, { emailKindFrom } from "./EmailKindTabs";
import AbandonedCartPanel from "./AbandonedCartPanel";
import FlowComingSoon from "./FlowComingSoon";
import { countOwnerSmsMessages, listOwnerSmsMessages } from "@/lib/sms/send";
import { listSmsCreditHistory, loadSmsCreditSummary } from "@/lib/sms/ledger";
import {
  isSmsCreditPurchaseEnabled,
  isSmsFeatureVisibleForOwner,
} from "@/lib/sms/flags";
import {
  countOwnerEligibleMarketingSms,
  listOwnerSmsCustomers,
  listOwnerStandSlugs,
  searchOwnerSmsCustomers,
} from "@/lib/sms/consent-db";
import { loadOwnerSmsOverviewStats } from "@/lib/sms/stats";
import { smsSectionFrom } from "./SmsSectionTabs";
import type { SmsAudienceFilter } from "@/lib/sms/audience";
import type { SmsCampaignStatus } from "@/generated/prisma/client";
import { sortSmsAudienceForCompose } from "@/lib/sms/audience";
import {
  getOwnerBusinessTimezone,
  getOwnerSmsCampaign,
  listOwnerSmsCampaigns,
  loadSmsCampaignComposeOptions,
} from "@/lib/sms/campaigns";
import {
  listOwnerAutomationSettings,
  listRecentAutomationActivity,
} from "@/lib/sms/automations";
import { formatWallClockInZone } from "@/lib/sms/timezone";
import {
  getOwnerSmsConversation,
  listOwnerSmsConversations,
} from "@/lib/sms/conversations";

function audienceFilterFrom(raw: string | undefined): SmsAudienceFilter {
  const allowed: SmsAudienceFilter[] = [
    "all",
    "eligible_marketing",
    "missing_phone",
    "opted_out",
    "no_consent",
    "suppressed",
  ];
  return allowed.includes(raw as SmsAudienceFilter) ? (raw as SmsAudienceFilter) : "all";
}

function historyPurposeFrom(raw: string | undefined): "all" | "MARKETING" | "TRANSACTIONAL" {
  if (raw === "MARKETING" || raw === "TRANSACTIONAL") return raw;
  return "all";
}

function historyModeFrom(raw: string | undefined): "all" | "practice" | "test" | "live" {
  if (raw === "practice" || raw === "test" || raw === "live") return raw;
  return "all";
}

export default async function CommunicationPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    messages?: string;
    kind?: string;
    sms?: string;
    aq?: string;
    afilter?: string;
    apage?: string;
    hq?: string;
    hpurpose?: string;
    hmode?: string;
    hpage?: string;
    cstatus?: string;
    compose?: string;
    edit?: string;
    cq?: string;
    carch?: string;
    cunread?: string;
    cthread?: string;
    cpage?: string;
    colder?: string;
  }>;
}) {
  const { owner, user } = await requireOwner();
  const sp = await searchParams;
  const standSlugs = await listOwnerStandSlugs(owner.id);
  const smsVisible = isSmsFeatureVisibleForOwner({
    ownerId: owner.id,
    contactEmail: owner.contactEmail,
    userEmail: user.email,
    standSlugs,
  });
  const tab = communicationTabFrom(sp.tab, smsVisible);
  const smsSection = smsSectionFrom(sp.sms);
  const showCampaignComposer = smsSection === "campaigns" && (sp.compose === "1" || Boolean(sp.edit));
  const campaignStatusFilter = ((): SmsCampaignStatus | "all" => {
    const raw = sp.cstatus;
    if (
      raw === "DRAFT" ||
      raw === "SCHEDULED" ||
      raw === "PREPARING" ||
      raw === "PROCESSING" ||
      raw === "COMPLETED" ||
      raw === "CANCELLED"
    ) {
      return raw;
    }
    return "all";
  })();
  const messages = messageFilterFrom(sp.messages);
  const kind = emailKindFrom(sp.kind);
  const [campaigns, standingLists, abandonedSequences, isPro, businessTimezone] =
    await Promise.all([
      listOwnerCampaigns(owner.id),
      listOwnerStandingLists(owner.id),
      listOwnerAbandonedCartSequences(owner.id),
      ownerIdHasProAccess(owner.id),
      getOwnerBusinessTimezone(owner.id),
    ]);
  const smsTabActive = tab === "sms" && smsVisible;

  const aFilter = audienceFilterFrom(sp.afilter);
  const aQuery = sp.aq?.trim() ?? "";
  const aPage = Math.max(1, Number.parseInt(sp.apage ?? "1", 10) || 1);
  const hQuery = sp.hq?.trim() ?? "";
  const hPurpose = historyPurposeFrom(sp.hpurpose);
  const hMode = historyModeFrom(sp.hmode);
  const hPage = Math.max(1, Number.parseInt(sp.hpage ?? "1", 10) || 1);
  const historyPageSize = 20;

  const [
    summary,
    sentToday,
    practiceCredits,
    liveSmsCredits,
    smsCreditHistory,
    smsStats,
    eligibleCount,
    composeCustomers,
    audiencePage,
    audienceCounts,
    historyRows,
    historyTotal,
    recentRows,
    smsCampaigns,
    campaignComposeOptions,
    campaignEditRow,
    automationSettings,
    automationActivityRows,
    conversationList,
    conversationDetail,
  ] = await Promise.all([
    loadEmailCreditSummary(owner.id, isPro),
    countSentToday(owner.id),
    smsTabActive ? loadSmsCreditSummary(owner.id, isPro, "dry_run") : Promise.resolve(null),
    smsTabActive ? loadSmsCreditSummary(owner.id, isPro, "live") : Promise.resolve(null),
    smsTabActive && smsSection === "credits"
      ? listSmsCreditHistory(owner.id, { limit: 40 })
      : Promise.resolve([]),
    smsTabActive ? loadOwnerSmsOverviewStats(owner.id) : Promise.resolve(null),
    smsTabActive ? countOwnerEligibleMarketingSms(owner.id) : Promise.resolve(0),
    smsTabActive &&
      (smsSection === "compose" ||
        smsSection === "overview" ||
        smsSection === "conversations" ||
        (smsSection === "campaigns" && showCampaignComposer))
      ? listOwnerSmsCustomers(owner.id, 80).then((rows) =>
          sortSmsAudienceForCompose(rows, "MARKETING"),
        )
      : Promise.resolve([]),
    smsTabActive && smsSection === "audience"
      ? searchOwnerSmsCustomers(owner.id, {
          q: aQuery,
          filter: aFilter,
          page: aPage,
          pageSize: 25,
        })
      : Promise.resolve({
          customers: [],
          total: 0,
          page: 1,
          pageSize: 25,
          pageCount: 1,
        }),
    smsTabActive && smsSection === "audience"
      ? Promise.all([
          searchOwnerSmsCustomers(owner.id, { filter: "all", page: 1, pageSize: 1 }),
          searchOwnerSmsCustomers(owner.id, {
            filter: "eligible_marketing",
            page: 1,
            pageSize: 1,
          }),
          searchOwnerSmsCustomers(owner.id, { filter: "missing_phone", page: 1, pageSize: 1 }),
          searchOwnerSmsCustomers(owner.id, { filter: "opted_out", page: 1, pageSize: 1 }),
          searchOwnerSmsCustomers(owner.id, { filter: "no_consent", page: 1, pageSize: 1 }),
          searchOwnerSmsCustomers(owner.id, { filter: "suppressed", page: 1, pageSize: 1 }),
        ]).then(([all, elig, missing, opted, noCons, supp]) => ({
          all: all.total,
          eligibleMarketing: elig.total,
          missingPhone: missing.total,
          optedOut: opted.total,
          noConsent: noCons.total,
          suppressed: supp.total,
        }))
      : Promise.resolve({
          all: 0,
          eligibleMarketing: 0,
          missingPhone: 0,
          optedOut: 0,
          noConsent: 0,
          suppressed: 0,
        }),
    smsTabActive && smsSection === "history"
      ? listOwnerSmsMessages(owner.id, {
          take: historyPageSize,
          skip: (hPage - 1) * historyPageSize,
          q: hQuery || undefined,
          purpose: hPurpose === "all" ? undefined : hPurpose,
          mode: hMode === "all" ? undefined : hMode,
        })
      : Promise.resolve([]),
    smsTabActive && smsSection === "history"
      ? countOwnerSmsMessages(owner.id, {
          q: hQuery || undefined,
          purpose: hPurpose === "all" ? undefined : hPurpose,
          mode: hMode === "all" ? undefined : hMode,
        })
      : Promise.resolve(0),
    smsTabActive && smsSection === "overview"
      ? listOwnerSmsMessages(owner.id, { take: 8 })
      : Promise.resolve([]),
    smsTabActive && smsSection === "campaigns" && !showCampaignComposer
      ? listOwnerSmsCampaigns(owner.id, { status: campaignStatusFilter })
      : Promise.resolve([]),
    smsTabActive && smsSection === "campaigns" && showCampaignComposer
      ? loadSmsCampaignComposeOptions(owner.id)
      : Promise.resolve({ lists: [], products: [], templates: [] }),
    smsTabActive && smsSection === "campaigns" && sp.edit
      ? getOwnerSmsCampaign(owner.id, sp.edit)
      : Promise.resolve(null),
    smsTabActive && smsSection === "automations"
      ? listOwnerAutomationSettings(owner.id, owner.businessName)
      : Promise.resolve([]),
    smsTabActive && smsSection === "automations"
      ? listRecentAutomationActivity(owner.id, 25)
      : Promise.resolve([]),
    smsTabActive && smsSection === "conversations"
      ? listOwnerSmsConversations(owner.id, {
          q: sp.cq?.trim() || undefined,
          archivedOnly: sp.carch === "1",
          unreadOnly: sp.cunread === "1",
          take: 25,
          skip:
            (Math.max(1, Number.parseInt(sp.cpage ?? "1", 10) || 1) - 1) * 25,
        })
      : Promise.resolve({ rows: [], total: 0, page: 1, pageCount: 1 }),
    smsTabActive && smsSection === "conversations" && sp.cthread
      ? getOwnerSmsConversation(owner.id, sp.cthread, {
          before: sp.colder ? new Date(sp.colder) : null,
        })
      : Promise.resolve(null),
  ]);

  const campaignEdit =
    campaignEditRow &&
    (campaignEditRow.status === "DRAFT" || campaignEditRow.status === "CANCELLED")
      ? {
          id: campaignEditRow.id,
          name: campaignEditRow.name,
          body: campaignEditRow.body,
          audienceType: campaignEditRow.audienceType,
          audienceRefId: campaignEditRow.audienceRefId,
          audienceCustomerIds: Array.isArray(campaignEditRow.audienceCustomerIds)
            ? (campaignEditRow.audienceCustomerIds as string[])
            : [],
          scheduledAt: campaignEditRow.scheduledAt
            ? formatWallClockInZone(
                campaignEditRow.scheduledAt,
                campaignEditRow.scheduledTimezone || businessTimezone,
              )
            : null,
          estimatedCredits: campaignEditRow.estimatedCredits,
          recipientCount: campaignEditRow.recipientCount,
        }
      : null;

  const historyPageCount = Math.max(1, Math.ceil(historyTotal / historyPageSize) || 1);
  const mapMsg = (
    m: Awaited<ReturnType<typeof listOwnerSmsMessages>>[number],
  ) => ({
    id: m.id,
    toE164: m.toE164,
    body: m.body,
    purpose: m.purpose,
    provider: m.provider,
    status: m.status,
    segmentCount: m.segmentCount,
    createdAt: m.createdAt.toISOString(),
    customerName: m.customer?.name ?? null,
    customerEmail: m.customer?.email ?? null,
    attribution: m.attribution,
    idempotencyKey: m.idempotencyKey,
  });

  const filtered = campaigns.filter((c) => {
    if (messages === "drafts") return c.status === "DRAFT";
    if (messages === "sending") return c.status === "SENDING";
    if (messages === "sent") return c.status === "SENT";
    if (messages === "failed") return c.status === "FAILED";
    return true;
  });

  const headerAction =
    tab === "sms" && smsVisible && smsSection === "campaigns"
      ? {
          href: "/dashboard/communication?tab=sms&sms=campaigns&compose=1",
          label: "Create campaign",
        }
      : tab === "sms" && smsVisible
        ? { href: "/dashboard/communication?tab=sms&sms=compose", label: "Create SMS" }
      : tab !== "email"
        ? undefined
        : kind === "broadcast"
          ? { href: "/dashboard/communication/new", label: "+ New message" }
          : kind === "abandoned-cart"
            ? { href: "/dashboard/communication/abandoned-cart", label: "+ New sequence" }
            : undefined;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Communication"
        subtitle="Message opted-in contacts, saved lists, product buyers, or one customer."
        actions={
          headerAction ? (
            <DashPrimaryCta href={headerAction.href}>{headerAction.label}</DashPrimaryCta>
          ) : undefined
        }
      />

      <CommunicationTabs active={tab} smsVisible={smsVisible} />

      {tab === "sms" && smsVisible && practiceCredits && smsStats ? (
        <SmsDashboard
          section={smsSection}
          businessName={owner.businessName}
          timezone={businessTimezone}
          customers={audiencePage.customers}
          composeCustomers={composeCustomers}
          practiceCreditsRemaining={practiceCredits.available}
          practiceCreditsUsed={smsStats.practiceCreditsUsed}
          stats={smsStats}
          eligibleCount={eligibleCount}
          messages={(smsSection === "history" ? historyRows : recentRows).map(mapMsg)}
          audience={{
            total: audiencePage.total,
            page: audiencePage.page,
            pageCount: audiencePage.pageCount,
            filter: aFilter,
            query: aQuery,
            counts: audienceCounts,
          }}
          history={{
            total: historyTotal,
            page: Math.min(hPage, historyPageCount),
            pageCount: historyPageCount,
            query: hQuery,
            purpose: hPurpose,
            mode: hMode,
          }}
          campaigns={smsCampaigns}
          campaignFilter={campaignStatusFilter}
          showCampaignComposer={showCampaignComposer}
          campaignComposeOptions={campaignComposeOptions}
          campaignEdit={campaignEdit}
          automations={automationSettings.map((a) => ({
            key: a.key,
            title: a.title,
            triggerDescription: a.triggerDescription,
            personalisationFields: a.personalisationFields,
            personalisationLabels: a.personalisationLabels,
            templateBody: a.templateBody,
            templatePreview: a.templatePreview,
            samplePreview: a.samplePreview,
            estimatedCredits: a.estimatedCredits,
            enabled: a.enabled,
          }))}
          automationActivity={automationActivityRows.map((a) => ({
            id: a.id,
            automationKey: a.automationKey,
            eventName: a.eventName,
            status: a.status,
            statusLabel: a.statusLabel,
            orderId: a.orderId,
            orderRef: a.orderRef,
            skipReason: a.skipReason,
            errorMessage: a.errorMessage,
            scheduledFor: a.scheduledFor?.toISOString() ?? null,
            createdAt: a.createdAt.toISOString(),
            messageId: a.messageId,
            isPracticeTest: a.isPracticeTest,
          }))}
          liveCredits={liveSmsCredits}
          practiceCreditsSummary={practiceCredits}
          creditCurrency={creditCurrency(owner.billingCurrency)}
          isPro={isPro}
          purchaseEnabled={isSmsCreditPurchaseEnabled()}
          creditHistory={smsCreditHistory.map((row) => ({
            ...row,
            createdAt: row.createdAt.toISOString(),
          }))}
          commercialCreditsAvailable={liveSmsCredits?.available ?? 0}
          commercialCreditsLow={liveSmsCredits?.lowCredit ?? false}
          conversations={{
            rows: conversationList.rows.map((r) => ({
              ...r,
              lastMessageAt: r.lastMessageAt.toISOString(),
              lastInboundAt: r.lastInboundAt?.toISOString() ?? null,
              archivedAt: r.archivedAt?.toISOString() ?? null,
            })),
            total: conversationList.total,
            page: conversationList.page,
            pageCount: conversationList.pageCount,
            query: sp.cq?.trim() ?? "",
            archivedOnly: sp.carch === "1",
            unreadOnly: sp.cunread === "1",
            selectedThreadId: sp.cthread ?? null,
            selected: conversationDetail
              ? {
                  ...conversationDetail.thread,
                  lastMessageAt: conversationDetail.thread.lastMessageAt.toISOString(),
                  lastInboundAt:
                    conversationDetail.thread.lastInboundAt?.toISOString() ?? null,
                  archivedAt: conversationDetail.thread.archivedAt?.toISOString() ?? null,
                }
              : null,
            messages: (conversationDetail?.messages ?? []).map((m) => ({
              ...m,
              createdAt: m.createdAt.toISOString(),
            })),
            hasOlder: conversationDetail?.hasOlder ?? false,
            oldestCursor: conversationDetail?.oldestCursor ?? null,
            practiceSimulatorAllowed: smsVisible,
          }}
        />
      ) : null}

      {tab === "sms" && !smsVisible ? <SmsComingSoon /> : null}

      {tab === "email" ? (
        <>
          <EmailKindTabs active={kind} />
          <Suspense fallback={null}>
            <EmailCreditsPanel
              summary={summary}
              sentToday={sentToday}
              dailyCap={dailyEmailCap(isPro)}
              isPro={isPro}
              currency={creditCurrency(owner.billingCurrency)}
            />
          </Suspense>
        </>
      ) : null}

      {tab === "email" && kind === "broadcast" && standingLists.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">Standing lists</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Auto-updating groups — broadcast when you restock or have news.
            </p>
          </div>
          <StandingListsTable lists={standingLists} />
        </section>
      ) : null}

      {tab === "email" && kind === "broadcast" ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Email messages</h2>
            <CampaignStatusTabs active={messages} tab={tab} />
          </div>
          {filtered.length === 0 ? (
            <div className="dash-card px-4 py-10 text-center text-sm text-[var(--muted)]">
              {campaigns.length === 0 ? (
                <>
                  No messages yet.{" "}
                  <Link href="/dashboard/communication/new" className="underline">
                    Compose one
                  </Link>
                  .
                </>
              ) : (
                "No messages in this filter."
              )}
            </div>
          ) : (
            <CampaignsTable
              campaigns={filtered}
              footer={`${filtered.length} message${filtered.length === 1 ? "" : "s"}`}
            />
          )}
        </section>
      ) : null}

      {tab === "email" && kind === "abandoned-cart" ? (
        <AbandonedCartPanel sequences={abandonedSequences} />
      ) : null}

      {tab === "email" && kind === "flow" ? <FlowComingSoon /> : null}
    </main>
  );
}
