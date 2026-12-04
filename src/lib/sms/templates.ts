/**
 * Approved transactional SMS templates only — no free-form TRANSACTIONAL bypass.
 * Bodies use {{token}} placeholders; prefer GSM-7-friendly punctuation (hyphen, not em dash).
 */

export type TransactionalSmsTemplateId =
  | "order_confirmed"
  | "order_ready"
  | "order_shipped"
  | "payment_received"
  | "pickup_reminder"
  | "order_cancelled"
  | "refund_confirmation";

export const TRANSACTIONAL_SMS_TEMPLATES: Record<
  TransactionalSmsTemplateId,
  { id: TransactionalSmsTemplateId; body: string }
> = {
  order_confirmed: {
    id: "order_confirmed",
    body: "Hi {{firstName}}, your order {{orderRef}} is confirmed. - {{businessName}}",
  },
  order_ready: {
    id: "order_ready",
    body: "Hi {{firstName}}, order {{orderRef}} is ready for collection{{pickupLocation}}. - {{businessName}}",
  },
  order_shipped: {
    id: "order_shipped",
    body: "Hi {{firstName}}, order {{orderRef}} has shipped{{tracking}}. - {{businessName}}",
  },
  payment_received: {
    id: "payment_received",
    body: "Hi {{firstName}}, we received your payment of {{paymentAmount}} for {{orderRef}}. - {{businessName}}",
  },
  pickup_reminder: {
    id: "pickup_reminder",
    body: "Hi {{firstName}}, reminder: collect order {{orderRef}}{{pickupWhen}}{{pickupLocation}}. - {{businessName}}",
  },
  order_cancelled: {
    id: "order_cancelled",
    body: "Hi {{firstName}}, your order {{orderRef}} has been cancelled. - {{businessName}}",
  },
  refund_confirmation: {
    id: "refund_confirmation",
    body: "Hi {{firstName}}, a refund of {{paymentAmount}} for order {{orderRef}} is on its way. - {{businessName}}",
  },
};

/** Friendly labels for UI template previews (not developer {{var}} syntax). */
export const TRANSACTIONAL_SMS_FIELD_LABELS: Record<string, string> = {
  firstName: "First name",
  businessName: "Business name",
  orderRef: "Order ref",
  paymentAmount: "Payment amount",
  pickupWhen: "Pickup time",
  pickupLocation: "Pickup location",
  tracking: "Tracking",
};

export function friendlyTemplatePreview(body: string): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const label = TRANSACTIONAL_SMS_FIELD_LABELS[key] ?? key;
    return `[${label}]`;
  });
}

export function isApprovedTransactionalTemplateId(id: string): id is TransactionalSmsTemplateId {
  return id in TRANSACTIONAL_SMS_TEMPLATES;
}

export function renderTransactionalSmsTemplate(
  templateId: TransactionalSmsTemplateId,
  vars: Record<string, string>,
): string {
  const tpl = TRANSACTIONAL_SMS_TEMPLATES[templateId].body;
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
}
