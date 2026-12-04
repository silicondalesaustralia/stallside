"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/session";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import {
  isSmsPracticeSimulatorAllowedForOwner,
  markOwnerSmsConversationRead,
  replyOwnerSmsConversationDryRun,
  setOwnerSmsConversationArchived,
} from "@/lib/sms/conversations";
import { injectPracticeInboundSms } from "@/lib/sms/practice-inbound";
import { composeFinalSmsBody } from "@/lib/sms/body";
import { analyzeSmsBody } from "@/lib/sms/segments";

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
  return { ok: true as const, owner, user, standSlugs };
}

export type ConversationReplyState =
  | {
      ok: true;
      messageId: string;
      segmentCount: number;
      finalBody: string;
      replayed?: boolean;
    }
  | { ok: false; error: string };

export async function replySmsConversationAction(
  _prev: ConversationReplyState | null,
  formData: FormData,
): Promise<ConversationReplyState> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };
  const { owner } = gate;

  const threadId = String(formData.get("threadId") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();
  const confirmed = String(formData.get("confirmPractice") ?? "") === "1";

  if (!threadId) return { ok: false, error: "Choose a conversation." };
  if (!body) return { ok: false, error: "Write a reply first." };
  if (body.length > 1000) return { ok: false, error: "That message is too long." };
  if (!confirmed) {
    return { ok: false, error: "Confirm that this is a practice reply (not a real text)." };
  }
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, error: "Something went wrong with this form. Refresh and try again." };
  }

  const expectedFinal = composeFinalSmsBody({
    purpose: "MARKETING",
    body,
    businessName: owner.businessName,
  });
  const expectedSegments = Math.max(1, analyzeSmsBody(expectedFinal).segmentCount);
  const isPro = await ownerIdHasProAccess(owner.id);

  const result = await replyOwnerSmsConversationDryRun({
    ownerId: owner.id,
    threadId,
    body,
    businessName: owner.businessName,
    idempotencyKey: `conv-reply:${requestId}`,
    isPro,
  });

  if (!result.ok) {
    const map: Record<string, string> = {
      thread_not_found: "We couldn’t find that conversation.",
      customer_required: "Link a customer before replying.",
      customer_not_found: "We couldn’t find that customer.",
      tenant_mismatch: "That customer doesn’t belong to this business.",
      opted_out: "That customer has opted out of SMS.",
      platform_suppressed: "That number is suppressed on the shared SMS number.",
      no_marketing_consent: "That customer hasn’t opted in to marketing texts.",
      missing_phone: "That customer doesn’t have a usable phone number.",
      phone_mismatch: "The customer phone no longer matches this conversation.",
      empty_body: "Write a reply first.",
      body_too_long: "That message is too long.",
      idempotency_conflict:
        "This reply was already used with a different message. Refresh and try again.",
    };
    return { ok: false, error: map[result.reason] ?? result.reason };
  }

  if (result.finalBody !== expectedFinal || result.segmentCount !== expectedSegments) {
    return {
      ok: false,
      error: "Practice preview didn’t match what was saved. Refresh and try again.",
    };
  }

  revalidatePath("/dashboard/communication");
  revalidatePath("/dashboard/notifications");
  return {
    ok: true,
    messageId: result.messageId,
    segmentCount: result.segmentCount,
    finalBody: result.finalBody,
    replayed: result.replayed,
  };
}

export async function markSmsConversationReadAction(threadId: string) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  const ok = await markOwnerSmsConversationRead(gate.owner.id, threadId);
  if (!ok) return { ok: false as const, error: "Conversation not found." };
  revalidatePath("/dashboard/communication");
  revalidatePath("/dashboard/notifications");
  return { ok: true as const };
}

export async function archiveSmsConversationAction(threadId: string, archived: boolean) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  const ok = await setOwnerSmsConversationArchived(gate.owner.id, threadId, archived);
  if (!ok) return { ok: false as const, error: "Conversation not found." };
  revalidatePath("/dashboard/communication");
  return { ok: true as const };
}

export type PracticeInboundState =
  | { ok: true; threadId: string; messageId: string }
  | { ok: false; error: string };

export async function injectPracticeInboundAction(
  _prev: PracticeInboundState | null,
  formData: FormData,
): Promise<PracticeInboundState> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };

  if (
    !isSmsPracticeSimulatorAllowedForOwner({
      ownerId: gate.owner.id,
      contactEmail: gate.owner.contactEmail,
      userEmail: gate.user.email,
      standSlugs: gate.standSlugs,
    })
  ) {
    return { ok: false, error: "Practice simulator isn’t available for this business." };
  }

  const customerId = String(formData.get("customerId") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const requestId = String(formData.get("requestId") ?? "").trim();

  if (!customerId) return { ok: false, error: "Choose a customer." };
  if (!body) return { ok: false, error: "Write a practice inbound message." };
  if (!REQUEST_ID_RE.test(requestId)) {
    return { ok: false, error: "Something went wrong with this form. Refresh and try again." };
  }

  const result = await injectPracticeInboundSms({
    ownerId: gate.owner.id,
    customerId,
    body,
    requestId,
  });

  if (!result.ok) {
    const map: Record<string, string> = {
      customer_not_found: "We couldn’t find that customer.",
      missing_phone: "That customer doesn’t have a usable phone number.",
      empty_body: "Write a practice inbound message.",
      body_too_long: "That message is too long.",
      bad_request_id: "Refresh and try again.",
    };
    return { ok: false, error: map[result.reason] ?? result.reason };
  }

  revalidatePath("/dashboard/communication");
  revalidatePath("/dashboard/notifications");
  return { ok: true, threadId: result.threadId, messageId: result.messageId };
}
