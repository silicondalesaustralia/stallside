"use server";

import { requireOwner } from "@/lib/session";
import { sendOwnerSmsDryRun } from "@/lib/sms/send";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import type { SmsPurpose } from "@/generated/prisma/client";

export type DryRunSmsFormState =
  | { ok: true; messageId: string; segmentCount: number }
  | { ok: false; error: string };

export async function dryRunSmsAction(
  _prev: DryRunSmsFormState | null,
  formData: FormData,
): Promise<DryRunSmsFormState> {
  const { owner } = await requireOwner();
  const customerId = String(formData.get("customerId") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const purposeRaw = String(formData.get("purpose") ?? "MARKETING").trim();
  const purpose = (
    purposeRaw === "TRANSACTIONAL" ? "TRANSACTIONAL" : "MARKETING"
  ) as SmsPurpose;

  if (!customerId) return { ok: false, error: "Choose a customer." };
  if (!body) return { ok: false, error: "Enter a message." };
  if (body.length > 1000) return { ok: false, error: "Message is too long." };

  const idempotencyKey = `dryrun:${owner.id}:${customerId}:${purpose}:${body.slice(0, 40)}:${Date.now()}`;
  const isPro = await ownerIdHasProAccess(owner.id);
  const result = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId,
    body,
    purpose,
    idempotencyKey,
    isPro,
  });

  if (!result.ok) {
    const map: Record<string, string> = {
      customer_not_found: "Customer not found.",
      tenant_mismatch: "Customer does not belong to this business.",
      missing_phone: "Customer has no usable phone number.",
      opted_out: "Customer has opted out of SMS.",
      no_marketing_consent: "Customer has not opted in to marketing SMS.",
    };
    return { ok: false, error: map[result.reason] ?? result.reason };
  }

  return { ok: true, messageId: result.messageId, segmentCount: result.segmentCount };
}
