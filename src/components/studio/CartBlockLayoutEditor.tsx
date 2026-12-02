"use client";

import {
  CART_BLOCK_LABELS,
  moveCartBlock,
  type CartLayoutBlock,
} from "@/lib/studio/cart-blocks";

const ARROW = "rounded-md border border-[var(--line)] px-2 py-0.5 text-xs font-semibold disabled:opacity-30";

/** Reorder cart page parts (lines, discount progress, upsell, code, total). */
export default function CartBlockLayoutEditor({
  layout,
  onChange,
}: {
  layout: CartLayoutBlock[];
  onChange: (next: CartLayoutBlock[]) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="block text-xs font-semibold text-[var(--field)]">Cart page order</p>
      <p className="text-xs text-[var(--muted)]">
        Move Discount progress anywhere on the cart — above the lines, under the upsell, or next to the total.
      </p>
      <ul className="space-y-1.5">
        {layout.map((block, i) => (
          <li key={block} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm">{CART_BLOCK_LABELS[block]}</span>
            <button
              type="button"
              className={ARROW}
              aria-label={`Move ${CART_BLOCK_LABELS[block]} up`}
              disabled={i === 0}
              onClick={() => onChange(moveCartBlock(layout, block, i - 1))}
            >
              ↑
            </button>
            <button
              type="button"
              className={ARROW}
              aria-label={`Move ${CART_BLOCK_LABELS[block]} down`}
              disabled={i === layout.length - 1}
              onClick={() => onChange(moveCartBlock(layout, block, i + 1))}
            >
              ↓
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
