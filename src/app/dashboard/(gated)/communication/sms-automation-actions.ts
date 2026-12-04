"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/session";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";
import { setAutomationEnabled } from "@/lib/sms/automations";
import { practiceTestAutomation } from "@/lib/sms/automation-practice";
import type { SmsAutomationKey } from "@/generated/prisma/client";

const KEYS = new Set<SmsAutomationKey>([
  "order_confirmed",
  "payment_received",
  "order_ready",
  "pickup_reminder",
  "order_shipped",
  "order_cancelled",
  "refund_confirmation",
]);

async function assertSmsUiOwner() {
  const { owner, user } = await requireOwner();
  const standSlugs = await listOwnerStandSlugs(owner.id);
  if (
    !isSmsFeatureVisibleForOwner({
      ownerId: owner.id,
      contactEmail: owner.contactEmail,
      userEmail: user.email,
      standSlugs,
    })
  ) {
    return { ok: false as const, error: "SMS isn’t available for this business yet." };
  }
  return { ok: true as const, owner };
}

export async function setSmsAutomationEnabledAction(
  automationKey: string,
  enabled: boolean,
) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  if (!KEYS.has(automationKey as SmsAutomationKey)) {
    return { ok: false as const, error: "Unknown automation." };
  }
  await setAutomationEnabled({
    ownerId: gate.owner.id,
    automationKey: automationKey as SmsAutomationKey,
    enabled: Boolean(enabled),
  });
  // Enabling must not backfill historical orders — only future trusted events enqueue.
  revalidatePath("/dashboard/communication");
  return { ok: true as const };
}

export async function practiceTestSmsAutomationAction(automationKey: string) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  if (!KEYS.has(automationKey as SmsAutomationKey)) {
    return { ok: false as const, error: "Unknown automation." };
  }
  const result = await practiceTestAutomation({
    ownerId: gate.owner.id,
    automationKey: automationKey as SmsAutomationKey,
  });
  revalidatePath("/dashboard/communication");
  return result;
}
