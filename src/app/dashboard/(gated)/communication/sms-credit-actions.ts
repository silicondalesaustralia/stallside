"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/session";
import { creditCurrency } from "@/lib/sms/commercial-config";
import { findSmsCreditPack } from "@/lib/sms/packs";
import { isSmsCreditPurchaseEnabled } from "@/lib/sms/flags";
import {
  confirmSmsCreditCheckout,
  purchaseSmsCreditPack,
  SmsCreditPurchaseDisabledError,
} from "@/lib/sms/purchase";

export async function buySmsCreditPack(packId: string, requestId: string) {
  const { owner, user, impersonator } = await requireOwner();
  if (impersonator) {
    return { status: "error" as const, error: "Purchases disabled while impersonating." };
  }
  if (!isSmsCreditPurchaseEnabled()) {
    return {
      status: "disabled" as const,
      error: "SMS credit purchasing is disabled until commercial approval.",
    };
  }
  const pack = findSmsCreditPack(packId);
  if (!pack) return { status: "error" as const, error: "That pack is not available." };
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(requestId)) {
    return { status: "error" as const, error: "Invalid request — refresh and try again." };
  }
  try {
    const result = await purchaseSmsCreditPack(
      {
        id: owner.id,
        currency: creditCurrency(owner.billingCurrency),
        email: user.email ?? owner.contactEmail ?? undefined,
        name: owner.businessName,
        stripeCustomerId: owner.stripeCustomerId,
        stripeSubscriptionId: owner.stripeSubscriptionId,
      },
      pack,
      requestId,
    );
    if (result.status === "paid") revalidatePath("/dashboard/communication");
    return result;
  } catch (err) {
    if (err instanceof SmsCreditPurchaseDisabledError) {
      return { status: "disabled" as const, error: err.message };
    }
    console.error("[smsCredits] purchase failed", { ownerId: owner.id, packId, err });
    return {
      status: "error" as const,
      error: "Payment could not be started. Please try again.",
    };
  }
}

export async function confirmSmsCreditPurchase(sessionId: string) {
  const { owner } = await requireOwner();
  if (!isSmsCreditPurchaseEnabled()) {
    return { ok: false, error: "SMS credit purchasing is disabled." };
  }
  if (!/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) return { ok: false };
  try {
    const ok = await confirmSmsCreditCheckout(owner.id, sessionId);
    if (ok) revalidatePath("/dashboard/communication");
    return { ok };
  } catch (err) {
    console.error("[smsCredits] checkout confirm failed", { ownerId: owner.id, err });
    return { ok: false };
  }
}
