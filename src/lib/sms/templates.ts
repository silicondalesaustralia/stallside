/**
 * Approved transactional SMS templates only — no free-form TRANSACTIONAL bypass.
 * Keys are stable template ids; bodies may use {{token}} placeholders.
 */

export type TransactionalSmsTemplateId =
  | "order_confirmed"
  | "order_ready"
  | "order_shipped"
  | "payment_received";

export const TRANSACTIONAL_SMS_TEMPLATES: Record<
  TransactionalSmsTemplateId,
  { id: TransactionalSmsTemplateId; body: string }
> = {
  order_confirmed: {
    id: "order_confirmed",
    body: "Hi {{name}}, your order {{orderRef}} is confirmed. — {{business}}",
  },
  order_ready: {
    id: "order_ready",
    body: "Hi {{name}}, your order {{orderRef}} is ready for pickup. — {{business}}",
  },
  order_shipped: {
    id: "order_shipped",
    body: "Hi {{name}}, your order {{orderRef}} has shipped. — {{business}}",
  },
  payment_received: {
    id: "payment_received",
    body: "Hi {{name}}, we received your payment for {{orderRef}}. — {{business}}",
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
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key]?.trim() ?? "");
}
