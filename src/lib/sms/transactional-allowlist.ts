import { prisma } from "@/lib/prisma";
import { listOwnerStandSlugs } from "./consent-db";
import {
  isSmsCampaignCronOwnerAllowed,
  isSmsFeatureVisible,
  parseSmsCampaignCronOwnerAllowlist,
} from "./flags";

/**
 * Owner allowlist gate for transactional enqueue, recovery, and processing.
 * When an explicit allowlist is configured, only matching owners pass.
 * When empty (typical empty-cell with SMS_FEATURE_VISIBLE), permit practice work;
 * shared beta must keep SMS_FEATURE_OWNER_ALLOWLIST set and FEATURE_VISIBLE off.
 */
export async function ownerAllowedForTransactionalSms(ownerId: string): Promise<boolean> {
  const allow = parseSmsCampaignCronOwnerAllowlist();
  if (!allow.length) {
    return isSmsFeatureVisible();
  }
  const owner = await prisma.owner.findFirst({
    where: { id: ownerId },
    select: { id: true, contactEmail: true, user: { select: { email: true } } },
  });
  if (!owner) return false;
  const standSlugs = await listOwnerStandSlugs(ownerId);
  return isSmsCampaignCronOwnerAllowed({
    ownerId: owner.id,
    contactEmail: owner.contactEmail,
    userEmail: owner.user?.email,
    standSlugs,
  });
}
