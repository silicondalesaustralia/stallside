"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { retryCommunication } from "../actions";

export default function CampaignDetailActions({
  campaignId,
  status,
}: {
  campaignId: string;
  status: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const canEdit = status === "DRAFT" || status === "FAILED";

  if (!canEdit) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/dashboard/communication/${campaignId}/edit`}
        className="rounded-lg border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold"
      >
        Continue editing
      </Link>
      <button
        type="button"
        disabled={pending}
        className="rounded-lg bg-[var(--leaf)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await retryCommunication(campaignId);
            if (result?.error) setError(result.error);
          });
        }}
      >
        {pending ? "Sending…" : status === "FAILED" ? "Retry send" : "Send now"}
      </button>
      {error ? <p className="w-full text-sm text-[var(--warn)]">{error}</p> : null}
    </div>
  );
}
