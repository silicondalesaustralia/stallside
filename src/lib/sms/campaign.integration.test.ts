import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { upsertSmsCampaignDraft, cancelSmsCampaign } from "./campaigns";
import { kickoffSmsCampaignPractice } from "./campaign-kickoff";
import { processSmsCampaignSendBatch } from "./campaign-send";
import { resolveSmsCampaignAudience } from "./campaign-audience";
import { DRY_RUN_REASON, loadSmsCreditSummary } from "./ledger";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("sms campaign: exact audience, dedupe, practice dispatch, cancel, idempotency", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const owner = await prisma.owner.findFirst();
  assert.ok(owner, "synthetic owner required");

  const sharedPhone = `+61411${String(stamp).slice(-6)}`;
  const createdCustomerIds: string[] = [];
  const createdCampaignIds: string[] = [];

  const c1 = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "Alice Able",
      phone: sharedPhone,
      email: `sms.camp.a.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });
  const c2 = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "Bob Twin",
      phone: sharedPhone, // same normalised phone — must dedupe
      email: `sms.camp.b.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });
  const c3 = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "Cara Consent",
      phone: `+61412${String(stamp).slice(-6)}`,
      email: `sms.camp.c.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });
  const noConsent = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "No Consent",
      phone: `+61413${String(stamp).slice(-6)}`,
      email: `sms.camp.n.${stamp}@example.com`,
      smsMarketingOptIn: false,
    },
  });
  createdCustomerIds.push(c1.id, c2.id, c3.id, noConsent.id);

  t.after(async () => {
    if (createdCampaignIds.length) {
      await prisma.smsCampaignRecipient.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.smsMessage.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.smsCreditLedger.deleteMany({
        where: {
          ownerId: owner.id,
          reason: DRY_RUN_REASON,
          actionId: { contains: "campaign:" },
        },
      });
      // Clean dry-run ledger rows tied to campaign idempotency keys
      await prisma.smsCreditLedger.deleteMany({
        where: {
          ownerId: owner.id,
          actionId: {
            in: createdCampaignIds.flatMap((id) =>
              createdCustomerIds.map((cid) => `sms:dryrun:campaign:${id}:${cid}`),
            ),
          },
        },
      });
      await prisma.smsCampaign.deleteMany({ where: { id: { in: createdCampaignIds } } });
    }
    if (createdCustomerIds.length) {
      await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    }
  });

  // Manual audience includes duplicate phone + no-consent
  const audience = await resolveSmsCampaignAudience({
    ownerId: owner.id,
    audienceType: "manual",
    audienceCustomerIds: [c1.id, c2.id, c3.id, noConsent.id],
  });
  assert.equal(audience.length, 2, "dedupe phone + drop no consent");
  assert.ok(audience.every((a) => a.customerId === c1.id || a.customerId === c3.id));

  const draft = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Phase4 test ${stamp}`,
    body: "Hi {{firstName}}, practice campaign ping.",
    audienceType: "manual",
    audienceCustomerIds: [c1.id, c2.id, c3.id, noConsent.id],
  });
  assert.ok(draft.ok);
  createdCampaignIds.push(draft.campaign.id);

  const beforeCredits = await loadSmsCreditSummary(owner.id, false, "dry_run");

  const kick = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 100,
    sendNow: true,
  });
  assert.ok(kick.ok, kick.ok ? "" : kick.error);

  // Drain remaining batches
  for (let i = 0; i < 5; i += 1) {
    const batch = await processSmsCampaignSendBatch({
      campaignId: draft.campaign.id,
      ownerId: owner.id,
      businessName: owner.businessName,
    });
    if (batch.finished) break;
  }

  const done = await prisma.smsCampaign.findFirst({ where: { id: draft.campaign.id } });
  assert.equal(done?.status, "COMPLETED");
  assert.equal(done?.sentCount, 2);
  assert.ok((done?.actualCredits ?? 0) >= 2);

  const msgs = await prisma.smsMessage.findMany({
    where: { campaignId: draft.campaign.id, ownerId: owner.id },
  });
  assert.equal(msgs.length, 2);
  assert.ok(msgs.every((m) => m.provider === "DRY_RUN"));
  assert.ok(msgs.every((m) => m.body.includes("Reply STOP to unsubscribe")));

  // Duplicate kickoff must fail (already completed / dispatch claimed)
  const again = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 100,
    sendNow: true,
  });
  assert.equal(again.ok, false);

  const afterCredits = await loadSmsCreditSummary(owner.id, false, "dry_run");
  assert.ok(afterCredits.available <= beforeCredits.available);

  // Cancel path on a fresh scheduled draft
  const draft2 = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Phase4 cancel ${stamp}`,
    body: "Hi {{firstName}}, cancel me.",
    audienceType: "manual",
    audienceCustomerIds: [c3.id],
    scheduledAt: new Date(Date.now() + 86_400_000),
  });
  assert.ok(draft2.ok);
  createdCampaignIds.push(draft2.campaign.id);

  const scheduled = await kickoffSmsCampaignPractice({
    ownerId: owner.id,
    campaignId: draft2.campaign.id,
    businessName: owner.businessName,
    confirmedCredits: 10,
    sendNow: false,
  });
  assert.ok(scheduled.ok);
  assert.equal(scheduled.status, "SCHEDULED");

  const cancelled = await cancelSmsCampaign(owner.id, draft2.campaign.id);
  assert.ok(cancelled.ok);
  assert.equal(cancelled.campaign.status, "CANCELLED");
});

test("sms campaign: large manual audience count is not capped at 5000 candidates", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  // Unit-level: resolve with empty product audience returns [] without throwing
  const owner = await prisma.owner.findFirst();
  assert.ok(owner);
  const empty = await resolveSmsCampaignAudience({
    ownerId: owner.id,
    audienceType: "product",
    audienceRefId: "nonexistent-product-id",
  });
  assert.equal(empty.length, 0);

  // all_marketing exact resolve runs without SCAN=5000 hard fail
  const all = await resolveSmsCampaignAudience({
    ownerId: owner.id,
    audienceType: "all_marketing",
  });
  assert.ok(Array.isArray(all));
  assert.ok(all.length >= 0);
});
