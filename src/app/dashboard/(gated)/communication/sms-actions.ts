"use server";

import { requireOwner } from "@/lib/session";
import { sendOwnerSmsDryRun } from "@/lib/sms/send";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import type { SmsPurpose } from "@/generated/prisma/client";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";

export type DryRunSmsFormState =
  | { ok: true; messageId: string; segmentCount: number }
  | { ok: false; error: string };

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

export async function dryRunSmsAction(
  _prev: DryRunSmsFormState | null,
  formData: FormData,
): Promise<DryRunSmsFormState> {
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
    return { ok: false, error: "SMS foundations are not enabled for this business." };
  }

  const customerId = String(formData.get("customerId") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const purposeRaw = String(formData.get("purpose") ?? "MARKETING").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();
  const purpose = (
    purposeRaw === "TRANSACTIONAL" ? "TRANSACTIONAL" : "MARKETING"
  ) as SmsPurpose;

  if (!customerId) return { ok: false, error: "Choose a customer." };
  if (!body) return { ok: false, error: "Enter a message." };
  if (body.length > 1000) return { ok: false, error: "Message is too long." };
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, error: "Missing stable request id. Refresh and try again." };
  }

  // Stable client request id — no Date.now(). Retries reuse the same key.
  const idempotencyKey = `dryrun:${requestId}`;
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
      idempotency_conflict:
        "This request id was already used with a different message. Refresh and try again.",
    };
    return { ok: false, error: map[result.reason] ?? result.reason };
  }

  return { ok: true, messageId: result.messageId, segmentCount: result.segmentCount };
}
