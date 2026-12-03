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
import SmsComingSoon from "./SmsComingSoon";
import CampaignStatusTabs, { messageFilterFrom } from "./CampaignStatusTabs";
import EmailCreditsPanel from "./EmailCreditsPanel";
import EmailKindTabs, { emailKindFrom } from "./EmailKindTabs";
import AbandonedCartPanel from "./AbandonedCartPanel";
import FlowComingSoon from "./FlowComingSoon";

export default async function CommunicationPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; messages?: string; kind?: string }>;
}) {
  const { owner } = await requireOwner();
  const sp = await searchParams;
  const tab = communicationTabFrom(sp.tab);
  const messages = messageFilterFrom(sp.messages);
  const kind = emailKindFrom(sp.kind);
  const [campaigns, standingLists, abandonedSequences, isPro] = await Promise.all([
    listOwnerCampaigns(owner.id),
    listOwnerStandingLists(owner.id),
    listOwnerAbandonedCartSequences(owner.id),
    ownerIdHasProAccess(owner.id),
  ]);
  const [summary, sentToday] = await Promise.all([
    loadEmailCreditSummary(owner.id, isPro),
    countSentToday(owner.id),
  ]);

  const filtered = campaigns.filter((c) => {
    if (messages === "drafts") return c.status === "DRAFT";
    if (messages === "sending") return c.status === "SENDING";
    if (messages === "sent") return c.status === "SENT";
    if (messages === "failed") return c.status === "FAILED";
    return true;
  });

  const headerAction =
    tab !== "email"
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

      <CommunicationTabs active={tab} />

      {tab === "sms" ? <SmsComingSoon /> : null}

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
