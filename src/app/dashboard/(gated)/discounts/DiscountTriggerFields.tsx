"use client";

import type { DiscountInput } from "@/lib/discounts/input";

const inputClass = "rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

const TRIGGERS: { value: DiscountInput["trigger"]; label: string; hint: string }[] = [
  { value: "MIN_SPEND", label: "Minimum spend", hint: "Cart total reaches an amount." },
  { value: "MIN_QUANTITY", label: "Minimum quantity", hint: "Enough items in the cart." },
  { value: "CART_CONTAINS", label: "Contains products", hint: "Any of the chosen products/categories." },
  { value: "BUNDLE", label: "Bundle", hint: "All chosen products are in the cart." },
  { value: "RETURNING_CUSTOMER", label: "Returning customer", hint: "Email has ordered here before." },
  { value: "WEEKDAY", label: "Weekday", hint: "Only on chosen days of the week." },
  { value: "FULFILMENT", label: "Pickup or delivery", hint: "When they choose that handover." },
];

const DAYS: { value: number; label: string }[] = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

/** Automatic-only: which cart/customer condition unlocks the offer. */
export default function DiscountTriggerFields({
  value,
  onChange,
}: {
  value: DiscountInput;
  onChange: (patch: Partial<DiscountInput>) => void;
}) {
  if (value.applyMode !== "AUTOMATIC") return null;

  return (
    <fieldset className="flex flex-col gap-4 rounded-lg border border-[var(--line)] p-4">
      <legend className="px-1 text-sm font-semibold">When it applies</legend>
      <div className="flex flex-col gap-2">
        {TRIGGERS.map((t) => (
          <label
            key={t.value}
            className={`flex cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2 text-sm ${
              value.trigger === t.value ? "border-[var(--leaf)] bg-[var(--wash)]" : "border-[var(--line)]"
            }`}
          >
            <span className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name="discount-trigger"
                checked={value.trigger === t.value}
                onChange={() => onChange({ trigger: t.value })}
                className="size-4"
              />
              {t.label}
            </span>
            <span className="pl-6 text-xs text-[var(--muted)]">{t.hint}</span>
          </label>
        ))}
      </div>

      {value.trigger === "MIN_QUANTITY" ? (
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-medium">Minimum quantity</span>
          <input
            required
            inputMode="numeric"
            value={value.minQuantity}
            onChange={(e) => onChange({ minQuantity: e.target.value })}
            placeholder="3"
            className={inputClass}
          />
        </label>
      ) : null}

      {value.trigger === "WEEKDAY" ? (
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d) => {
            const on = value.weekdays.includes(d.value);
            return (
              <label
                key={d.value}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${
                  on ? "border-[var(--leaf)] bg-[var(--wash)] font-medium" : "border-[var(--line)]"
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={() =>
                    onChange({
                      weekdays: on
                        ? value.weekdays.filter((w) => w !== d.value)
                        : [...value.weekdays, d.value],
                    })
                  }
                />
                {d.label}
              </label>
            );
          })}
        </div>
      ) : null}

      {value.trigger === "FULFILMENT" ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["COLLECT", "Pickup"],
              ["DELIVER", "Delivery"],
            ] as const
          ).map(([v, label]) => (
            <label
              key={v}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-sm ${
                value.fulfilment === v ? "border-[var(--leaf)] bg-[var(--wash)] font-medium" : "border-[var(--line)]"
              }`}
            >
              <input
                type="radio"
                name="discount-fulfilment"
                className="sr-only"
                checked={value.fulfilment === v}
                onChange={() => onChange({ fulfilment: v })}
              />
              {label}
            </label>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}
