"use client";

import type { DiscountInput } from "@/lib/discounts/input";

const MODES: { value: DiscountInput["applyMode"]; label: string; hint: string }[] = [
  {
    value: "CODE",
    label: "Discount code",
    hint: "Shoppers type the code at checkout.",
  },
  {
    value: "AUTOMATIC",
    label: "Automatic",
    hint: "Applies on its own when the cart reaches the minimum spend.",
  },
];

/** Code vs automatic — how shoppers get this discount. */
export default function DiscountApplyModeFields({
  value,
  onChange,
}: {
  value: DiscountInput;
  onChange: (patch: Partial<DiscountInput>) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-semibold">How shoppers get it</legend>
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <label
            key={m.value}
            className={`flex cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2 text-sm ${
              value.applyMode === m.value
                ? "border-[var(--leaf)] bg-[var(--wash)] font-medium"
                : "border-[var(--line)]"
            }`}
          >
            <span className="flex items-center gap-2">
              <input
                type="radio"
                name="discount-apply-mode"
                checked={value.applyMode === m.value}
                onChange={() => onChange({ applyMode: m.value })}
                className="sr-only"
              />
              {m.label}
            </span>
            <span className="text-xs font-normal text-[var(--muted)]">{m.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
