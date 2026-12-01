import { z } from "zod";

/** What the owner can do about the order's money; null when nothing applies. */
export const orderPaymentAction = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("mark_paid"), payAtPickup: z.boolean() }),
  z.object({
    kind: z.literal("paypal"),
    refundUrl: z.string(),
    remainingCents: z.number().int(),
    refundedCents: z.number().int(),
  }),
  z.object({
    kind: z.literal("card"),
    provider: z.enum(["Stripe", "Square"]),
    remainingCents: z.number().int(),
    refundedCents: z.number().int(),
  }),
]);
export type OrderPaymentAction = z.infer<typeof orderPaymentAction>;

export const refundOrderBody = z
  .object({
    amountCents: z.number().int().min(1).max(100_000_000).optional(),
    restock: z.boolean(),
    /** Shopify-style line picks; amount can be omitted when lines/shipping are set. */
    lines: z
      .array(z.object({ orderItemId: z.string().min(1), quantity: z.number().int().min(1) }))
      .optional(),
    shippingCents: z.number().int().min(0).max(100_000_000).optional(),
  })
  .refine(
    (b) =>
      (b.amountCents != null && b.amountCents > 0) ||
      (b.lines?.some((l) => l.quantity > 0) ?? false) ||
      (b.shippingCents != null && b.shippingCents > 0),
    { message: "Enter an amount or pick items / shipping." },
  );
export type RefundOrderBody = z.infer<typeof refundOrderBody>;

export const orderPaymentMessage = z.object({ message: z.string() });
export type OrderPaymentMessage = z.infer<typeof orderPaymentMessage>;

export const mobileOrderDetail = z.object({
  id: z.string(),
  orderNumber: z.string(),
  standName: z.string(),
  createdAt: z.iso.datetime(),
  totalCents: z.number().int(),
  currency: z.string(),
  channelLabel: z.string(),
  paymentLabel: z.string(),
  paymentStatusLabel: z.string(),
  restoresStockOnDelete: z.boolean(),
  paymentAction: orderPaymentAction.nullable(),
  customer: z.object({
    name: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
  }),
  delivery: z
    .object({
      label: z.string(),
      address: z.string().nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  canShip: z.boolean(),
  carriers: z.array(z.string()),
  shipping: z.object({
    carrier: z.string().nullable(),
    trackingNumber: z.string().nullable(),
    trackingUrl: z.string().nullable(),
    shippedAt: z.iso.datetime().nullable(),
    deliveredAt: z.iso.datetime().nullable(),
  }),
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      options: z.string().nullable(),
      quantity: z.number().int(),
      lineTotalCents: z.number().int(),
    }),
  ),
});
export type MobileOrderDetail = z.infer<typeof mobileOrderDetail>;

export const shipOrderBody = z.object({
  carrier: z.string().trim().max(60),
  trackingNumber: z.string().trim().max(100).default(""),
  trackingUrl: z.string().trim().max(500).default(""),
});
export type ShipOrderBody = z.infer<typeof shipOrderBody>;

export const shipOrderResponse = z.object({ message: z.string() });
export type ShipOrderResponse = z.infer<typeof shipOrderResponse>;
