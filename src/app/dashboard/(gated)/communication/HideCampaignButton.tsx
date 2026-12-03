"use client";

import { useTransition } from "react";
import { hideCommunication } from "./actions";

export default function HideCampaignButton({ campaignId }: { campaignId: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      className="text-sm font-medium text-[var(--muted)] underline-offset-2 hover:text-[var(--warn)] hover:underline disabled:opacity-60"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!confirm("Remove this message from the list? It stays in your records.")) return;
        startTransition(async () => {
          await hideCommunication(campaignId);
        });
      }}
    >
      {pending ? "Removing…" : "Delete"}
    </button>
  );
}
