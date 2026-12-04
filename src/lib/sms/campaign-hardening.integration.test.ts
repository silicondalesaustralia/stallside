import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { upsertSmsCampaignDraft } from "./campaigns";
import { kickoffSmsCampaignPractice } from "./campaign-kickoff";
import {
  processSmsCampaignSendBatch,
  reconcileSmsCampaignCounters,
} from "./campaign-send";
import { DRY_RUN_REASON } from "./ledger";
import { isSmsCampaignCronEnabled } from "./flags";

const host = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).hostname : "";

test("hardening: snapshot incomplete cannot process; exclusive claims; cancel; reconfirm", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  assert.equal(isSmsCampaignCronEnabled(), false, "cron flag default OFF");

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

  for (let i = 0; i < 4; i += 1) {
    const c = await prisma.customer.create({
      data: {
        ownerId: owner.id,
        name: `Hard ${i} Name`,
        phone: `+61433${String(stamp).slice(-5)}${i}`,
        email: `hard.${stamp}.${i}@example.com`,
        smsMarketingOptIn: true,
        smsMarketingOptInAt: new Date(),
      },
    });
    ids.push(c.id);
  }

  // --- Incomplete snapshot: PROCESSING without snapshotReadyAt must not send ---
  const draft0 = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `NoSnap ${stamp}`,
    body: "Hi {{firstName}}, snap test.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 2),
  });
  assert.ok(draft0.ok);
  campaignIds.push(draft0.campaign.id);
  await prisma.smsCampaign.update({
    where: { id: draft0.campaign.id },
    data: {
      status: "PROCESSING",
      dispatchToken: "force",
      practiceMode: true,
      snapshotReadyAt: null,
      bodyTemplateSnapshot: "Hi {{firstName}}",
      businessNameSnapshot: owner.businessName,
      approvedCreditEstimate: 10,
    },
  });
  const blocked = await processSmsCampaignSendBatch({
    campaignId: draft0.campaign.id,
    ownerId: owner.id,
  });
  assert.equal(blocked.processed, 0);

  // --- Full kickoff with snapshot ---
  const draft = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Hard ${stamp}`,
    body: "Hi {{firstName}}, practice ping.",
    audienceType: "manual",
    audienceCustomerIds: ids,
  });
  assert.ok(draft.ok);
  campaignIds.push(draft.campaign.id);

  const kick = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 100,
    sendNow: true,
  });
  assert.ok(kick.ok, kick.ok ? "" : kick.error);

  const afterKick = await prisma.smsCampaign.findFirst({ where: { id: draft.campaign.id } });
  assert.ok(afterKick?.snapshotReadyAt);
  assert.ok(afterKick?.bodyTemplateSnapshot);
  assert.ok(afterKick?.businessNameSnapshot);
  assert.ok(["PROCESSING", "COMPLETED"].includes(afterKick!.status));

  const recipients = await prisma.smsCampaignRecipient.findMany({
    where: { campaignId: draft.campaign.id },
  });
  assert.equal(recipients.length, 4);
  assert.ok(recipients.every((r) => r.firstName));

  // Drain
  for (let i = 0; i < 5; i += 1) {
    const b = await processSmsCampaignSendBatch({
      campaignId: draft.campaign.id,
      ownerId: owner.id,
      businessName: owner.businessName,
    });
    if (b.finished) break;
  }
  await reconcileSmsCampaignCounters(draft.campaign.id);
  const done = await prisma.smsCampaign.findFirst({ where: { id: draft.campaign.id } });
  assert.equal(done?.status, "COMPLETED");
  assert.equal(done?.sentCount, 4);
  const msgs = await prisma.smsMessage.findMany({
    where: { campaignId: draft.campaign.id },
  });
  assert.equal(msgs.length, 4);
  // Snapshotted personalisation present
  assert.ok(msgs.every((m) => /Hi Hard/.test(m.body)));

  // Concurrent batch on completed → no-op
  const [x, y] = await Promise.all([
    processSmsCampaignSendBatch({ campaignId: draft.campaign.id, ownerId: owner.id }),
    processSmsCampaignSendBatch({ campaignId: draft.campaign.id, ownerId: owner.id }),
  ]);
  assert.equal(x.processed + y.processed, 0);

  // --- Scheduled approval preserved; raised estimate needs reconfirm ---
  const draft2 = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Sched ${stamp}`,
    body: "Hi {{firstName}}, later.",
    audienceType: "manual",
    audienceCustomerIds: [ids[0]!],
    scheduledAt: new Date(Date.now() + 86_400_000),
  });
  assert.ok(draft2.ok);
  campaignIds.push(draft2.campaign.id);
  const sched = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft2.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 5,
    sendNow: false,
  });
  assert.ok(sched.ok);
  assert.equal(sched.status, "SCHEDULED");
  const approved = await prisma.smsCampaign.findFirst({ where: { id: draft2.campaign.id } });
  assert.ok(approved?.approvedCreditEstimate != null);
  assert.ok(approved?.snapshotReadyAt);
  const ceiling = approved!.approvedCreditEstimate!;

  // Force estimate higher by lowering ceiling artificially then trying dispatch
  await prisma.smsCampaign.update({
    where: { id: draft2.campaign.id },
    data: {
      approvedCreditEstimate: 0,
      scheduledAt: new Date(Date.now() - 1000),
    },
  });
  const blockedSched = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft2.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: ceiling,
    sendNow: true,
  });
  assert.equal(blockedSched.ok, false);
  assert.equal(blockedSched.ok === false && blockedSched.needsReconfirm, true);
  const still = await prisma.smsCampaign.findFirst({ where: { id: draft2.campaign.id } });
  // Approval ceiling not auto-raised without reconfirm
  assert.equal(still?.approvedCreditEstimate, 0);
  assert.equal(still?.reconfirmRequired, true);

  // --- Cancel during PROCESSING ---
  const draft3 = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Cancel ${stamp}`,
    body: "Hi {{firstName}}, cancel me.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 3),
  });
  assert.ok(draft3.ok);
  campaignIds.push(draft3.campaign.id);
  // Prepare into PROCESSING with PENDING left
  await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft3.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 100,
    sendNow: true,
  });
  // Force remaining pending if completed too fast
  await prisma.smsCampaign.updateMany({
    where: { id: draft3.campaign.id },
    data: { status: "PROCESSING", completedAt: null, cancelledAt: null },
  });
  await prisma.smsCampaignRecipient.updateMany({
    where: { campaignId: draft3.campaign.id, status: "SENT" },
    data: { status: "PENDING", messageId: null, claimToken: null },
  });
  const { cancelSmsCampaign } = await import("./campaigns");
  const cancelled = await cancelSmsCampaign(owner.id, draft3.campaign.id);
  assert.ok(cancelled.ok);
  const pendingLeft = await prisma.smsCampaignRecipient.count({
    where: { campaignId: draft3.campaign.id, status: { in: ["PENDING", "SENDING"] } },
  });
  assert.equal(pendingLeft, 0);

  // Consent change after approval → skip
  const draft4 = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Consent ${stamp}`,
    body: "Hi {{firstName}}, consent.",
    audienceType: "manual",
    audienceCustomerIds: [ids[1]!],
    scheduledAt: new Date(Date.now() + 86_400_000),
  });
  assert.ok(draft4.ok);
  campaignIds.push(draft4.campaign.id);
  const schedConsent = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft4.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 10,
    sendNow: false,
  });
  assert.ok(schedConsent.ok, schedConsent.ok ? "" : schedConsent.error);
  assert.equal(schedConsent.status, "SCHEDULED");
  await prisma.customer.update({
    where: { id: ids[1]! },
    data: { smsOptedOut: true, smsOptedOutAt: new Date() },
  });
  await prisma.smsCampaign.update({
    where: { id: draft4.campaign.id },
    data: {
      scheduledAt: new Date(Date.now() - 1000),
      // Ensure ceiling still covers snapshotted recipient segments
      approvedCreditEstimate: 10,
      reconfirmRequired: false,
    },
  });
  const due = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft4.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 10,
    sendNow: true,
  });
  assert.ok(due.ok, due.ok ? "" : due.error);
  for (let i = 0; i < 3; i += 1) {
    const b = await processSmsCampaignSendBatch({
      campaignId: draft4.campaign.id,
      ownerId: owner.id,
    });
    if (b.finished) break;
  }
  const skipped = await prisma.smsCampaignRecipient.findFirst({
    where: { campaignId: draft4.campaign.id },
  });
  assert.equal(skipped?.status, "SKIPPED");
  assert.equal(skipped?.skipReason, "opted_out");
});
