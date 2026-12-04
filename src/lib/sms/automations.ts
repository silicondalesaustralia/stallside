import type { SmsAutomationKey } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  TRANSACTIONAL_SMS_TEMPLATES,
  TRANSACTIONAL_SMS_FIELD_LABELS,
  friendlyTemplatePreview,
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
  personalisationLabels: string[];
  templateBody: string;
  templatePreview: string;
  samplePreview: string;
  estimatedCredits: number;
};

export const AUTOMATION_TITLES: Record<SmsAutomationKey, string> = {
  order_confirmed: "Order confirmation",
  payment_received: "Payment confirmation",
  order_ready: "Ready for collection",
  pickup_reminder: "Scheduled pickup reminder",
  order_shipped: "Shipping confirmation",
  order_cancelled: "Order cancellation",
  refund_confirmation: "Refund confirmation",
};

const CATALOG: AutomationCatalogItem[] = [
  {
    key: "order_confirmed",
    templateId: "order_confirmed",
    title: AUTOMATION_TITLES.order_confirmed,
    triggerDescription:
      "When an order is successfully paid or deposit-confirmed. May also send with payment confirmation when the order is fully paid in the same step.",
    personalisationFields: ["firstName", "businessName", "orderRef"],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_confirmed.body,
    templatePreview: "",
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "payment_received",
    templateId: "payment_received",
    title: AUTOMATION_TITLES.payment_received,
    triggerDescription:
      "When an order reaches fully paid status (including balance capture). Can fire alongside order confirmation on a single full payment.",
    personalisationFields: ["firstName", "businessName", "orderRef", "paymentAmount"],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.payment_received.body,
    templatePreview: "",
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "order_ready",
    templateId: "order_ready",
    title: AUTOMATION_TITLES.order_ready,
    triggerDescription: "When Collections/ops marks the order Ready for pickup/collection.",
    personalisationFields: ["firstName", "businessName", "orderRef", "pickupLocation"],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_ready.body,
    templatePreview: "",
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "pickup_reminder",
    templateId: "pickup_reminder",
    title: AUTOMATION_TITLES.pickup_reminder,
    triggerDescription:
      "Before a scheduled collection time (rechecks status and original collection time; cancels if collected/cancelled or the time changed).",
    personalisationFields: [
      "firstName",
      "businessName",
      "orderRef",
      "pickupWhen",
      "pickupLocation",
    ],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.pickup_reminder.body,
    templatePreview: "",
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "order_shipped",
    templateId: "order_shipped",
    title: AUTOMATION_TITLES.order_shipped,
    triggerDescription: "When a delivery order is marked shipped with tracking.",
    personalisationFields: ["firstName", "businessName", "orderRef", "tracking"],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_shipped.body,
    templatePreview: "",
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "order_cancelled",
    templateId: "order_cancelled",
    title: AUTOMATION_TITLES.order_cancelled,
    triggerDescription: "When ops marks the order Cancelled.",
    personalisationFields: ["firstName", "businessName", "orderRef"],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.order_cancelled.body,
    templatePreview: "",
    samplePreview: "",
    estimatedCredits: 1,
  },
  {
    key: "refund_confirmation",
    templateId: "refund_confirmation",
    title: AUTOMATION_TITLES.refund_confirmation,
    triggerDescription: "When a customer refund is issued on an order.",
    personalisationFields: ["firstName", "businessName", "orderRef", "paymentAmount"],
    personalisationLabels: [],
    templateBody: TRANSACTIONAL_SMS_TEMPLATES.refund_confirmation.body,
    templatePreview: "",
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
      personalisationLabels: item.personalisationFields.map(
        (f) => TRANSACTIONAL_SMS_FIELD_LABELS[f] ?? f,
      ),
      templatePreview: friendlyTemplatePreview(item.templateBody),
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

export type AutomationActivityView = {
  id: string;
  automationKey: SmsAutomationKey;
  eventName: string;
  status: string;
  statusLabel: string;
  orderId: string | null;
  orderRef: string | null;
  skipReason: string | null;
  errorMessage: string | null;
  scheduledFor: Date | null;
  createdAt: Date;
  messageId: string | null;
  isPracticeTest: boolean;
};

export async function listRecentAutomationActivity(
  ownerId: string,
  take = 20,
): Promise<AutomationActivityView[]> {
  const rows = await prisma.smsAutomationOutbox.findMany({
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
      payload: true,
      idempotencyKey: true,
    },
  });

  const orderIds = [
    ...new Set(rows.map((r) => r.orderId).filter((id): id is string => Boolean(id))),
  ];
  const orders = orderIds.length
    ? await prisma.order.findMany({
        where: { ownerId, id: { in: orderIds } },
        select: { id: true, orderNumber: true },
      })
    : [];
  const orderRefById = new Map(orders.map((o) => [o.id, o.orderNumber]));

  return rows.map((a) => {
    const payload =
      a.payload && typeof a.payload === "object"
        ? (a.payload as Record<string, unknown>)
        : {};
    const isPracticeTest =
      payload.source === "practice_test" || a.idempotencyKey.startsWith("tx:practice-test:");
    const statusLabel =
      a.status === "SENT" && isPracticeTest
        ? "Practice completed"
        : a.status === "SENT"
          ? "Sent (practice)"
          : a.status;
    return {
      id: a.id,
      automationKey: a.automationKey,
      eventName: AUTOMATION_TITLES[a.automationKey] ?? a.automationKey,
      status: a.status,
      statusLabel,
      orderId: a.orderId,
      orderRef: a.orderId ? orderRefById.get(a.orderId) ?? null : null,
      skipReason: a.skipReason,
      errorMessage: a.errorMessage,
      scheduledFor: a.scheduledFor,
      createdAt: a.createdAt,
      messageId: a.messageId,
      isPracticeTest,
    };
  });
}
