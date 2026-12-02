"use server";

import { prisma } from "@/lib/prisma";
import { loadPrimaryDiscountCta, type DiscountCtaCartInput } from "@/lib/discounts/load-ctas";
import type { DiscountCtaState } from "@/lib/discounts/cta";
import type { DiscountChannel } from "@/lib/discounts/resolve-code";

/** Primary automatic-discount CTA for the given cart lines (list prices for progress). */
export async function previewDiscountCtaForLines(input: {
  standSlug: string;
  channel: DiscountChannel;
  lines: { productId: string; quantity: number }[];
  fulfilment?: "COLLECT" | "DELIVER" | null;
}): Promise<DiscountCtaState | null> {
  try {
    const stand = await prisma.stand.findFirst({
      where: { slug: input.standSlug, isActive: true },
      select: {
        id: true,
        ownerId: true,
        currency: true,
        products: { select: { id: true, priceCents: true } },
      },
    });
    if (!stand) return null;
    const byId = new Map(stand.products.map((p) => [p.id, p]));
    const discountLines: DiscountCtaCartInput["lines"] = [];
    const quantities: DiscountCtaCartInput["quantities"] = [];
    for (const line of input.lines) {
      const product = byId.get(line.productId);
      if (!product) continue;
      discountLines.push({
        productId: product.id,
        lineTotalCents: product.priceCents * line.quantity,
      });
      quantities.push({ productId: product.id, quantity: line.quantity });
    }
    return loadPrimaryDiscountCta({
      ownerId: stand.ownerId,
      standId: stand.id,
      currency: stand.currency,
      channel: input.channel,
      lines: discountLines,
      quantities,
      weekday: new Date().getDay(),
      fulfilment: input.fulfilment ?? null,
      hasPriorOrder: null,
    });
  } catch (e) {
    console.error("[previewDiscountCtaForLines]", e);
    return null;
  }
}
