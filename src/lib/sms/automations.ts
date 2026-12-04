import type { SmsAutomationKey } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  TRANSACTIONAL_SMS_TEMPLATES,
  type TransactionalSmsTemplateId,
} from "./templates";
import { analyzeSmsBody } from "./segments";
import { composeFinalSmsBody } from "./body";
import { renderTransactionalSmsTemplate } from "./templates";

export type AutomationCatalogItem = {
  key: SmsAutomationKey;
  templateId: TransactionalSmsTemplateId;
  title: string;
  triggerDescription: string;
  personalisationFields: string[];
  templateBody: string;
  samplePreview: string;
  estimatedCredits: number;
};

const CATALOG: AutomationCatalogItem[] = [
  {
    key: "order_confirmed",
    templateId: "order_confirmed",
    title: "Order confirmation",
    triggerDescription: "When an order is successfully paid or deposit-confirmed.",
    personalisationFields: ["firstName", "businessName", "orderRef"],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_confirmed.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "payment_received",
    templateId: "payment_received",
    title: "Payment confirmation",
    triggerDescription: "When an order reaches fully paid status.",
    personalisationFields: ["firstName", "businessName", "orderRef", "paymentAmount"],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.payment_received.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "order_ready",
    templateId: "order_ready",
    title: "Ready for collection",
    triggerDescription: "When ops marks the order Ready for pickup/collection.",
    personalisationFields: ["firstName", "businessName", "orderRef", "pickupLocation"],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_ready.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "pickup_reminder",
    templateId: "pickup_reminder",
    title: "Scheduled pickup reminder",
    triggerDescription:
      "Before a scheduled collection time (rechecks status; cancels if collected/cancelled).",
    personalisationFields: [
      "firstName",
      "businessName",
      "orderRef",
      "pickupWhen",
      "pickupLocation",
    ],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.pickup_reminder.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "order_shipped",
    templateId: "order_shipped",
    title: "Shipping confirmation",
    triggerDescription: "When a delivery order is marked shipped with tracking.",
    personalisationFields: ["firstName", "businessName", "orderRef", "tracking"],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_shipped.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "order_cancelled",
    templateId: "order_cancelled",
    title: "Order cancellation",
    triggerDescription: "When ops marks the order Cancelled.",
    personalisationFields: ["firstName", "businessName", "orderRef"],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_cancelled.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "refund_confirmation",
    templateId: "refund_confirmation",
    title: "Refund confirmation",
    triggerDescription: "When a customer refund is issued on an order.",
    personalisationFields: ["firstName", "businessName", "orderRef", "paymentAmount"],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.refund_confirmation.body,
    samplePreview: "",
    estimatedCredits: 1,
  },
];

const SAMPLE_VARS: Record<string, string> = {
  firstName: "Alex",
  businessName: "Green Valley Farm",
  orderRef: "VG-1001",
  paymentAmount: "$42.00",
  pickupWhen: " tomorrow at 10:00 am",
  pickupLocation: " at the farm gate",
  tracking: " (AusPost 123456)",
};

export function listAutomationCatalog(businessName = "Your business"): AutomationCatalogItem[] {
  return CATALOG.map((item) => {
    const vars = { ...SAMPLE_VARS, businessName };
    const rendered = renderTransactionalSmsTemplate(item.templateId, vars);
    const finalBody = composeFinalSmsBody({
      purpose: "TRANSACTIONAL",
      body: rendered,
      businessName,
    });
    const estimatedCredits = Math.max(1, analyzeSmsBody(finalBody).segmentCount);
    return {
      ...item,
      samplePreview: finalBody,
      estimatedCredits,
    };
  });
}

export function automationTemplateId(key: SmsAutomationKey): TransactionalSmsTemplateId {
  const row = CATALOG.find((c) => c.key === key);
  if (!row) throw new Error(`Unknown automation key ${key}`);
  return row.templateId;
}

export async function listOwnerAutomationSettings(
  ownerId: string,
  businessName?: string,
) {
  const rows = await prisma.smsAutomationSetting.findMany({
    where: { ownerId },
  });
  const byKey = new Map(rows.map((r) => [r.automationKey, r]));
  const catalog = listAutomationCatalog(businessName);
  return catalog.map((item) => ({
    ...item,
    enabled: byKey.get(item.key)?.enabled === true,
    settingId: byKey.get(item.key)?.id ?? null,
  }));
}

export async function isAutomationEnabled(
  ownerId: string,
  automationKey: SmsAutomationKey,
): Promise<boolean> {
  const row = await prisma.smsAutomationSetting.findUnique({
    where: {
      ownerId_automationKey: { ownerId, automationKey },
    },
    select: { enabled: true },
  });
  return row?.enabled === true;
}

export async function setAutomationEnabled(input: {
  ownerId: string;
  automationKey: SmsAutomationKey;
  enabled: boolean;
}) {
  return prisma.smsAutomationSetting.upsert({
    where: {
      ownerId_automationKey: {
        ownerId: input.ownerId,
        automationKey: input.automationKey,
      },
    },
    create: {
      ownerId: input.ownerId,
      automationKey: input.automationKey,
      enabled: input.enabled,
    },
    update: { enabled: input.enabled },
  });
}

export async function listRecentAutomationActivity(ownerId: string, take = 20) {
  return prisma.smsAutomationOutbox.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 50),
    select: {
      id: true,
      automationKey: true,
      status: true,
      orderId: true,
      skipReason: true,
      errorMessage: true,
      scheduledFor: true,
      createdAt: true,
      messageId: true,
    },
  });
}
