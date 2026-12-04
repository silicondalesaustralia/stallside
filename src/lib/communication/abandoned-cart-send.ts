import { prisma } from "@/lib/prisma";
import { isMarketingSuppressed, signUnsubLink } from "@/lib/grow/consent";
import { sendOwnerEmail } from "@/lib/notify-email";
import { appBaseUrl } from "@/lib/app-url";
import { compileEmailDocument } from "@/lib/communication/email-compile";
import { cartViewFromOrder } from "@/lib/communication/email-cart-from-order";
import {
  documentFromLegacyFields,
  parseEmailDocument,
} from "@/lib/communication/email-document";
import { ABANDONED_CART_KIND } from "@/lib/communication/abandoned-cart-sequence";
import { shopFullUrl } from "@/lib/storefront/paths";

const PAID = ["PAID", "CUSTOMER_CONFIRMED", "DEPOSIT_PAID", "BALANCE_DUE", "BALANCE_FAILED"] as const;
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

async function shopBase(ownerId: string): Promise<string> {
  const stand = await prisma.stand.findFirst({
    where: { ownerId, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { slug: true },
  });
  return stand ? shopFullUrl(stand.slug) : appBaseUrl();
}

/** Send due abandoned-cart sequence steps for EXPIRED checkouts with an email. */
export async function processAbandonedCartSequences(limit = 40): Promise<{ sent: number }> {
  const sequences = await prisma.emailSequence.findMany({
    where: { kind: ABANDONED_CART_KIND, enabled: true },
    include: {
      owner: { select: { businessName: true } },
      steps: { orderBy: { position: "asc" } },
    },
    take: 50,
  });

  let sent = 0;
  const now = Date.now();
  const oldest = new Date(now - WINDOW_MS);

  for (const seq of sequences) {
    if (seq.steps.length === 0) continue;
    const shop = await shopBase(seq.ownerId);
    const orders = await prisma.order.findMany({
      where: {
        ownerId: seq.ownerId,
        paymentStatus: "EXPIRED",
        receiptEmail: { not: null },
        paymentMethod: { in: ["CARD", "PAYPAL", "SQUARE"] },
        createdAt: { gte: oldest },
      },
      select: {
        id: true,
        createdAt: true,
        receiptEmail: true,
        standId: true,
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    for (const order of orders) {
      if (sent >= limit) return { sent };
      const email = order.receiptEmail?.trim().toLowerCase();
      if (!email) continue;

      const laterPaid = await prisma.order.findFirst({
        where: {
          ownerId: seq.ownerId,
          standId: order.standId,
          receiptEmail: { equals: email, mode: "insensitive" },
          paymentStatus: { in: [...PAID] },
          createdAt: { gt: order.createdAt },
        },
        select: { id: true },
      });
      if (laterPaid) continue;
      if (await isMarketingSuppressed(seq.ownerId, email)) continue;

      for (let i = 0; i < seq.steps.length; i += 1) {
        if (sent >= limit) return { sent };
        const step = seq.steps[i]!;
        const already = await prisma.emailSequenceSend.findUnique({
          where: { stepId_orderId: { stepId: step.id, orderId: order.id } },
          select: { id: true },
        });
        if (already) continue;

        let dueAt = order.createdAt.getTime() + step.delayMinutes * 60_000;
        if (i > 0) {
          const prev = seq.steps[i - 1]!;
          const prevSend = await prisma.emailSequenceSend.findUnique({
            where: { stepId_orderId: { stepId: prev.id, orderId: order.id } },
            select: { sentAt: true },
          });
          if (!prevSend) break;
          dueAt = prevSend.sentAt.getTime() + step.delayMinutes * 60_000;
        }
        if (now < dueAt) break;

        const doc =
          parseEmailDocument(step.document) ??
          documentFromLegacyFields({
            body: step.body || "<p>You left checkout without paying.</p>",
            ctaLabel: "Return to shop",
            ctaUrl: shop,
          });
        const needsCart = doc.blocks.some((b) => b.type === "cart");
        const orderCart = needsCart
          ? await prisma.order.findUnique({
              where: { id: order.id },
              select: {
                totalCents: true,
                currency: true,
                items: {
                  select: {
                    productNameSnapshot: true,
                    optionsSnapshot: true,
                    quantity: true,
                    unitPriceCents: true,
                    lineTotalCents: true,
                    product: { select: { imageUrl: true, slug: true } },
                  },
                },
              },
            })
          : null;
        const unsub = `${appBaseUrl()}/unsubscribe/marketing?t=${signUnsubLink(seq.ownerId, email)}`;
        const html = compileEmailDocument(doc, {
          businessName: seq.owner.businessName,
          preheader: step.previewText ?? undefined,
          shopHref: shop,
          unsubHref: unsub,
          cartView: orderCart ? cartViewFromOrder(orderCart, shop) : undefined,
        });

        try {
          await sendOwnerEmail(email, step.subject, html, {
            kind: "abandoned_cart",
            headers: {
              "List-Unsubscribe": `<${unsub}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          });
          await prisma.emailSequenceSend.create({
            data: { stepId: step.id, orderId: order.id, email },
          });
          sent += 1;
        } catch (err) {
          console.error("[abandoned-cart] send failed", order.id, err);
          break;
        }
      }
    }
  }

  return { sent };
}
