"use server";

import { requireOwner } from "@/lib/session";
import { sendOwnerSmsDryRun } from "@/lib/sms/send";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import type { SmsPurpose } from "@/generated/prisma/client";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";

export type DryRunSmsFormState =
  | {
      ok: true;
      messageId: string;
      segmentCount: number;
      replayed?: boolean;
    }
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
    return { ok: false, error: "SMS isn’t available for this business yet." };
  }

  const customerId = String(formData.get("customerId") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const purposeRaw = String(formData.get("purpose") ?? "MARKETING").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();
  const confirmed = String(formData.get("confirmPractice") ?? "") === "1";
  const purpose = (
    purposeRaw === "TRANSACTIONAL" ? "TRANSACTIONAL" : "MARKETING"
  ) as SmsPurpose;

  if (!customerId) return { ok: false, error: "Choose a customer." };
  if (!body) return { ok: false, error: "Write a message first." };
  if (body.length > 1000) return { ok: false, error: "That message is too long." };
  if (!confirmed) {
    return { ok: false, error: "Confirm that this is a practice send (not a real text)." };
  }
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, error: "Something went wrong with this form. Refresh and try again." };
  }

  // Stable client request id — no Date.now(). Retries reuse the same key.
  const idempotencyKey = `dryrun:${requestId}`;
  const isPro = await ownerIdHasProAccess(owner.id);
  const result = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId,
    body,
    purpose,
    businessName: owner.businessName,
    idempotencyKey,
    isPro,
  });

  if (!result.ok) {
    const map: Record<string, string> = {
      customer_not_found: "We couldn’t find that customer.",
      tenant_mismatch: "That customer doesn’t belong to this business.",
      missing_phone: "That customer doesn’t have a phone number we can use.",
      opted_out: "That customer has opted out of SMS.",
      no_marketing_consent: "That customer hasn’t opted in to marketing texts.",
      idempotency_conflict:
        "This practice send was already used with a different message. Refresh and try again.",
    };
    return { ok: false, error: map[result.reason] ?? result.reason };
  }

  return {
    ok: true,
    messageId: result.messageId,
    segmentCount: result.segmentCount,
    replayed: result.replayed,
  };
}
