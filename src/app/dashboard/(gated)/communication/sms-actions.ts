"use server";

import { requireOwner } from "@/lib/session";
import { sendOwnerSmsDryRun } from "@/lib/sms/send";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import type { SmsPurpose } from "@/generated/prisma/client";
import { listOwnerStandSlugs, searchOwnerSmsCustomers } from "@/lib/sms/consent-db";
import type { SmsAudienceCustomer, SmsAudienceFilter } from "@/lib/sms/audience";
import { composeFinalSmsBody } from "@/lib/sms/body";
import { analyzeSmsBody } from "@/lib/sms/segments";

export type DryRunSmsFormState =
  | {
      ok: true;
      messageId: string;
      segmentCount: number;
      finalBody: string;
      replayed?: boolean;
    }
  | { ok: false; error: string };

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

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
  return { ok: true as const, owner, user };
}

export async function dryRunSmsAction(
  _prev: DryRunSmsFormState | null,
  formData: FormData,
): Promise<DryRunSmsFormState> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };
  const { owner } = gate;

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

  const expectedFinal = composeFinalSmsBody({
    purpose,
    body,
    businessName: owner.businessName,
  });
  const expectedSegments = Math.max(1, analyzeSmsBody(expectedFinal).segmentCount);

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
      missing_phone: "That customer doesn’t have a usable phone number.",
      opted_out: "That customer has opted out of SMS.",
      no_marketing_consent: "That customer hasn’t opted in to marketing texts.",
      idempotency_conflict:
        "This practice send was already used with a different message. Refresh and try again.",
    };
    return { ok: false, error: map[result.reason] ?? result.reason };
  }

  // Preview, stored body, and credits must match exactly.
  if (result.finalBody !== expectedFinal || result.segmentCount !== expectedSegments) {
    return {
      ok: false,
      error: "Practice preview didn’t match what was saved. Refresh and try again.",
    };
  }

  return {
    ok: true,
    messageId: result.messageId,
    segmentCount: result.segmentCount,
    finalBody: result.finalBody,
    replayed: result.replayed,
  };
}

export async function searchSmsCustomersAction(input: {
  q?: string;
  filter?: SmsAudienceFilter;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      customers: SmsAudienceCustomer[];
      total: number;
      page: number;
      pageSize: number;
      pageCount: number;
    }
  | { ok: false; error: string }
> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };
  const result = await searchOwnerSmsCustomers(gate.owner.id, {
    q: input.q,
    filter: input.filter ?? "all",
    page: input.page ?? 1,
    pageSize: input.pageSize ?? 25,
  });
  return { ok: true, ...result };
}
