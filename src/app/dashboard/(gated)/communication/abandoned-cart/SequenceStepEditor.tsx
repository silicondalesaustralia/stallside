"use client";

import type { EmailBrand, EmailDocument } from "@/lib/communication/email-document";
import EmailBlockEditor from "../new/EmailBlockEditor";

const field =
  "mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

export type StepDraft = {
  delayHours: number;
  subject: string;
  previewText: string;
  document: EmailDocument;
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

export default function SequenceStepEditor({
  index,
  step,
  isFirst,
  selected,
  onSelect,
  onChange,
  products,
  categories,
  shopUrl,
  logoUrl,
  siteBrand,
}: {
  index: number;
  step: StepDraft;
  isFirst: boolean;
  selected: boolean;
  onSelect: () => void;
  onChange: (partial: Partial<StepDraft>) => void;
  products: ProductOpt[];
  categories: CategoryOpt[];
  shopUrl: string;
  logoUrl: string;
  siteBrand?: EmailBrand;
}) {
  return (
    <fieldset
      className={`rounded-xl border bg-[var(--panel)] p-4 ${
        selected ? "border-[var(--leaf)]" : "border-[var(--line)]"
      }`}
      onFocus={onSelect}
      onClick={onSelect}
    >
      <legend className="px-1 text-sm font-semibold">Email {index + 1}</legend>
      <input type="hidden" name={`step_${index}_documentJson`} value={JSON.stringify(step.document)} />
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Delay (hours {isFirst ? "after unpaid checkout" : "after previous email"})
          <input
            name={`step_${index}_delayHours`}
            type="number"
            min={0.25}
            step={0.25}
            value={step.delayHours}
            onChange={(e) => onChange({ delayHours: Number(e.target.value) })}
            className={field}
          />
        </label>
        <label className="text-sm">
          Subject
          <input
            name={`step_${index}_subject`}
            value={step.subject}
            onChange={(e) => onChange({ subject: e.target.value })}
            required
            maxLength={200}
            className={field}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Preview text
          <input
            name={`step_${index}_previewText`}
            value={step.previewText}
            onChange={(e) => onChange({ previewText: e.target.value })}
            maxLength={200}
            className={field}
          />
        </label>
      </div>
      <div className="mt-4">
        <EmailBlockEditor
          document={step.document}
          onChange={(document) => onChange({ document })}
          products={products}
          categories={categories}
          shopUrl={shopUrl}
          logoUrl={logoUrl}
          siteBrand={siteBrand}
          extraBlockTypes={["cart"]}
        />
      </div>
    </fieldset>
  );
}
