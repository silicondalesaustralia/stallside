import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { createHmac } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendOwnerSmsLive } from "./send-live";
import { loadSmsCreditSummary } from "./ledger";
import { sendOwnerSmsDryRun } from "./send";
import { SMS_STATUS } from "./status";
import type { TwilioHttpTransport } from "./providers/twilio";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

const FLAG_KEYS = [
  "SMS_SENDING_ENABLED",
  "SMS_CREDIT_ENFORCEMENT",
  "SMS_TEST_RECIPIENT_ALLOWLIST",
  "SMS_TEST_SEND_DAILY_LIMIT",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_SMS_FROM",
  "TWILIO_MESSAGING_SERVICE_SID",
  "TWILIO_WEBHOOK_BASE_URL",
] as const;

function withEnv(values: Partial<Record<(typeof FLAG_KEYS)[number], string | undefined>>, fn: () => Promise<void>) {
  const prev = Object.fromEntries(FLAG_KEYS.map((k) => [k, process.env[k]]));
  return (async () => {
    try {
      for (const k of FLAG_KEYS) {
        const v = values[k];
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await fn();
    } finally {
      for (const k of FLAG_KEYS) {
        if (prev[k] === undefined) delete process.env[k];
        else process.env[k] = prev[k]!;
      }
    }
  })();
}

test("live send: reserve-before-HTTP, concurrent idempotency, timeout no refund, dry-run isolation", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const phone = `+61400${String(stamp).slice(-6)}11`;
  const createdMessageIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdThreadIds: string[] = [];

  // Dedicated owner so parallel dry-run tests on the synthetic owner stay isolated.
  const probeEmail = `live.probe.${stamp}@example.com`;
  const owner = await prisma.owner.create({
    data: {
      businessName: "Live Probe Stand",
      contactEmail: probeEmail,
      user: {
        create: {
          email: probeEmail,
          name: "Live Probe",
          role: "OWNER",
        },
      },
    },
  });

  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "Live SMS Tester",
      phone,
      email: `sms.live.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });
  createdCustomerIds.push(customer.id);

  t.after(async () => {
    if (createdMessageIds.length) {
      await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
    }
    await prisma.smsMessage.deleteMany({
      where: { ownerId: owner.id, idempotencyKey: { startsWith: `live-${stamp}` } },
    });
    await prisma.smsMessage.deleteMany({
      where: { ownerId: owner.id, idempotencyKey: { startsWith: `dry-${stamp}` } },
    });
    await prisma.smsCreditLedger.deleteMany({
      where: { ownerId: owner.id },
    });
    if (createdThreadIds.length) {
      await prisma.smsThread.deleteMany({ where: { id: { in: createdThreadIds } } });
    }
    await prisma.smsThread.deleteMany({ where: { ownerId: owner.id, peerE164: phone } });
    await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => {});
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => {});
  });

  await withEnv(
    {
      SMS_SENDING_ENABLED: undefined, // keep kill-switch OFF
      SMS_CREDIT_ENFORCEMENT: "1",
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
      SMS_TEST_SEND_DAILY_LIMIT: "20",
      TWILIO_ACCOUNT_SID: "ACtestphase2",
      TWILIO_AUTH_TOKEN: "tokentest",
      TWILIO_SMS_FROM: "+61411111111",
      TWILIO_MESSAGING_SERVICE_SID: undefined,
      TWILIO_WEBHOOK_BASE_URL: "https://example.test",
    },
    async () => {
      // Seed live credits via admin-style positive purchase row.
      await prisma.smsCreditLedger.create({
        data: {
          ownerId: owner.id,
          source: "admin",
          reason: "credits",
          delta: 100,
          actionId: `sms:live-${stamp}:seed`,
        },
      });

      const before = await loadSmsCreditSummary(owner.id, false, "live");
      assert.ok(before.available >= 100);

      let httpCalls = 0;
      const okTransport: TwilioHttpTransport = async () => {
        httpCalls += 1;
        return {
          status: 201,
          json: { sid: `SM${stamp}ok`, status: "queued", num_segments: "1" },
        };
      };

      const key = `live-${stamp}-ok`;
      const results = await Promise.all(
        Array.from({ length: 8 }, () =>
          sendOwnerSmsLive({
            ownerId: owner.id,
            customerId: customer.id,
            purpose: "MARKETING",
            body: "Farm box this week",
            idempotencyKey: key,
            isPro: false,
            transport: okTransport,
          }),
        ),
      );

      const oks = results.filter((r) => r.ok);
      assert.equal(oks.length, 8);
      const ids = new Set(oks.map((r) => (r.ok ? r.messageId : "")));
      assert.equal(ids.size, 1);
      assert.equal(httpCalls, 1, "concurrent duplicates must not re-hit Twilio");
      const messageId = [...ids][0]!;
      createdMessageIds.push(messageId);

      const msg = await prisma.smsMessage.findUniqueOrThrow({ where: { id: messageId } });
      assert.equal(msg.provider, "TWILIO");
      assert.equal(msg.providerMessageSid, `SM${stamp}ok`);
      assert.equal(msg.status, SMS_STATUS.SENT);
      assert.match(msg.body, /STOP/i);
      assert.match(msg.body, new RegExp(owner.businessName, "i"));

      const afterOk = await loadSmsCreditSummary(owner.id, false, "live");
      assert.equal(afterOk.available, before.available - msg.segmentCount);

      // Definitive rejection → refund
      const rejectTransport: TwilioHttpTransport = async () => ({
        status: 400,
        json: { message: "invalid", code: 21211 },
      });
      const rejectKey = `live-${stamp}-rej`;
      const rejected = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "Should fail",
        idempotencyKey: rejectKey,
        isPro: false,
        transport: rejectTransport,
      });
      assert.equal(rejected.ok, false);
      if (!rejected.ok) assert.equal(rejected.reason, "twilio_rejected");
      const rejMsg = await prisma.smsMessage.findFirst({
        where: { ownerId: owner.id, idempotencyKey: rejectKey },
      });
      assert.ok(rejMsg);
      createdMessageIds.push(rejMsg!.id);
      assert.equal(rejMsg!.status, SMS_STATUS.FAILED);
      const afterRej = await loadSmsCreditSummary(owner.id, false, "live");
      assert.equal(afterRej.available, afterOk.available, "definitive reject refunds");

      // Uncertain timeout → no refund, no auto-resend
      const uncertainTransport: TwilioHttpTransport = async () => {
        throw Object.assign(new Error("timeout"), { name: "AbortError" });
      };
      const uncKey = `live-${stamp}-unc`;
      const uncertain = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "Maybe sent",
        idempotencyKey: uncKey,
        isPro: false,
        transport: uncertainTransport,
      });
      assert.equal(uncertain.ok, true);
      if (uncertain.ok) {
        assert.equal(uncertain.status, SMS_STATUS.UNCERTAIN);
        createdMessageIds.push(uncertain.messageId);
      }
      const afterUnc = await loadSmsCreditSummary(owner.id, false, "live");
      assert.ok(afterUnc.available < afterRej.available, "uncertain keeps charge");

      // Replay must not call Twilio again
      let replayCalls = 0;
      const replay = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "Maybe sent",
        idempotencyKey: uncKey,
        isPro: false,
        transport: async () => {
          replayCalls += 1;
          return { status: 201, json: { sid: "SMshouldnot", status: "queued" } };
        },
      });
      assert.equal(replay.ok, true);
      if (replay.ok) assert.equal(replay.replayed, true);
      assert.equal(replayCalls, 0);

      // TRANSACTIONAL free-form blocked
      const bypass = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "TRANSACTIONAL",
        body: "free form should fail",
        idempotencyKey: `live-${stamp}-bypass`,
        isPro: false,
        transport: okTransport,
      });
      assert.equal(bypass.ok, false);
      if (!bypass.ok) assert.equal(bypass.reason, "transactional_template_required");

      // Dry-run isolation: simulated credits untouched by live path
      const dryBefore = await loadSmsCreditSummary(owner.id, false, "dry_run");
      const dry = await sendOwnerSmsDryRun({
        ownerId: owner.id,
        customerId: customer.id,
        body: "dry only",
        purpose: "MARKETING",
        idempotencyKey: `dry-${stamp}-1`,
        isPro: false,
      });
      assert.equal(dry.ok, true);
      if (dry.ok) createdMessageIds.push(dry.messageId);
      const dryAfter = await loadSmsCreditSummary(owner.id, false, "dry_run");
      assert.ok(dryAfter.allowanceUsed > dryBefore.allowanceUsed);
      const liveAfterDry = await loadSmsCreditSummary(owner.id, false, "live");
      assert.equal(liveAfterDry.available, afterUnc.available);

      // Kill-switch: remove allowlist → blocked
      delete process.env.SMS_TEST_RECIPIENT_ALLOWLIST;
      const blocked = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "blocked",
        idempotencyKey: `live-${stamp}-blocked`,
        isPro: false,
        transport: okTransport,
      });
      assert.equal(blocked.ok, false);
      if (!blocked.ok) assert.equal(blocked.reason, "sending_disabled");

      void createHmac; // keep import used if tree-shaken oddly
    },
  );
});
