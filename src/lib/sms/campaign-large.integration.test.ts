import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { resolveSmsCampaignAudience } from "./campaign-audience";
import { kickoffSmsCampaignPractice } from "./campaign-kickoff";
import { upsertSmsCampaignDraft } from "./campaigns";

const host = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).hostname : "";

test("sms campaign: >5000 eligible exact count + concurrent kickoff guard", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const owner = await prisma.owner.findFirst();
  assert.ok(owner);

  const TOTAL = 5100;
  const ids: string[] = [];
  const campaignIds: string[] = [];

  t.after(async () => {
    if (campaignIds.length) {
      await prisma.smsCampaignRecipient.deleteMany({
        where: { campaignId: { in: campaignIds } },
      });
      await prisma.smsMessage.deleteMany({ where: { campaignId: { in: campaignIds } } });
      await prisma.smsCampaign.deleteMany({ where: { id: { in: campaignIds } } });
    }
    for (let i = 0; i < ids.length; i += 500) {
      await prisma.customer.deleteMany({ where: { id: { in: ids.slice(i, i + 500) } } });
    }
  });

  for (let i = 0; i < TOTAL; i += 500) {
    const chunk = Array.from({ length: Math.min(500, TOTAL - i) }, (_, j) => {
      const n = i + j;
      const phone = `+6142${String(n).padStart(7, "0")}`;
      return {
        ownerId: owner.id,
        name: `Bulk ${n}`,
        phone,
        email: `bulk.${stamp}.${n}@example.com`,
        smsMarketingOptIn: true,
        smsMarketingOptInAt: new Date(),
      };
    });
    const created = await prisma.customer.createManyAndReturn({
      data: chunk,
      select: { id: true },
    });
    ids.push(...created.map((c) => c.id));
  }

  const audience = await resolveSmsCampaignAudience({
    ownerId: owner.id,
    audienceType: "manual",
    audienceCustomerIds: ids,
  });
  assert.equal(audience.length, TOTAL, "exact count must exceed old 5000 scan cap");

  const draft = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    name: `Large ${stamp}`,
    body: "Hi {{firstName}}, bulk practice.",
    audienceType: "manual",
    audienceCustomerIds: ids.slice(0, 30),
  });
  assert.ok(draft.ok);
  campaignIds.push(draft.campaign.id);

  const [a, b] = await Promise.all([
    kickoffSmsCampaignPractice({
      ownerId: owner.id,
      campaignId: draft.campaign.id,
      businessName: owner.businessName,
      confirmedCredits: 1000,
      sendNow: true,
    }),
    kickoffSmsCampaignPractice({
      ownerId: owner.id,
      campaignId: draft.campaign.id,
      businessName: owner.businessName,
      confirmedCredits: 1000,
      sendNow: true,
    }),
  ]);
  assert.equal([a, b].filter((x) => x.ok).length, 1, "exactly one concurrent kickoff wins");
  assert.equal([a, b].filter((x) => !x.ok).length, 1, "duplicate dispatch blocked");
});
