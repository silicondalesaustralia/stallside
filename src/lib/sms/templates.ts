/**
 * Approved transactional SMS templates only — no free-form TRANSACTIONAL bypass.
 * Keys are stable template ids; bodies may use {{token}} placeholders.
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
    body: "Hi {{firstName}}, your order {{orderRef}} is confirmed. — {{businessName}}",
  },
  order_ready: {
    id: "order_ready",
    body: "Hi {{firstName}}, your order {{orderRef}} is ready for collection{{pickupLocation}}. — {{businessName}}",
  },
  order_shipped: {
    id: "order_shipped",
    body: "Hi {{firstName}}, your order {{orderRef}} has shipped{{tracking}}. — {{businessName}}",
  },
  payment_received: {
    id: "payment_received",
    body: "Hi {{firstName}}, we received your payment of {{paymentAmount}} for {{orderRef}}. — {{businessName}}",
  },
  pickup_reminder: {
    id: "pickup_reminder",
    body: "Hi {{firstName}}, reminder: collect order {{orderRef}}{{pickupWhen}}{{pickupLocation}}. — {{businessName}}",
  },
  order_cancelled: {
    id: "order_cancelled",
    body: "Hi {{firstName}}, your order {{orderRef}} has been cancelled. — {{businessName}}",
  },
  refund_confirmation: {
    id: "refund_confirmation",
    body: "Hi {{firstName}}, a refund of {{paymentAmount}} for order {{orderRef}} is on its way. — {{businessName}}",
  },
};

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
