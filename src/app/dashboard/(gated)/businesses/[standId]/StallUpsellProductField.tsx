"use client";

import { useState } from "react";

type ProductOpt = { id: string; name: string; imageUrl: string | null; isHidden?: boolean };

/** Product picker with a live thumbnail of the offer. */
export default function StallUpsellProductField({
  products,
  initialProductId,
}: {
  products: ProductOpt[];
  initialProductId: string | null;
}) {
  const [productId, setProductId] = useState(initialProductId ?? "");
  const selected = products.find((p) => p.id === productId);

  return (
    <label className="flex flex-col gap-2 text-sm">
      <span className="font-medium">Product to offer</span>
      <div className="flex items-center gap-3">
        <div className="size-12 shrink-0 overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--wash)]">
          {selected?.imageUrl ? (
            <img src={selected.imageUrl} alt="" className="size-full object-cover" />
          ) : null}
        </div>
        <select
          name="upsellProductId"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
        >
          <option value="">None</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.isHidden ? `${p.name} · hidden from shop` : p.name}
            </option>
          ))}
        </select>
      </div>
    </label>
  );
}
