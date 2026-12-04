/**
 * SMS campaign audience resolution — exact eligibility, E.164 dedupe, no 5k scan cap.
 * Reuses CustomerSegment lists + product purchasers from Email campaigns, then applies SMS gates.
 */

import { PaymentStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parseSegmentRules } from "@/lib/crm/segments";
import { normalizeToE164 } from "./phone";
import { isPeerPlatformSuppressed } from "./suppression";
import { smsAudienceEligibility } from "./audience";
import { customerFirstName } from "./personalize";
import { composeFinalSmsBody } from "./body";
import { analyzeSmsBody } from "./segments";

export const SMS_CAMPAIGN_AUDIENCE_TYPES = [
  "all_marketing",
  "list",
  "product",
  "manual",
] as const;

export type SmsCampaignAudienceType = (typeof SMS_CAMPAIGN_AUDIENCE_TYPES)[number];

export type SmsCampaignAudienceMember = {
  customerId: string;
  toE164: string;
  name: string | null;
  firstName: string;
};

/** Soft ceiling to protect memory — not the old 5k counting bug. */
export const SMS_CAMPAIGN_HARD_MAX = 50_000;
const PAGE = 500;

const GROW_ORDER_STATUSES: PaymentStatus[] = [
  PaymentStatus.PAID,
  PaymentStatus.CUSTOMER_CONFIRMED,
  PaymentStatus.DEPOSIT_PAID,
  PaymentStatus.BALANCE_DUE,
  PaymentStatus.BALANCE_FAILED,
];

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  smsMarketingOptIn: true,
  smsOptedOut: true,
} as const;

function parseManualIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((x) => String(x).trim()).filter(Boolean))];
}

async function collectCandidateIds(input: {
  ownerId: string;
  audienceType: string;
  audienceRefId?: string | null;
  audienceCustomerIds?: unknown;
}): Promise<string[]> {
  const ids = new Set<string>();

  if (input.audienceType === "manual") {
    for (const id of parseManualIds(input.audienceCustomerIds)) ids.add(id);
    return [...ids];
  }

  if (input.audienceType === "list" && input.audienceRefId) {
    const list = await prisma.customerSegment.findFirst({
      where: { id: input.audienceRefId, ownerId: input.ownerId, isActive: true },
      select: { rules: true },
    });
    if (!list) return [];
    const rules = parseSegmentRules(list.rules);

    if (rules.staticCustomerIds?.length) {
      for (const id of rules.staticCustomerIds) ids.add(id);
    }

    if (rules.hasRestockInterest) {
      const subs = await prisma.restockSubscriber.findMany({
        where: { status: "ACTIVE", stand: { ownerId: input.ownerId }, customerId: { not: null } },
        select: { customerId: true },
        take: SMS_CAMPAIGN_HARD_MAX,
      });
      for (const s of subs) if (s.customerId) ids.add(s.customerId);
    }

    if (rules.productIds?.length || rules.preOrderOnly) {
      const since =
        rules.purchasedWithinDays != null
          ? new Date(Date.now() - rules.purchasedWithinDays * 86_400_000)
          : undefined;
      let cursor: string | undefined;
      for (;;) {
        const orders = await prisma.order.findMany({
          where: {
            ownerId: input.ownerId,
            paymentStatus: { in: GROW_ORDER_STATUSES },
            customerId: { not: null },
            ...(rules.preOrderOnly ? { isPreOrder: true } : {}),
            ...(since ? { createdAt: { gte: since } } : {}),
            ...(rules.productIds?.length
              ? { items: { some: { productId: { in: rules.productIds } } } }
              : {}),
          },
          orderBy: { id: "asc" },
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: PAGE,
          select: { id: true, customerId: true },
        });
        if (orders.length === 0) break;
        for (const o of orders) if (o.customerId) ids.add(o.customerId);
        cursor = orders[orders.length - 1]?.id;
        if (orders.length < PAGE || ids.size >= SMS_CAMPAIGN_HARD_MAX) break;
      }
    }

    return [...ids].slice(0, SMS_CAMPAIGN_HARD_MAX);
  }

  if (input.audienceType === "product" && input.audienceRefId) {
    const productIds = input.audienceRefId
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (productIds.length === 0) return [];
    let cursor: string | undefined;
    for (;;) {
      const orders = await prisma.order.findMany({
        where: {
          ownerId: input.ownerId,
          paymentStatus: { in: GROW_ORDER_STATUSES },
          customerId: { not: null },
          items: { some: { productId: { in: productIds } } },
        },
        orderBy: { id: "asc" },
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: PAGE,
        select: { id: true, customerId: true },
      });
      if (orders.length === 0) break;
      for (const o of orders) if (o.customerId) ids.add(o.customerId);
      cursor = orders[orders.length - 1]?.id;
      if (orders.length < PAGE || ids.size >= SMS_CAMPAIGN_HARD_MAX) break;
    }
    return [...ids].slice(0, SMS_CAMPAIGN_HARD_MAX);
  }

  // all_marketing — cursor through every owner customer (no 5k take)
  let cursor: string | undefined;
  for (;;) {
    const rows = await prisma.customer.findMany({
      where: {
        ownerId: input.ownerId,
        smsMarketingOptIn: true,
        smsOptedOut: false,
        phone: { not: null },
      },
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: PAGE,
      select: { id: true },
    });
    if (rows.length === 0) break;
    for (const r of rows) ids.add(r.id);
    cursor = rows[rows.length - 1]?.id;
    if (rows.length < PAGE || ids.size >= SMS_CAMPAIGN_HARD_MAX) break;
  }
  return [...ids];
}

async function loadCustomersByIds(ownerId: string, ids: string[]) {
  const out: Array<{
    id: string;
    name: string | null;
    phone: string | null;
    smsMarketingOptIn: boolean;
    smsOptedOut: boolean;
  }> = [];
  for (let i = 0; i < ids.length; i += PAGE) {
    const chunk = ids.slice(i, i + PAGE);
    const rows = await prisma.customer.findMany({
      where: { ownerId, id: { in: chunk } },
      select: customerSelect,
    });
    out.push(...rows);
  }
  return out;
}

async function suppressSet(e164s: string[]): Promise<Set<string>> {
  const unique = [...new Set(e164s)];
  const suppressed = new Set<string>();
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    await Promise.all(
      chunk.map(async (peer) => {
        if (await isPeerPlatformSuppressed(peer)) suppressed.add(peer);
      }),
    );
  }
  return suppressed;
}

/**
 * Exact eligible marketing audience for a campaign — cursor-based, phone-deduped.
 */
export async function resolveSmsCampaignAudience(input: {
  ownerId: string;
  audienceType: string;
  audienceRefId?: string | null;
  audienceCustomerIds?: unknown;
}): Promise<SmsCampaignAudienceMember[]> {
  const candidateIds = await collectCandidateIds(input);
  if (candidateIds.length === 0) return [];

  const rows = await loadCustomersByIds(input.ownerId, candidateIds);
  const withE164 = rows.map((r) => ({
    ...r,
    e164: normalizeToE164(r.phone),
  }));
  const suppressed = await suppressSet(
    withE164.map((r) => r.e164).filter((x): x is string => Boolean(x)),
  );

  const byPhone = new Map<string, SmsCampaignAudienceMember>();
  // Stable order: name then id
  withE164.sort((a, b) => {
    const an = (a.name || "").toLowerCase();
    const bn = (b.name || "").toLowerCase();
    return an.localeCompare(bn) || a.id.localeCompare(b.id);
  });

  for (const r of withE164) {
    const elig = smsAudienceEligibility({
      phone: r.phone,
      e164: r.e164,
      smsMarketingOptIn: r.smsMarketingOptIn,
      smsOptedOut: r.smsOptedOut,
      platformSuppressed: r.e164 ? suppressed.has(r.e164) : false,
    });
    if (!elig.eligibleMarketing || !elig.e164) continue;
    if (byPhone.has(elig.e164)) continue; // dedupe normalised phone
    byPhone.set(elig.e164, {
      customerId: r.id,
      toE164: elig.e164,
      name: r.name,
      firstName: customerFirstName(r.name),
    });
    if (byPhone.size >= SMS_CAMPAIGN_HARD_MAX) break;
  }

  return [...byPhone.values()];
}

export async function estimateSmsCampaignCredits(input: {
  ownerId: string;
  bodyTemplate: string;
  businessName: string;
  audienceType: string;
  audienceRefId?: string | null;
  audienceCustomerIds?: unknown;
}): Promise<{
  recipients: SmsCampaignAudienceMember[];
  recipientCount: number;
  estimatedCredits: number;
  perRecipientSegments: Map<string, number>;
}> {
  const recipients = await resolveSmsCampaignAudience(input);
  const perRecipientSegments = new Map<string, number>();
  let estimatedCredits = 0;
  for (const r of recipients) {
    const personalized = input.bodyTemplate.replace(
      /\{\{\s*firstName\s*\}\}/gi,
      r.firstName,
    );
    const finalBody = composeFinalSmsBody({
      purpose: "MARKETING",
      body: personalized,
      businessName: input.businessName,
    });
    const segments = Math.max(1, analyzeSmsBody(finalBody).segmentCount);
    perRecipientSegments.set(r.customerId, segments);
    estimatedCredits += segments;
  }
  return {
    recipients,
    recipientCount: recipients.length,
    estimatedCredits,
    perRecipientSegments,
  };
}

export function isSmsCampaignAudienceType(v: string): v is SmsCampaignAudienceType {
  return (SMS_CAMPAIGN_AUDIENCE_TYPES as readonly string[]).includes(v);
}

/** Prisma Json helper */
export function manualIdsToJson(ids: string[]): Prisma.InputJsonValue {
  return [...new Set(ids.map((x) => x.trim()).filter(Boolean))];
}
