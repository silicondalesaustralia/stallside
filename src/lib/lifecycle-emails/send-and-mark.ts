import { prisma } from "@/lib/prisma";
import { COUNTED_STATUSES } from "@/lib/order-metrics";
import {
  sendCancellationFeedback,
  sendFirstTenOrdersEmail,
} from "@/lib/lifecycle-emails";
import { APP_NAME } from "@/lib/constants";
import { isUndeliverableEmail } from "@/lib/undeliverable-email";
import { sendFreeJourneyWelcome, startProJourneyById } from "./journeys/start";

function recipientEmail(owner: {
  contactEmail: string;
  user?: { email: string | null } | null;
}): string | null {
  const email = (owner.user?.email || owner.contactEmail || "").trim();
  if (!email.includes("@") || isUndeliverableEmail(email)) return null;
  return email;
}

export async function sendAndMarkTrialWelcome(ownerId: string) {
  try {
    await sendFreeJourneyWelcome(ownerId);
  } catch (error) {
    console.error(`[${APP_NAME}] journey welcome failed`, ownerId, error);
  }
}

/** Pro welcome after paid subscribe (cardWelcomeSentAt). */
export async function sendAndMarkCardWelcome(ownerId: string) {
  try {
    await startProJourneyById(ownerId);
  } catch (error) {
    console.error(`[${APP_NAME}] Pro journey start failed`, ownerId, error);
  }
}

/** Cancel-at-period-end feedback (skipped for lifetime). */
export async function sendAndMarkCancelFeedback(ownerId: string) {
  const owner = await prisma.owner.findUnique({
    where: { id: ownerId },
    include: { user: { select: { email: true, name: true } } },
  });
  if (!owner || owner.deletedAt || owner.cancelFeedbackSentAt) return;
  if (owner.lifetimeAccess) return;
  const to = recipientEmail(owner);
  if (!to) return;

  try {
    await sendCancellationFeedback({
      to,
      name: owner.user?.name || owner.businessName,
    });
    await prisma.owner.update({
      where: { id: ownerId },
      data: { cancelFeedbackSentAt: new Date() },
    });
  } catch (error) {
    console.error(`[${APP_NAME}] cancel feedback email failed`, ownerId, error);
  }
}

export async function maybeSendFirstTenOrdersEmail(ownerId: string) {
  const owner = await prisma.owner.findUnique({
    where: { id: ownerId },
    include: { user: { select: { email: true, name: true } } },
  });
  if (!owner || owner.deletedAt || owner.firstTenOrdersEmailSentAt) return;

  const count = await prisma.order.count({
    where: { ownerId, paymentStatus: { in: COUNTED_STATUSES } },
  });
  if (count < 10) return;

  const to = recipientEmail(owner);
  if (!to) return;

  try {
    await sendFirstTenOrdersEmail({
      to,
      name: owner.user?.name || owner.businessName,
    });
    await prisma.owner.update({
      where: { id: ownerId },
      data: { firstTenOrdersEmailSentAt: new Date() },
    });
  } catch (error) {
    console.error(`[${APP_NAME}] 10-order email failed`, ownerId, error);
  }
}
