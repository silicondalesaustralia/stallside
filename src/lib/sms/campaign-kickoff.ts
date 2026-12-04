import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { estimateSmsCampaignCredits } from "./campaign-audience";
import { isSmsSendingEnabled } from "./flags";

export const SMS_CAMPAIGN_BATCH = 25;
const STALE_PREPARING_MS = 15 * 60_000;

type KickoffResult =
  | { ok: true; status: string }
  | { ok: false; error: string; needsReconfirm?: boolean; newEstimate?: number };

type EstimateResult = Awaited<ReturnType<typeof estimateSmsCampaignCredits>>;

function hasValidApproval(row: {
  approvedAt: Date | null;
  approvedCreditEstimate: number | null;
  bodyTemplateSnapshot: string | null;
  businessNameSnapshot: string | null;
  snapshotReadyAt: Date | null;
}): boolean {
  return (
    Boolean(row.approvedAt) &&
    row.approvedCreditEstimate != null &&
    Boolean(row.bodyTemplateSnapshot) &&
    Boolean(row.businessNameSnapshot) &&
    Boolean(row.snapshotReadyAt)
  );
}

async function assertPreparationOwnership(
  campaignId: string,
  ownerId: string,
  dispatchToken: string,
): Promise<boolean> {
  const row = await prisma.smsCampaign.findFirst({
    where: {
      id: campaignId,
      ownerId,
      status: "PREPARING",
      dispatchToken,
      cancelledAt: null,
    },
    select: { id: true },
  });
  return Boolean(row);
}

async function insertRecipientSnapshot(
  campaignId: string,
  ownerId: string,
  dispatchToken: string,
  estimate: EstimateResult,
): Promise<{ ok: true; inserted: number } | { ok: false; error: string }> {
  if (!(await assertPreparationOwnership(campaignId, ownerId, dispatchToken))) {
    return { ok: false, error: "Preparation ownership lost before snapshot." };
  }

  await prisma.smsCampaignRecipient.deleteMany({ where: { campaignId } });

  if (!(await assertPreparationOwnership(campaignId, ownerId, dispatchToken))) {
    return { ok: false, error: "Preparation cancelled during snapshot reset." };
  }

  const rows = estimate.recipients.map((r) => ({
    campaignId,
    customerId: r.customerId,
    toE164: r.toE164,
    firstName: r.firstName,
    status: "PENDING" as const,
    estimatedSegments: estimate.perRecipientSegments.get(r.customerId) ?? 1,
  }));
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 200) {
    if (!(await assertPreparationOwnership(campaignId, ownerId, dispatchToken))) {
      return { ok: false, error: "Preparation cancelled during snapshot insert." };
    }
    const chunk = rows.slice(i, i + 200);
    const result = await prisma.smsCampaignRecipient.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    inserted += result.count;
  }
  return { ok: true, inserted };
}

/**
 * Claim exclusive PREPARING ownership.
 * - Fresh claim: DRAFT/SCHEDULED with null dispatchToken
 * - Reclaim: only PREPARING with a verified stale lease (dispatchStartedAt older than threshold)
 * Never steals an active preparation lease.
 */
async function claimPreparationLease(input: {
  campaignId: string;
  ownerId: string;
  estimate: EstimateResult;
}): Promise<{ ok: true; dispatchToken: string } | { ok: false; error: string }> {
  const dispatchToken = randomUUID();
  const preparingData = {
    status: "PREPARING" as const,
    dispatchToken,
    dispatchStartedAt: new Date(),
    estimatedCredits: input.estimate.estimatedCredits,
    recipientCount: input.estimate.recipientCount,
    snapshotReadyAt: null as Date | null,
    reconfirmRequired: false,
    // Clear prior approval until snapshot promotion succeeds — prevents partial-approved recovery.
    approvedAt: null as Date | null,
    approvedCreditEstimate: null as number | null,
    bodyTemplateSnapshot: null as string | null,
    businessNameSnapshot: null as string | null,
  };

  const fresh = await prisma.smsCampaign.updateMany({
    where: {
      id: input.campaignId,
      ownerId: input.ownerId,
      status: { in: ["DRAFT", "SCHEDULED"] },
      dispatchToken: null,
      cancelledAt: null,
    },
    data: preparingData,
  });
  if (fresh.count === 1) return { ok: true, dispatchToken };

  const staleBefore = new Date(Date.now() - STALE_PREPARING_MS);
  const reclaimed = await prisma.smsCampaign.updateMany({
    where: {
      id: input.campaignId,
      ownerId: input.ownerId,
      status: "PREPARING",
      cancelledAt: null,
      OR: [{ dispatchStartedAt: null }, { dispatchStartedAt: { lt: staleBefore } }],
    },
    data: preparingData,
  });
  if (reclaimed.count === 1) return { ok: true, dispatchToken };

  return { ok: false, error: "This campaign is already preparing or was claimed." };
}

/**
 * Approve + immutable snapshot, then SCHEDULED or PROCESSING.
 * Never dispatches until snapshotReadyAt is set. Never connects to live Twilio.
 */
export async function kickoffSmsCampaignPractice(input: {
  ownerId: string;
  campaignId: string;
  businessName: string;
  confirmedCredits: number;
  sendNow?: boolean;
  /** Explicit reconfirmation of a raised estimate (must still confirm the current estimate). */
  reconfirm?: boolean;
}): Promise<KickoffResult> {
  void isSmsSendingEnabled();

  const campaign = await prisma.smsCampaign.findFirst({
    where: { id: input.campaignId, ownerId: input.ownerId },
  });
  if (!campaign) return { ok: false, error: "Campaign not found." };
  if (!campaign.practiceMode) {
    return { ok: false, error: "Live SMS campaigns aren’t enabled yet." };
  }
  if (campaign.cancelledAt || campaign.status === "CANCELLED") {
    return { ok: false, error: "This campaign was cancelled." };
  }
  if (
    campaign.status !== "DRAFT" &&
    campaign.status !== "SCHEDULED" &&
    campaign.status !== "PREPARING"
  ) {
    return { ok: false, error: "This campaign can’t be started in its current state." };
  }
  if (!campaign.body.trim()) return { ok: false, error: "Write a message first." };

  const isApprovedScheduled =
    campaign.status === "SCHEDULED" && hasValidApproval(campaign);

  // Explicit sendNow wins; otherwise due schedules auto-run; null schedule ⇒ send now only when not forced false.
  const sendNow =
    input.sendNow === true
      ? true
      : input.sendNow === false
        ? false
        : !campaign.scheduledAt || campaign.scheduledAt <= new Date();

  // Already approved + scheduled for later — leave frozen snapshot alone.
  if (isApprovedScheduled && !sendNow) {
    return { ok: true, status: "SCHEDULED" };
  }

  // Due scheduled with approval: promote using frozen snapshot (no audience rebuild).
  if (isApprovedScheduled && sendNow) {
    if (campaign.reconfirmRequired && !input.reconfirm) {
      return {
        ok: false,
        error: "This scheduled campaign needs reconfirmation before it can run.",
        needsReconfirm: true,
        newEstimate: campaign.estimatedCredits,
      };
    }

    const estimate = await estimateSmsCampaignCredits({
      ownerId: input.ownerId,
      bodyTemplate: campaign.bodyTemplateSnapshot!,
      businessName: campaign.businessNameSnapshot!,
      audienceType: campaign.audienceType,
      audienceRefId: campaign.audienceRefId,
      audienceCustomerIds: campaign.audienceCustomerIds,
    });

    // Reconfirm must approve the *current* estimate — never bypass the check.
    if (estimate.estimatedCredits > (campaign.approvedCreditEstimate ?? 0)) {
      await prisma.smsCampaign.update({
        where: { id: campaign.id },
        data: {
          estimatedCredits: estimate.estimatedCredits,
          reconfirmRequired: true,
        },
      });
      if (!input.reconfirm || input.confirmedCredits < estimate.estimatedCredits) {
        return {
          ok: false,
          error: `Credit estimate rose to ${estimate.estimatedCredits} (approved ${campaign.approvedCreditEstimate}). Reconfirm ${estimate.estimatedCredits} credits to continue.`,
          needsReconfirm: true,
          newEstimate: estimate.estimatedCredits,
        };
      }
      await prisma.smsCampaign.update({
        where: { id: campaign.id },
        data: {
          approvedCreditEstimate: estimate.estimatedCredits,
          reconfirmRequired: false,
        },
      });
    } else if (input.confirmedCredits < estimate.estimatedCredits) {
      return {
        ok: false,
        error: `Confirm ${estimate.estimatedCredits} practice credits to continue.`,
        needsReconfirm: true,
        newEstimate: estimate.estimatedCredits,
      };
    }

    const dispatchToken = randomUUID();
    const claimed = await prisma.smsCampaign.updateMany({
      where: {
        id: campaign.id,
        ownerId: input.ownerId,
        status: "SCHEDULED",
        snapshotReadyAt: { not: null },
        dispatchToken: null,
        cancelledAt: null,
        reconfirmRequired: false,
      },
      data: {
        status: "PROCESSING",
        dispatchToken,
        dispatchStartedAt: new Date(),
      },
    });
    if (claimed.count !== 1) {
      return { ok: false, error: "This campaign is already processing or was claimed." };
    }

    const { processSmsCampaignSendBatch } = await import("./campaign-send");
    for (let i = 0; i < 8; i += 1) {
      const result = await processSmsCampaignSendBatch({
        campaignId: campaign.id,
        ownerId: input.ownerId,
        businessName: campaign.businessNameSnapshot!,
      });
      if (!result.processed || result.finished) break;
    }
    revalidateSmsCampaignPaths(campaign.id);
    const fresh = await prisma.smsCampaign.findFirst({
      where: { id: campaign.id },
      select: { status: true },
    });
    return { ok: true, status: fresh?.status ?? "PROCESSING" };
  }

  if (campaign.status === "SCHEDULED" && sendNow && !isApprovedScheduled) {
    return { ok: false, error: "Scheduled campaign has no valid approval snapshot." };
  }

  // Active PREPARING with a fresh lease cannot be restarted by another request.
  if (campaign.status === "PREPARING") {
    const started = campaign.dispatchStartedAt?.getTime() ?? 0;
    if (Date.now() - started <= STALE_PREPARING_MS) {
      return { ok: false, error: "This campaign is already preparing." };
    }
  }

  const bodyForEstimate = campaign.body;
  const businessForEstimate = input.businessName;
  // Preserve original schedule wall-clock for recovery / schedule promotion.
  const preservedScheduledAt = campaign.scheduledAt;

  const estimate = await estimateSmsCampaignCredits({
    ownerId: input.ownerId,
    bodyTemplate: bodyForEstimate,
    businessName: businessForEstimate,
    audienceType: campaign.audienceType,
    audienceRefId: campaign.audienceRefId,
    audienceCustomerIds: campaign.audienceCustomerIds,
  });

  if (estimate.recipientCount === 0) {
    return { ok: false, error: "No eligible marketing recipients for this audience." };
  }

  // Explicit reconfirmation must approve the current estimate (never bypass).
  if (input.confirmedCredits < estimate.estimatedCredits) {
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        reconfirmRequired: true,
      },
    });
    return {
      ok: false,
      error: `Confirm ${estimate.estimatedCredits} practice credits to continue.`,
      needsReconfirm: true,
      newEstimate: estimate.estimatedCredits,
    };
  }

  const existingApproval = campaign.approvedCreditEstimate;
  if (
    existingApproval != null &&
    estimate.estimatedCredits > existingApproval &&
    !input.reconfirm
  ) {
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        reconfirmRequired: true,
      },
    });
    return {
      ok: false,
      error: `Credit estimate rose to ${estimate.estimatedCredits} (approved ${existingApproval}). Reconfirm to continue.`,
      needsReconfirm: true,
      newEstimate: estimate.estimatedCredits,
    };
  }

  // Ceiling is always the currently confirmed estimate.
  const creditCeiling = estimate.estimatedCredits;

  const lease = await claimPreparationLease({
    campaignId: campaign.id,
    ownerId: input.ownerId,
    estimate,
  });
  if (!lease.ok) return lease;
  const { dispatchToken } = lease;

  try {
    const snap = await insertRecipientSnapshot(
      campaign.id,
      input.ownerId,
      dispatchToken,
      estimate,
    );
    if (!snap.ok) return snap;

    const expected = estimate.recipientCount;
    if (snap.inserted < expected) {
      await returnPreparingToDraft(campaign.id, dispatchToken);
      return {
        ok: false,
        error: `Snapshot incomplete (${snap.inserted}/${expected}). Returned to draft for review.`,
      };
    }

    const counted = await prisma.smsCampaignRecipient.count({
      where: { campaignId: campaign.id },
    });
    if (counted !== expected) {
      await returnPreparingToDraft(campaign.id, dispatchToken);
      return {
        ok: false,
        error: `Snapshot verify failed (${counted}/${expected}). Returned to draft for review.`,
      };
    }

    if (!sendNow) {
      const promoted = await prisma.smsCampaign.updateMany({
        where: {
          id: campaign.id,
          status: "PREPARING",
          dispatchToken,
          cancelledAt: null,
        },
        data: {
          status: "SCHEDULED",
          scheduledAt: preservedScheduledAt,
          approvedAt: new Date(),
          approvedCreditEstimate: creditCeiling,
          estimatedCredits: estimate.estimatedCredits,
          recipientCount: estimate.recipientCount,
          bodyTemplateSnapshot: bodyForEstimate,
          businessNameSnapshot: businessForEstimate,
          snapshotReadyAt: new Date(),
          dispatchToken: null,
          dispatchStartedAt: null,
          reconfirmRequired: false,
          sentCount: 0,
          failedCount: 0,
          skippedCount: 0,
          actualCredits: 0,
        },
      });
      if (promoted.count !== 1) {
        return { ok: false, error: "Could not schedule prepared campaign (cancelled or ownership lost)." };
      }
      revalidateSmsCampaignPaths(campaign.id);
      return { ok: true, status: "SCHEDULED" };
    }

    const promoted = await prisma.smsCampaign.updateMany({
      where: {
        id: campaign.id,
        status: "PREPARING",
        dispatchToken,
        cancelledAt: null,
      },
      data: {
        status: "PROCESSING",
        approvedAt: new Date(),
        approvedCreditEstimate: creditCeiling,
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        bodyTemplateSnapshot: bodyForEstimate,
        businessNameSnapshot: businessForEstimate,
        snapshotReadyAt: new Date(),
        sentCount: 0,
        failedCount: 0,
        skippedCount: 0,
        actualCredits: 0,
        reconfirmRequired: false,
      },
    });
    if (promoted.count !== 1) {
      return { ok: false, error: "Could not promote prepared campaign (cancelled or ownership lost)." };
    }
  } catch (err) {
    console.error("[sms-campaign] preparation failed", campaign.id, err);
    await returnPreparingToDraft(campaign.id, dispatchToken);
    return { ok: false, error: "Campaign preparation failed. Returned to draft for review." };
  }

  const { processSmsCampaignSendBatch } = await import("./campaign-send");
  for (let i = 0; i < 8; i += 1) {
    const result = await processSmsCampaignSendBatch({
      campaignId: campaign.id,
      ownerId: input.ownerId,
      businessName: businessForEstimate,
    });
    if (!result.processed || result.finished) break;
  }

  revalidateSmsCampaignPaths(campaign.id);
  const fresh = await prisma.smsCampaign.findFirst({
    where: { id: campaign.id },
    select: { status: true },
  });
  return { ok: true, status: fresh?.status ?? "PROCESSING" };
}

async function returnPreparingToDraft(campaignId: string, dispatchToken: string) {
  await prisma.smsCampaign.updateMany({
    where: { id: campaignId, status: "PREPARING", dispatchToken, cancelledAt: null },
    data: {
      status: "DRAFT",
      dispatchToken: null,
      dispatchStartedAt: null,
      snapshotReadyAt: null,
      approvedAt: null,
      approvedCreditEstimate: null,
      bodyTemplateSnapshot: null,
      businessNameSnapshot: null,
      reconfirmRequired: false,
    },
  });
}

export async function processScheduledSmsCampaigns(
  limit = 5,
  opts?: {
    businessNameResolver?: (ownerId: string) => Promise<string>;
    ownerAllowed?: (ownerId: string) => Promise<boolean>;
  },
): Promise<number> {
  const due = await prisma.smsCampaign.findMany({
    where: {
      status: "SCHEDULED",
      practiceMode: true,
      scheduledAt: { lte: new Date() },
      hiddenAt: null,
      cancelledAt: null,
      reconfirmRequired: false,
      approvedAt: { not: null },
      approvedCreditEstimate: { not: null },
      bodyTemplateSnapshot: { not: null },
      businessNameSnapshot: { not: null },
      snapshotReadyAt: { not: null },
    },
    orderBy: { scheduledAt: "asc" },
    take: Math.max(limit * 3, limit),
    select: {
      id: true,
      ownerId: true,
      approvedCreditEstimate: true,
      businessNameSnapshot: true,
    },
  });

  let started = 0;
  for (const row of due) {
    if (started >= limit) break;
    if (opts?.ownerAllowed && !(await opts.ownerAllowed(row.ownerId))) continue;
    if (row.approvedCreditEstimate == null) continue;
    const businessName = row.businessNameSnapshot ?? "Vendl";
    const result = await kickoffSmsCampaignPractice({
      ownerId: row.ownerId,
      campaignId: row.id,
      businessName,
      confirmedCredits: row.approvedCreditEstimate,
      sendNow: true,
    });
    if (result.ok) started += 1;
    else console.warn("[sms-campaign] scheduled kickoff skipped", row.id, result.error);
  }
  return started;
}

/**
 * Recover stuck PREPARING campaigns.
 * Never promotes to PROCESSING. Never auto-dispatches.
 * - Complete immutable snapshot + valid approval + scheduledAt → restore SCHEDULED (preserve time)
 * - Otherwise → DRAFT for explicit review
 */
export async function recoverSmsCampaignPreparing(
  limit = 5,
  opts?: { ownerAllowed?: (ownerId: string) => Promise<boolean> },
): Promise<number> {
  const stuck = await prisma.smsCampaign.findMany({
    where: { status: "PREPARING", practiceMode: true, cancelledAt: null },
    orderBy: { dispatchStartedAt: "asc" },
    take: Math.max(limit * 3, limit),
  });
  let n = 0;
  for (const row of stuck) {
    if (n >= limit) break;
    if (opts?.ownerAllowed && !(await opts.ownerAllowed(row.ownerId))) continue;

    const started = row.dispatchStartedAt?.getTime() ?? 0;
    const isStale = Date.now() - started > STALE_PREPARING_MS;

    const recipientCount = await prisma.smsCampaignRecipient.count({
      where: { campaignId: row.id },
    });
    const snapshotComplete =
      row.recipientCount > 0 &&
      recipientCount === row.recipientCount &&
      Boolean(row.bodyTemplateSnapshot) &&
      Boolean(row.businessNameSnapshot) &&
      row.approvedCreditEstimate != null &&
      Boolean(row.approvedAt) &&
      Boolean(row.snapshotReadyAt);

    // Incomplete / partial / non-stale without full approval → only act when stale; then Draft.
    if (!snapshotComplete) {
      if (!isStale) continue;
      await prisma.smsCampaign.updateMany({
        where: { id: row.id, status: "PREPARING", cancelledAt: null },
        data: {
          status: "DRAFT",
          dispatchToken: null,
          dispatchStartedAt: null,
          snapshotReadyAt: null,
          approvedAt: null,
          approvedCreditEstimate: null,
          bodyTemplateSnapshot: null,
          businessNameSnapshot: null,
          reconfirmRequired: false,
        },
      });
      n += 1;
      continue;
    }

    // Complete approved snapshot that was meant to schedule — restore SCHEDULED, never PROCESSING.
    if (row.scheduledAt) {
      const restored = await prisma.smsCampaign.updateMany({
        where: {
          id: row.id,
          status: "PREPARING",
          cancelledAt: null,
          snapshotReadyAt: { not: null },
          approvedAt: { not: null },
          approvedCreditEstimate: { not: null },
          bodyTemplateSnapshot: { not: null },
          businessNameSnapshot: { not: null },
        },
        data: {
          status: "SCHEDULED",
          // Preserve original scheduled execution time (do not rewrite scheduledAt).
          dispatchToken: null,
          dispatchStartedAt: null,
          reconfirmRequired: false,
        },
      });
      if (restored.count === 1) n += 1;
      continue;
    }

    // Complete send-now prep stuck without promotion — return to Draft for explicit review (never auto-dispatch).
    if (isStale) {
      await prisma.smsCampaign.updateMany({
        where: { id: row.id, status: "PREPARING", cancelledAt: null },
        data: {
          status: "DRAFT",
          dispatchToken: null,
          dispatchStartedAt: null,
          // Keep snapshots so owner can review, but clear approval readiness for re-kickoff path.
          snapshotReadyAt: null,
          approvedAt: null,
          approvedCreditEstimate: null,
          reconfirmRequired: false,
        },
      });
      n += 1;
    }
  }
  return n;
}

function revalidateSmsCampaignPaths(campaignId: string) {
  try {
    revalidatePath("/dashboard/communication");
    revalidatePath(`/dashboard/communication/sms-campaigns/${campaignId}`);
  } catch {
    // Outside Next request (tests) — skip.
  }
}
