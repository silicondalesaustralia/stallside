import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/session";
import { getOwnerCampaign, loadComposeOptions } from "@/lib/communication/load";
import { listOwnerListMembers } from "@/lib/communication/audience";
import CommunicationComposer from "../../new/CommunicationComposer";

export default async function EditCommunicationPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const { owner } = await requireOwner();
  const campaign = await getOwnerCampaign(owner.id, campaignId);
  if (!campaign) notFound();
  if (campaign.status !== "DRAFT" && campaign.status !== "FAILED") {
    notFound();
  }

  const {
    customers,
    products,
    lists,
    preOrderPages,
    promotions,
    categories,
    shopUrl,
    logoUrl,
    siteBrand,
    savedTemplates,
  } = await loadComposeOptions(owner.id);

  const listId =
    campaign.audienceType === "list" ? campaign.audienceRefId : null;
  const initialListMembers = listId
    ? ((await listOwnerListMembers(owner.id, listId)) ?? []).map((email) => ({
        email,
      }))
    : [];

  return (
    <main className="flex max-w-6xl flex-col gap-6">
      <div>
        <p className="text-sm text-[var(--muted)]">
          <Link href={`/dashboard/communication/${campaign.id}`} className="underline">
            Message
          </Link>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">
          Continue draft
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Build with blocks on the left — live preview on the right.
        </p>
      </div>
      <CommunicationComposer
        customers={customers}
        products={products}
        lists={lists}
        preOrderPages={preOrderPages}
        promotions={promotions}
        categories={categories}
        shopUrl={shopUrl}
        logoUrl={logoUrl}
        businessName={owner.businessName}
        siteBrand={siteBrand}
        savedTemplates={savedTemplates}
        initialCustomerId={
          campaign.audienceType === "customer" ? campaign.audienceRefId : null
        }
        initialListId={listId}
        initialListMembers={initialListMembers}
        draft={{
          id: campaign.id,
          audienceType: campaign.audienceType,
          audienceRefId: campaign.audienceRefId,
          subject: campaign.subject,
          previewText: campaign.previewText,
          heading: campaign.heading,
          body: campaign.body,
          ctaLabel: campaign.ctaLabel,
          ctaUrl: campaign.ctaUrl,
          imageUrl: campaign.imageUrl,
          promotionId: campaign.promotionId,
          templateKey: campaign.templateKey,
          scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
          document: campaign.document,
        }}
      />
    </main>
  );
}
