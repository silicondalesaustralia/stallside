"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  cancelSmsCampaignAction,
  duplicateSmsCampaignAction,
  hideSmsCampaignAction,
} from "./sms-campaign-actions";

export default function SmsCampaignDetailActions({
  campaignId,
  status,
}: {
  campaignId: string;
  status: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const canCancel = status === "DRAFT" || status === "SCHEDULED" || status === "PROCESSING";
  const canEdit = status === "DRAFT" || status === "CANCELLED";

  return (
    <div className="flex flex-wrap gap-2">
      {canEdit ? (
        <a
          href={`/dashboard/communication?tab=sms&sms=campaigns&compose=1&edit=${campaignId}`}
          className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-medium"
        >
          Edit
        </a>
      ) : null}
      <button
        type="button"
        disabled={pending}
        className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-medium"
        onClick={() =>
          start(async () => {
            const result = await duplicateSmsCampaignAction(campaignId);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            router.push(`/dashboard/communication/sms-campaigns/${result.campaignId}`);
            router.refresh();
          })
        }
      >
        Duplicate
      </button>
      {canCancel ? (
        <button
          type="button"
          disabled={pending}
          className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-800"
          onClick={() =>
            start(async () => {
              const result = await cancelSmsCampaignAction(campaignId);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              router.refresh();
            })
          }
        >
          Cancel
        </button>
      ) : null}
      <button
        type="button"
        disabled={pending}
        className="rounded-lg px-3 py-2 text-sm text-[var(--muted)] underline"
        onClick={() =>
          start(async () => {
            await hideSmsCampaignAction(campaignId);
            router.push("/dashboard/communication?tab=sms&sms=campaigns");
            router.refresh();
          })
        }
      >
        Hide
      </button>
      {error ? (
        <p className="w-full text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
