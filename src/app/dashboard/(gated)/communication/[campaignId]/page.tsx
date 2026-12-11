import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/session";
import { getOwnerCampaign } from "@/lib/communication/load";
import { campaignBodyToEmailHtml } from "@/lib/grow/campaign-html";
import { parseEmailDocument } from "@/lib/communication/email-document";
import CampaignDetailActions from "./CampaignDetailActions";

function looksCompiled(body: string) {
  return /<!doctype html>/i.test(body) || /role="presentation"/i.test(body);
}

export default async function CommunicationDetailPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const { owner } = await requireOwner();
  const campaign = await getOwnerCampaign(owner.id, campaignId);
  if (!campaign) notFound();

  const hasDoc = Boolean(parseEmailDocument(campaign.document));
  const compiled = hasDoc || looksCompiled(campaign.body);

  return (
    <main className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-[var(--muted)]">
          <Link href="/dashboard/communication" className="underline">
            Communication
          </Link>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">
          {campaign.name}
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {campaign.status}
          {campaign.scheduledAt && campaign.status === "DRAFT"
            ? ` · scheduled ${campaign.scheduledAt.toLocaleString()}`
            : ""}{" "}
          · {campaign.sentCount} sent · {campaign.failedCount} failed ·{" "}
          {campaign.recipientCount} recipients · {campaign.clickCount} link click
          {campaign.clickCount === 1 ? "" : "s"} ·{" "}
          {campaign.audienceType.replaceAll("_", " ")}
        </p>
      </div>

      <CampaignDetailActions campaignId={campaign.id} status={campaign.status} />

      <section className="dash-card overflow-hidden p-4 text-sm">
        <p className="font-semibold">{campaign.subject}</p>
        {campaign.previewText ? (
          <p className="mt-1 text-xs text-[var(--muted)]">Preview: {campaign.previewText}</p>
        ) : null}
        {compiled ? (
          <iframe
            title="Email"
            sandbox=""
            srcDoc={campaign.body}
            className="mt-4 h-[480px] w-full max-w-[600px] rounded-lg border border-[var(--line)] bg-white"
          />
        ) : (
          <div
            className="prose-campaign mt-3 text-[var(--ink)] [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: campaignBodyToEmailHtml(campaign.body) }}
          />
        )}
      </section>
      {campaign.status === "SENDING" ? (
        <p className="text-sm text-[var(--muted)]">
          Sending in the background. Refresh in a minute.
        </p>
      ) : null}
      <section>
        <h2 className="font-semibold">Recipients</h2>
        {campaign.recipients.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">
            No recipients yet — open Continue editing and send when ready.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)] text-sm">
            {campaign.recipients.map((r) => (
              <li key={r.email} className="flex justify-between gap-2 py-2">
                <span>{r.email}</span>
                <span className="text-[var(--muted)]">
                  {r.status}
                  {r.errorMessage ? ` · ${r.errorMessage}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
