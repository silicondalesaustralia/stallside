/**
 * Phase 8B — recovery STOP/START replay must use fail-closed attribution.
 * empty-cell only. No live Twilio.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { holdProviderEventAt, recoverAbandonedSmsWebhookClaims } from "./webhook-claim";
import { replayAbandonedOptOutEvent } from "./recovery-replay";
import { isPeerPlatformSuppressed } from "./suppression";
import { isSmsSendingEnabled } from "./flags";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("recovery replay: never guesses tenant from customer phone recency", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  assert.equal(isSmsSendingEnabled(), false, "sending must stay OFF");

  const stamp = Date.now();
  const peer = `+61481${String(stamp).slice(-6)}`;
  const platformTo = `+61480${String(stamp).slice(-6)}`;
  const eventAt = new Date("2026-12-05T04:00:00.000Z");

  const owners = [];
  for (const label of ["a", "b"] as const) {
    const email = `p8b.rec.${label}.${stamp}@example.com`;
    const owner = await prisma.owner.create({
      data: {
        businessName: `P8B ${label}`,
        contactEmail: email,
        user: { create: { email, name: label, role: "OWNER" } },
      },
    });
    owners.push(owner);
    await prisma.customer.create({
      data: {
        ownerId: owner.id,
        email,
        phone: peer,
        // B is "more recently updated" — must NOT win attribution by recency.
        name: label === "b" ? "Recent B" : "Older A",
      },
    });
  }
  // Touch B later so it would win a naive orderBy updatedAt desc.
  await prisma.customer.updateMany({
    where: { ownerId: owners[1]!.id },
    data: { name: "Recent B touched" },
  });

  const sid = `SMp8breplay${stamp}`;
  t.after(async () => {
    await prisma.smsPlatformSuppression.deleteMany({ where: { peerE164: peer } });
    await prisma.smsWebhookEvent.deleteMany({ where: { providerMessageSid: sid } });
    await prisma.smsMessage.deleteMany({
      where: { ownerId: { in: owners.map((o) => o.id) } },
    });
    await prisma.customer.deleteMany({
      where: { ownerId: { in: owners.map((o) => o.id) } },
    });
    for (const o of owners) {
      await prisma.owner.delete({ where: { id: o.id } }).catch(() => undefined);
      await prisma.user.delete({ where: { id: o.userId } }).catch(() => undefined);
    }
  });

  // Seed abandoned failed claim (as if reaper ran).
  await prisma.smsWebhookEvent.create({
    data: {
      providerMessageSid: sid,
      eventKind: "inbound",
      toE164: platformTo,
      fromE164: peer,
      optOutType: "STOP",
      processingStatus: "failed",
      processed: false,
      lastError: `${holdProviderEventAt(eventAt)}|abandoned_processing_reaped`,
    },
  });

  // No live outbound → unattributed (two customers share phone; must not pick B).
  const result = await replayAbandonedOptOutEvent(
    await prisma.smsWebhookEvent.findFirstOrThrow({
      where: { providerMessageSid: sid },
    }),
  );
  assert.equal(result.kind, "replayed");
  if (result.kind === "replayed") {
    assert.match(result.attribution, /unattributed/);
  }

  for (const o of owners) {
    const cust = await prisma.customer.findFirstOrThrow({
      where: { ownerId: o.id, phone: peer },
    });
    assert.equal(cust.smsOptedOut, false, "must not guess tenant STOP");
  }
  assert.equal(await isPeerPlatformSuppressed(peer), true);
});

test("recovery replay: sole live outbound attributes to that owner only", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  assert.equal(isSmsSendingEnabled(), false);

  const stamp = Date.now();
  const peer = `+61482${String(stamp).slice(-6)}`;
  const platformTo = `+61483${String(stamp).slice(-6)}`;
  const eventAt = new Date("2026-12-05T05:00:00.000Z");
  const email = `p8b.attr.${stamp}@example.com`;

  const owner = await prisma.owner.create({
    data: {
      businessName: `P8B Attr ${stamp}`,
      contactEmail: email,
      user: { create: { email, name: "Attr", role: "OWNER" } },
    },
  });
  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      email,
      phone: peer,
      smsMarketingOptIn: true,
    },
  });

  // Live accepted outbound BEFORE the inbound event time (evidence at asOf).
  await prisma.smsMessage.create({
    data: {
      ownerId: owner.id,
      customerId: customer.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platformTo,
      body: "pickup ready",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      providerMessageSid: `SMout${stamp}`,
      status: "SENT",
      segmentCount: 1,
      createdAt: new Date(eventAt.getTime() - 60_000),
    },
  });

  // Decoy owner + customer with same phone but no live outbound.
  const decoyEmail = `p8b.decoy.${stamp}@example.com`;
  const decoy = await prisma.owner.create({
    data: {
      businessName: `P8B Decoy ${stamp}`,
      contactEmail: decoyEmail,
      user: { create: { email: decoyEmail, name: "Decoy", role: "OWNER" } },
    },
  });
  await prisma.customer.create({
    data: {
      ownerId: decoy.id,
      email: decoyEmail,
      phone: peer,
      name: "Decoy more recent",
    },
  });
  await prisma.customer.updateMany({
    where: { ownerId: decoy.id },
    data: { name: "Decoy touched last" },
  });

  const sid = `SMp8battr${stamp}`;
  t.after(async () => {
    await prisma.smsPlatformSuppression.deleteMany({ where: { peerE164: peer } });
    await prisma.smsWebhookEvent.deleteMany({
      where: { providerMessageSid: { in: [sid, `SMout${stamp}`] } },
    });
    await prisma.smsMessage.deleteMany({
      where: { ownerId: { in: [owner.id, decoy.id] } },
    });
    await prisma.customer.deleteMany({
      where: { ownerId: { in: [owner.id, decoy.id] } },
    });
    for (const o of [owner, decoy]) {
      await prisma.owner.delete({ where: { id: o.id } }).catch(() => undefined);
      await prisma.user.delete({ where: { id: o.userId } }).catch(() => undefined);
    }
  });

  await prisma.smsWebhookEvent.create({
    data: {
      providerMessageSid: sid,
      eventKind: "inbound",
      toE164: platformTo,
      fromE164: peer,
      optOutType: "STOP",
      processingStatus: "failed",
      processed: false,
      lastError: `${holdProviderEventAt(eventAt)}|abandoned_processing_reaped`,
    },
  });

  const result = await replayAbandonedOptOutEvent(
    await prisma.smsWebhookEvent.findFirstOrThrow({
      where: { providerMessageSid: sid },
    }),
  );
  assert.equal(result.kind, "replayed");

  const attributed = await prisma.customer.findUniqueOrThrow({
    where: { id: customer.id },
  });
  assert.equal(attributed.smsOptedOut, true);

  const decoyCust = await prisma.customer.findFirstOrThrow({
    where: { ownerId: decoy.id, phone: peer },
  });
  assert.equal(decoyCust.smsOptedOut, false, "decoy must not receive STOP");
});

test("recovery replay: outbound after event time must not attribute", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const peer = `+61484${String(stamp).slice(-6)}`;
  const platformTo = `+61485${String(stamp).slice(-6)}`;
  const eventAt = new Date("2026-12-05T07:00:00.000Z");
  const email = `p8b.asof.${stamp}@example.com`;

  const owner = await prisma.owner.create({
    data: {
      businessName: `P8B AsOf ${stamp}`,
      contactEmail: email,
      user: { create: { email, name: "AsOf", role: "OWNER" } },
    },
  });
  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      email,
      phone: peer,
      smsMarketingOptIn: true,
    },
  });

  // Outbound ONLY after the original inbound event — must not count.
  await prisma.smsMessage.create({
    data: {
      ownerId: owner.id,
      customerId: customer.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platformTo,
      body: "later ping",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      providerMessageSid: `SMlater${stamp}`,
      status: "SENT",
      segmentCount: 1,
      createdAt: new Date(eventAt.getTime() + 3_600_000),
    },
  });

  const sid = `SMp8basof${stamp}`;
  t.after(async () => {
    await prisma.smsPlatformSuppression.deleteMany({ where: { peerE164: peer } });
    await prisma.smsWebhookEvent.deleteMany({ where: { providerMessageSid: sid } });
    await prisma.smsMessage.deleteMany({ where: { ownerId: owner.id } });
    await prisma.customer.deleteMany({ where: { ownerId: owner.id } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => undefined);
  });

  await prisma.smsWebhookEvent.create({
    data: {
      providerMessageSid: sid,
      eventKind: "inbound",
      toE164: platformTo,
      fromE164: peer,
      optOutType: "STOP",
      processingStatus: "failed",
      processed: false,
      lastError: `${holdProviderEventAt(eventAt)}|abandoned_processing_reaped`,
    },
  });

  const result = await replayAbandonedOptOutEvent(
    await prisma.smsWebhookEvent.findFirstOrThrow({
      where: { providerMessageSid: sid },
    }),
  );
  assert.equal(result.kind, "replayed");
  if (result.kind === "replayed") {
    assert.match(result.attribution, /unattributed/);
  }

  const cust = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(cust.smsOptedOut, false, "later outbound must not create attribution");
  assert.equal(await isPeerPlatformSuppressed(peer), true);
});

test("recovery reclaim + replay path stays safe with sending OFF", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  assert.equal(isSmsSendingEnabled(), false);

  const stamp = Date.now();
  const sid = `SMp8breap${stamp}`;
  t.after(async () => {
    await prisma.smsWebhookEvent.deleteMany({ where: { providerMessageSid: sid } });
  });

  const { claimSmsWebhookEvent } = await import("./webhook-claim");
  const claim = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
    optOutType: "STOP",
    providerEventAt: new Date("2026-12-05T06:00:00.000Z"),
    fromE164: "+61400000999",
    toE164: "+61400000888",
  });
  assert.equal(claim.kind, "claimed");
  if (claim.kind !== "claimed") return;

  await prisma.smsWebhookEvent.update({
    where: { id: claim.eventId },
    data: { updatedAt: new Date(Date.now() - 15 * 60 * 1000) },
  });
  const { reaped } = await recoverAbandonedSmsWebhookClaims({ olderThanMs: 60_000 });
  assert.ok(reaped >= 1);
  assert.equal(isSmsSendingEnabled(), false);
});
