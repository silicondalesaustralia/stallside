import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import {
  apiAcceptanceStatus,
  applySmsStatusTransition,
  hasProviderAcceptanceEvidence,
} from "./status-transitions";
import { SMS_STATUS } from "./status";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("apiAcceptanceStatus preserves QUEUED for accepted/queued", () => {
  assert.equal(apiAcceptanceStatus("queued"), SMS_STATUS.QUEUED);
  assert.equal(apiAcceptanceStatus("accepted"), SMS_STATUS.QUEUED);
  assert.equal(apiAcceptanceStatus("scheduled"), SMS_STATUS.QUEUED);
  assert.equal(apiAcceptanceStatus("sent"), SMS_STATUS.SENT);
  assert.equal(apiAcceptanceStatus("delivered"), SMS_STATUS.DELIVERED);
});

test("concurrent API + webhook transitions never regress", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const owner = await prisma.owner.findFirst();
  assert.ok(owner);

  const msg = await prisma.smsMessage.create({
    data: {
      ownerId: owner.id,
      direction: "OUTBOUND",
      toE164: `+61400${String(stamp).slice(-6)}99`,
      fromE164: "+61411111111",
      body: "race",
      purpose: "MARKETING",
      provider: "TWILIO",
      status: SMS_STATUS.QUEUED,
      segmentCount: 1,
      idempotencyKey: `race-${stamp}`,
    },
  });

  t.after(async () => {
    await prisma.smsMessage.delete({ where: { id: msg.id } }).catch(() => {});
  });

  const sid = `SMrace${stamp}`;
  await Promise.all([
    applySmsStatusTransition({
      messageId: msg.id,
      nextStatus: SMS_STATUS.QUEUED,
      providerMessageSid: sid,
      providerFromE164: "+61411111111",
    }),
    applySmsStatusTransition({
      messageId: msg.id,
      nextStatus: SMS_STATUS.DELIVERED,
      providerMessageSid: sid,
      providerFromE164: "+61411111111",
    }),
    applySmsStatusTransition({
      messageId: msg.id,
      nextStatus: SMS_STATUS.SENT,
      providerMessageSid: sid,
    }),
  ]);

  const latest = await prisma.smsMessage.findUniqueOrThrow({ where: { id: msg.id } });
  assert.equal(latest.status, SMS_STATUS.DELIVERED);
  assert.equal(latest.providerMessageSid, sid);
  assert.equal(hasProviderAcceptanceEvidence(latest), true);

  // Late SENT must not regress
  const late = await applySmsStatusTransition({
    messageId: msg.id,
    nextStatus: SMS_STATUS.SENT,
    providerMessageSid: sid,
  });
  assert.equal(late.changed, false);
  assert.equal(
    (await prisma.smsMessage.findUniqueOrThrow({ where: { id: msg.id } })).status,
    SMS_STATUS.DELIVERED,
  );
});
