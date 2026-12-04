import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { upsertSmsCampaignDraft, cancelSmsCampaign } from "./campaigns";
import {
  kickoffSmsCampaignPractice,
  recoverSmsCampaignPreparing,
} from "./campaign-kickoff";
import {
  processSmsCampaignSendBatch,
  reconcileSmsCampaignCounters,
} from "./campaign-send";
import { DRY_RUN_REASON } from "./ledger";

const host = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).hostname : "";

test("final: exclusive prep, cancel during snapshot, recovery, reconfirm, message reconcile", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const owner = await prisma.owner.findFirst();
  assert.ok(owner);
  const ids: string[] = [];
  const campaignIds: string[] = [];

  t.after(async () => {
    if (campaignIds.length) {
      await prisma.smsCampaignRecipient.deleteMany({
        where: { campaignId: { in: campaignIds } },
      });
      await prisma.smsMessage.deleteMany({ where: { campaignId: { in: campaignIds } } });
      await prisma.smsCreditLedger.deleteMany({
        where: {
          ownerId: owner.id,
          reason: DRY_RUN_REASON,
          actionId: { contains: "dryrun:campaign:" },
        },
      });
      await prisma.smsCampaign.deleteMany({ where: { id: { in: campaignIds } } });
    }
    if (ids.length) await prisma.customer.deleteMany({ where: { id: { in: ids } } });
  });

  for (let i = 0; i < 5; i += 1) {
    const c = await prisma.customer.create({
      data: {
        ownerId: owner.id,
        name: `Final ${i} Person`,
        phone: `+61434${String(stamp).slice(-5)}${i}`,
        email: `final.${stamp}.${i}@example.com`,
        smsMarketingOptIn: true,
        smsMarketingOptInAt: new Date(),
      },
    });
    ids.push(c.id);
  }

  // --- Concurrent preparation: exactly one lease wins ---
  const draftA = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `ConcPrep ${stamp}`,
    body: "Hi {{firstName}}, concurrent.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 3),
  });
  assert.ok(draftA.ok);
  campaignIds.push(draftA.campaign.id);

  const [a, b] = await Promise.all([
    kickoffSmsCampaignPractice({
      ownerId: owner.id,
      campaignId: draftA.campaign.id,
      businessName: owner.businessName,
      confirmedCredits: 100,
      sendNow: true,
    }),
    kickoffSmsCampaignPractice({
      ownerId: owner.id,
      campaignId: draftA.campaign.id,
      businessName: owner.businessName,
      confirmedCredits: 100,
      sendNow: true,
    }),
  ]);
  const wins = [a, b].filter((r) => r.ok).length;
  const losses = [a, b].filter((r) => !r.ok).length;
  assert.equal(wins, 1, `expected one winner, got ${JSON.stringify([a, b])}`);
  assert.equal(losses, 1);
  const afterConc = await prisma.smsCampaign.findFirst({ where: { id: draftA.campaign.id } });
  assert.ok(["PROCESSING", "COMPLETED"].includes(afterConc!.status));
  assert.ok(afterConc?.snapshotReadyAt);
  assert.ok(afterConc?.dispatchToken || afterConc?.status === "COMPLETED");

  // --- Cancel during PREPARING blocks promotion ---
  const draftB = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `CancelPrep ${stamp}`,
    body: "Hi {{firstName}}, cancel prep.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 2),
  });
  assert.ok(draftB.ok);
  campaignIds.push(draftB.campaign.id);
  const leaseToken = "lease-cancel-test";
  await prisma.smsCampaign.update({
    where: { id: draftB.campaign.id },
    data: {
      status: "PREPARING",
      dispatchToken: leaseToken,
      dispatchStartedAt: new Date(),
      recipientCount: 2,
      estimatedCredits: 2,
      snapshotReadyAt: null,
      approvedAt: null,
      approvedCreditEstimate: null,
      cancelledAt: null,
    },
  });
  await prisma.smsCampaignRecipient.createMany({
    data: ids.slice(0, 2).map((customerId, i) => ({
      campaignId: draftB.campaign.id,
      customerId,
      toE164: `+61434${String(stamp).slice(-5)}${i}`,
      firstName: `Final ${i}`,
      status: "PENDING" as const,
      estimatedSegments: 1,
    })),
  });
  const cancelled = await cancelSmsCampaign(owner.id, draftB.campaign.id);
  assert.ok(cancelled.ok);
  const promote = await prisma.smsCampaign.updateMany({
    where: {
      id: draftB.campaign.id,
      status: "PREPARING",
      dispatchToken: leaseToken,
      cancelledAt: null,
    },
    data: { status: "PROCESSING", snapshotReadyAt: new Date() },
  });
  assert.equal(promote.count, 0, "cancelled campaign must not promote");
  const cancelledRow = await prisma.smsCampaign.findFirst({ where: { id: draftB.campaign.id } });
  assert.equal(cancelledRow?.status, "CANCELLED");

  // --- Recovery never promotes partial prep to PROCESSING; stale → Draft ---
  const draftC = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Recover ${stamp}`,
    body: "Hi {{firstName}}, recover me.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 2),
    scheduledAt: new Date(Date.now() + 86_400_000),
  });
  assert.ok(draftC.ok);
  campaignIds.push(draftC.campaign.id);
  const originalSchedule = draftC.campaign.scheduledAt!;
  await prisma.smsCampaign.update({
    where: { id: draftC.campaign.id },
    data: {
      status: "PREPARING",
      dispatchToken: "stale-lease",
      dispatchStartedAt: new Date(Date.now() - 20 * 60_000),
      recipientCount: 2,
      estimatedCredits: 2,
      // Partial: recipients present but no approval / snapshotReadyAt (interrupted before promote)
      snapshotReadyAt: null,
      approvedAt: null,
      approvedCreditEstimate: null,
      bodyTemplateSnapshot: null,
      businessNameSnapshot: null,
      scheduledAt: originalSchedule,
    },
  });
  await prisma.smsCampaignRecipient.deleteMany({ where: { campaignId: draftC.campaign.id } });
  await prisma.smsCampaignRecipient.createMany({
    data: ids.slice(0, 2).map((customerId, i) => ({
      campaignId: draftC.campaign.id,
      customerId,
      toE164: `+61434${String(stamp).slice(-5)}${i}`,
      firstName: `Final ${i}`,
      status: "PENDING" as const,
      estimatedSegments: 1,
    })),
  });
  const recovered = await recoverSmsCampaignPreparing(10);
  assert.ok(recovered >= 1);
  const afterRecover = await prisma.smsCampaign.findFirst({ where: { id: draftC.campaign.id } });
  assert.equal(afterRecover?.status, "DRAFT");
  assert.equal(afterRecover?.status === "PROCESSING", false);
  // Original schedule preserved on the row for owner review
  assert.ok(afterRecover?.scheduledAt);
  assert.equal(afterRecover?.scheduledAt?.getTime(), originalSchedule.getTime());

  // --- Active PREPARING lease cannot be stolen ---
  const draftD = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `ActiveLease ${stamp}`,
    body: "Hi {{firstName}}, active lease.",
    audienceType: "manual",
    audienceCustomerIds: [ids[0]!],
  });
  assert.ok(draftD.ok);
  campaignIds.push(draftD.campaign.id);
  await prisma.smsCampaign.update({
    where: { id: draftD.campaign.id },
    data: {
      status: "PREPARING",
      dispatchToken: "active-token",
      dispatchStartedAt: new Date(),
      cancelledAt: null,
    },
  });
  const stolen = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draftD.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 10,
    sendNow: true,
  });
  assert.equal(stolen.ok, false);
  const stillActive = await prisma.smsCampaign.findFirst({ where: { id: draftD.campaign.id } });
  assert.equal(stillActive?.status, "PREPARING");
  assert.equal(stillActive?.dispatchToken, "active-token");

  // --- Reconfirm must approve current estimate (cannot bypass with low confirmedCredits) ---
  const draftE = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Reconfirm ${stamp}`,
    body: "Hi {{firstName}}, reconfirm.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 3),
  });
  assert.ok(draftE.ok);
  campaignIds.push(draftE.campaign.id);
  await prisma.smsCampaign.update({
    where: { id: draftE.campaign.id },
    data: { approvedCreditEstimate: 1, estimatedCredits: 1 },
  });
  const bypass = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draftE.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 1,
    sendNow: true,
    reconfirm: true,
  });
  assert.equal(bypass.ok, false);
  assert.equal(bypass.ok === false && bypass.needsReconfirm, true);
  assert.ok((bypass.ok === false && bypass.newEstimate)! >= 3);

  const okReconfirm = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draftE.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: bypass.ok === false ? (bypass.newEstimate ?? 100) : 100,
    sendNow: true,
    reconfirm: true,
  });
  assert.ok(okReconfirm.ok, okReconfirm.ok ? "" : okReconfirm.error);
  const afterRe = await prisma.smsCampaign.findFirst({ where: { id: draftE.campaign.id } });
  assert.ok(afterRe?.approvedCreditEstimate != null);
  assert.ok(afterRe!.approvedCreditEstimate! >= 3);

  // --- Existing practice message recovered before consent skip ---
  const draftF = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Reconcile ${stamp}`,
    body: "Hi {{firstName}}, reconcile.",
    audienceType: "manual",
    audienceCustomerIds: [ids[4]!],
  });
  assert.ok(draftF.ok);
  campaignIds.push(draftF.campaign.id);
  const kickF = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draftF.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 10,
    sendNow: true,
  });
  assert.ok(kickF.ok, kickF.ok ? "" : kickF.error);
  for (let i = 0; i < 3; i += 1) {
    const batch = await processSmsCampaignSendBatch({
      campaignId: draftF.campaign.id,
      ownerId: owner.id,
    });
    if (batch.finished) break;
  }
  const msg = await prisma.smsMessage.findFirst({
    where: { campaignId: draftF.campaign.id, customerId: ids[4]! },
  });
  assert.ok(msg);
  // Reset recipient to SENDING as if interrupted after message create; revoke consent
  await prisma.smsCampaign.update({
    where: { id: draftF.campaign.id },
    data: { status: "PROCESSING", completedAt: null, cancelledAt: null },
  });
  await prisma.smsCampaignRecipient.updateMany({
    where: { campaignId: draftF.campaign.id },
    data: {
      status: "PENDING",
      messageId: null,
      claimToken: null,
      claimedAt: null,
      sentAt: null,
      actualSegments: null,
      skipReason: null,
    },
  });
  await prisma.customer.update({
    where: { id: ids[4]! },
    data: { smsOptedOut: true, smsOptedOutAt: new Date() },
  });
  const recoveredBatch = await processSmsCampaignSendBatch({
    campaignId: draftF.campaign.id,
    ownerId: owner.id,
  });
  assert.ok(recoveredBatch.sent >= 1);
  const recipient = await prisma.smsCampaignRecipient.findFirst({
    where: { campaignId: draftF.campaign.id, customerId: ids[4]! },
  });
  assert.equal(recipient?.status, "SENT");
  assert.equal(recipient?.messageId, msg.id);
  await reconcileSmsCampaignCounters(draftF.campaign.id);
  const counters = await prisma.smsCampaign.findFirst({ where: { id: draftF.campaign.id } });
  assert.equal(counters?.sentCount, 1);
  assert.equal(counters?.actualCredits, msg.segmentCount);
});
