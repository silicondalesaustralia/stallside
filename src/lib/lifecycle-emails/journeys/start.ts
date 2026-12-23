import { prisma } from "@/lib/prisma";
import { recipient } from "@/lib/lifecycle-emails/cron-helpers";
import { FREE_WELCOME_KEY, PRO_WELCOME_KEY, journeyEmail } from "./catalog";
import { JOURNEY_OWNER_SELECT, deliverJourneyEmail, type JourneyOwner } from "./send";

async function loadOwner(ownerId: string) {
  return prisma.owner.findUnique({
    where: { id: ownerId },
    select: {
      ...JOURNEY_OWNER_SELECT,
      deletedAt: true,
      trialWelcomeSentAt: true,
      proOnboardingStartedAt: true,
      lifecycleEmailsOptOutAt: true,
      _count: { select: { products: true } },
    },
  });
}

async function markTrialWelcome(ownerId: string) {
  await prisma.owner.update({
    where: { id: ownerId },
    data: { trialWelcomeSentAt: new Date() },
  });
}

/**
 * Free journey Day 0 welcome. Always handled here so signup never falls back
 * to the retired lifecycle_welcome email.
 */
export async function sendFreeJourneyWelcome(ownerId: string): Promise<boolean> {
  const owner = await loadOwner(ownerId);
  if (!owner || owner.deletedAt) return true;
  if (owner.trialWelcomeSentAt) return true;
  if (owner.lifecycleEmailsOptOutAt || !recipient(owner) || owner._count.products > 0) {
    await markTrialWelcome(ownerId);
    return true;
  }
  const email = journeyEmail(FREE_WELCOME_KEY);
  if (!email) throw new Error(`Missing journey email ${FREE_WELCOME_KEY}`);
  const result = await deliverJourneyEmail(owner, email, null);
  if (result !== "failed") await markTrialWelcome(ownerId);
  return true;
}

/** Anchors the Pro journey (Day 0 = now) and sends the Pro welcome, once per owner. */
export async function startProOnboarding(owner: JourneyOwner, now = new Date()): Promise<void> {
  const claimed = await prisma.owner.updateMany({
    where: { id: owner.id, proOnboardingStartedAt: null },
    data: { proOnboardingStartedAt: now },
  });
  if (claimed.count === 0) return;
  const email = journeyEmail(PRO_WELCOME_KEY);
  if (!email) throw new Error(`Missing journey email ${PRO_WELCOME_KEY}`);
  const result = await deliverJourneyEmail(owner, email, null);
  if (result !== "failed") {
    await prisma.owner.updateMany({
      where: { id: owner.id, cardWelcomeSentAt: null },
      data: { cardWelcomeSentAt: now },
    });
  }
}

/** Pro journey start for upgrade hooks. Always handled so the legacy Pro welcome stays retired. */
export async function startProJourneyById(ownerId: string): Promise<boolean> {
  const owner = await loadOwner(ownerId);
  if (!owner || owner.deletedAt || owner.lifecycleEmailsOptOutAt) return true;
  if (!recipient(owner)) return true;
  if (!owner.proOnboardingStartedAt) await startProOnboarding(owner);
  return true;
}
