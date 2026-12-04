"use client";

import { useState, useTransition } from "react";
import ComposerSplitPane from "../new/ComposerSplitPane";
import CommunicationEmailPreview from "../new/CommunicationEmailPreview";
import { saveAbandonedCartForm } from "./actions";
import SequenceStepEditor from "./SequenceStepEditor";
import type { EmailBrand } from "@/lib/communication/email-document";
import { blankStep, toDraft } from "./step-draft";

type Step = {
  id: string;
  delayMinutes: number;
  subject: string;
  previewText: string | null;
  body: string;
  document: unknown;
};

type ProductOpt = {
  id: string;
  name: string;
  imageUrl?: string | null;
  priceCents?: number;
  compareAtPriceCents?: number | null;
  currency?: string;
  href?: string;
};
type CategoryOpt = { id: string; title: string; imageUrl: string | null; href?: string };

const field =
  "mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

export default function AbandonedCartEditor({
  sequenceId,
  name: initialName,
  enabled: initialEnabled,
  steps: initialSteps,
  shopUrl,
  logoUrl,
  businessName,
  siteBrand,
  products,
  categories,
}: {
  sequenceId: string;
  name: string;
  enabled: boolean;
  steps: Step[];
  shopUrl: string;
  logoUrl: string;
  businessName: string;
  siteBrand: EmailBrand;
  products: ProductOpt[];
  categories: CategoryOpt[];
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [steps, setSteps] = useState(() => initialSteps.map((s) => toDraft(s, shopUrl, siteBrand)));
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const current = steps[active] ?? steps[0]!;

  return (
    <form
      className="flex flex-col gap-5"
      action={(fd) => {
        setMessage(null);
        startTransition(async () => {
          const result = await saveAbandonedCartForm(fd);
          if (result?.error) setMessage(result.error);
        });
      }}
    >
      <input type="hidden" name="sequenceId" value={sequenceId} />
      <input type="hidden" name="stepCount" value={steps.length} />

      <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
        <span>
          <span className="block text-sm font-semibold">Sequence on</span>
          <span className="text-xs text-[var(--muted)]">When off, no abandoned-checkout emails send.</span>
        </span>
        <input type="checkbox" name="enabled" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-5 w-5" />
      </label>

      <label className="text-sm font-medium">
        Name
        <input name="name" defaultValue={initialName} required maxLength={120} className={field} />
      </label>

      <ComposerSplitPane
        editor={
          <div className="flex flex-col gap-4">
            {steps.map((s, i) => (
              <SequenceStepEditor
                key={i}
                index={i}
                step={s}
                isFirst={i === 0}
                selected={active === i}
                onSelect={() => setActive(i)}
                onChange={(partial) =>
                  setSteps((prev) => prev.map((row, idx) => (idx === i ? { ...row, ...partial } : row)))
                }
                products={products}
                categories={categories}
                shopUrl={shopUrl}
                logoUrl={logoUrl}
                siteBrand={siteBrand}
              />
            ))}
            <div className="flex flex-wrap gap-2">
              {steps.length < 5 ? (
                <button type="button" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold" onClick={() => { setSteps((p) => [...p, blankStep(shopUrl, siteBrand)]); setActive(steps.length); }}>
                  + Add email step
                </button>
              ) : null}
              {steps.length > 1 ? (
                <button type="button" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--warn)]" onClick={() => { setSteps((p) => p.slice(0, -1)); setActive((i) => Math.max(0, Math.min(i, steps.length - 2))); }}>
                  Remove last step
                </button>
              ) : null}
            </div>
            {message ? <p className="text-sm text-[var(--warn)]">{message}</p> : null}
            <button type="submit" disabled={pending} className="rounded-lg bg-[var(--leaf)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {pending ? "Saving…" : "Save sequence"}
            </button>
          </div>
        }
        preview={
          <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
              Preview · email {active + 1}
            </p>
            <CommunicationEmailPreview
              document={current.document}
              businessName={businessName}
              subject={current.subject}
              previewText={current.previewText}
              shopUrl={shopUrl}
              products={products}
            />
          </div>
        }
      />
    </form>
  );
}
