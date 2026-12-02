import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/session";
import { getOwnerCampaign } from "@/lib/communication/load";
import { campaignBodyToEmailHtml } from "@/lib/grow/campaign-html";
import CampaignDetailActions from "./CampaignDetailActions";

export default async function CommunicationDetailPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const { owner } = await requireOwner();
  const campaign = await getOwnerCampaign(owner.id, campaignId);
  if (!campaign) notFound();

  const bodyHtml = campaignBodyToEmailHtml(campaign.body);

  return (
    <main className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-[var(--muted)]">
          <Link href="/dashboard/communication" className="underline">
            Communication
          </Link>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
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
        {campaign.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={campaign.imageUrl}
            alt=""
            className="mt-3 max-h-56 w-full rounded-lg object-cover"
          />
        ) : null}
        {campaign.heading ? (
          <p className="mt-3 text-lg font-medium">{campaign.heading}</p>
        ) : null}
        <div
          className="prose-campaign mt-3 text-[var(--ink)] [&_a]:text-[var(--leaf-dark)] [&_a]:underline [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
          dangerouslySetInnerHTML={{ __html: bodyHtml }}
        />
        {campaign.ctaLabel && campaign.ctaUrl ? (
          <p className="mt-4">
            <a
              href={campaign.ctaUrl}
              className="inline-flex rounded-full bg-[var(--leaf)] px-4 py-2 text-sm font-semibold text-white"
              target="_blank"
              rel="noreferrer"
            >
              {campaign.ctaLabel}
            </a>
          </p>
        ) : null}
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
