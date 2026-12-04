import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/session";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";
import {
  getOwnerSmsCampaign,
  listSmsCampaignRecipients,
} from "@/lib/sms/campaigns";
import SmsCampaignDetailActions from "../../SmsCampaignDetailActions";
import SmsStatusChip from "../../SmsStatusLabel";

export default async function SmsCampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ campaignId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { owner, user } = await requireOwner();
  const standSlugs = await listOwnerStandSlugs(owner.id);
  if (
    !isSmsFeatureVisibleForOwner({
      ownerId: owner.id,
      contactEmail: owner.contactEmail,
      userEmail: user.email,
      standSlugs,
    })
  ) {
    notFound();
  }

  const { campaignId } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const campaign = await getOwnerSmsCampaign(owner.id, campaignId);
  if (!campaign) notFound();

  const recipients = await listSmsCampaignRecipients(owner.id, campaignId, { page, pageSize: 25 });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link
          href="/dashboard/communication?tab=sms&sms=campaigns"
          className="text-[var(--muted)] hover:text-[var(--ink)]"
        >
          ← SMS campaigns
        </Link>
      </div>

      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{campaign.name}</h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {campaign.status}
              {campaign.practiceMode ? " · Practice" : ""}
              {campaign.scheduledAt
                ? ` · Scheduled ${campaign.scheduledAt.toLocaleString("en-AU", {
                    timeZone: "Australia/Adelaide",
                  })}`
                : ""}
            </p>
          </div>
          <SmsCampaignDetailActions campaignId={campaign.id} status={campaign.status} />
        </div>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div>
            <dt className="text-[var(--muted)]">Recipients</dt>
            <dd className="font-medium">{campaign.recipientCount}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Est. practice credits</dt>
            <dd className="font-medium">{campaign.estimatedCredits}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Actual practice credits</dt>
            <dd className="font-medium">{campaign.actualCredits}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Sent / skipped / failed</dt>
            <dd className="font-medium">
              {campaign.sentCount} / {campaign.skippedCount} / {campaign.failedCount}
            </dd>
          </div>
        </dl>

        <div>
          <h2 className="text-sm font-semibold">Message template</h2>
          <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--wash)] px-3 py-3 text-sm">
            {campaign.bodyTemplateSnapshot ?? campaign.body}
          </pre>
        </div>
      </section>

      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <h2 className="text-lg font-semibold">Recipients</h2>
        {!recipients || recipients.rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            No recipients snapshotted yet. Run or schedule the practice campaign to materialise
            the audience.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-[var(--line)]">
              {recipients.rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium">{r.customer.name || "Customer"}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {r.toE164}
                      {r.firstName ? ` · ${r.firstName}` : ""}
                      {r.actualSegments != null
                        ? ` · ${r.actualSegments} credits`
                        : ` · est. ${r.estimatedSegments}`}
                      {r.skipReason ? ` · ${r.skipReason}` : ""}
                      {r.errorMessage ? ` · ${r.errorMessage}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-md bg-[var(--wash)] px-2 py-0.5 text-xs font-medium">
                      {r.status}
                    </span>
                    {r.messageId ? (
                      <SmsStatusChip provider="DRY_RUN" status="DRY_RUN" attribution="owner_outbound" />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {recipients.pageCount > 1 ? (
              <div className="flex gap-2 text-sm">
                {recipients.page > 1 ? (
                  <Link
                    href={`/dashboard/communication/sms-campaigns/${campaignId}?page=${recipients.page - 1}`}
                    className="underline"
                  >
                    Previous
                  </Link>
                ) : null}
                <span className="text-[var(--muted)]">
                  Page {recipients.page} of {recipients.pageCount}
                </span>
                {recipients.page < recipients.pageCount ? (
                  <Link
                    href={`/dashboard/communication/sms-campaigns/${campaignId}?page=${recipients.page + 1}`}
                    className="underline"
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
