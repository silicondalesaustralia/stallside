import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { sendOwnerSmsLive } from "./send-live";
import { loadSmsCreditSummary, TEST_REASON } from "./ledger";
import { sendOwnerSmsDryRun } from "./send";
import { SMS_STATUS } from "./status";
import { applySmsStatusTransition } from "./status-transitions";
import type { TwilioHttpTransport } from "./providers/twilio";
import { handleTwilioSmsStatusWebhook } from "./webhook-status";
import { createHmac } from "crypto";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

const FLAG_KEYS = [
  "SMS_SENDING_ENABLED",
  "SMS_TEST_MODE_ENABLED",
  "SMS_CREDIT_ENFORCEMENT",
  "SMS_FEATURE_OWNER_ALLOWLIST",
  "SMS_TEST_RECIPIENT_ALLOWLIST",
  "SMS_TEST_SEND_DAILY_LIMIT",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_SMS_FROM",
  "TWILIO_MESSAGING_SERVICE_SID",
  "TWILIO_WEBHOOK_BASE_URL",
  "TWILIO_STATUS_CALLBACK_URL",
  "TWILIO_PLATFORM_TO_NUMBERS",
] as const;

function withEnv(
  values: Partial<Record<(typeof FLAG_KEYS)[number], string | undefined>>,
  fn: () => Promise<void>,
) {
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

function sign(token: string, url: string, params: Record<string, string>): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return createHmac("sha1", token).update(Buffer.from(data, "utf-8")).digest("base64");
}

test("live send hardening: kill-switch, concurrent, status race, uncertain, test credits", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const phone = `+61400${String(stamp).slice(-6)}11`;
  const platformFrom = "+61411111111";
  const token = "tokentest";
  const account = "ACtestphase2";
  const createdMessageIds: string[] = [];
  const createdCustomerIds: string[] = [];

  const probeEmail = `live.probe.${stamp}@example.com`;
  const owner = await prisma.owner.create({
    data: {
      businessName: "Live Probe Stand",
      contactEmail: probeEmail,
      user: { create: { email: probeEmail, name: "Live Probe", role: "OWNER" } },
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
      await prisma.smsSegmentReconcile.deleteMany({
        where: { messageId: { in: createdMessageIds } },
      });
      await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
    }
    await prisma.smsMessage.deleteMany({
      where: { ownerId: owner.id, idempotencyKey: { startsWith: `live-${stamp}` } },
    });
    await prisma.smsMessage.deleteMany({
      where: { ownerId: owner.id, idempotencyKey: { startsWith: `dry-${stamp}` } },
    });
    await prisma.smsWebhookEvent.deleteMany({
      where: { providerMessageSid: { startsWith: `SM${stamp}` } },
    });
    await prisma.smsCreditLedger.deleteMany({ where: { ownerId: owner.id } });
    await prisma.smsThread.deleteMany({ where: { ownerId: owner.id } });
    await prisma.smsPlatformSuppression.deleteMany({ where: { peerE164: phone } });
    await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => {});
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => {});
  });

  // Kill-switch: sending off blocks even with recipient allowlist
  await withEnv(
    {
      SMS_SENDING_ENABLED: undefined,
      SMS_TEST_MODE_ENABLED: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: probeEmail,
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
      TWILIO_ACCOUNT_SID: account,
      TWILIO_AUTH_TOKEN: token,
      TWILIO_SMS_FROM: platformFrom,
    },
    async () => {
      const blocked = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "should block",
        idempotencyKey: `live-${stamp}-ks`,
        transport: async () => ({ status: 201, json: { sid: "SMx", status: "queued" } }),
      });
      assert.equal(blocked.ok, false);
      if (!blocked.ok) assert.equal(blocked.reason, "sending_disabled");
    },
  );

  await withEnv(
    {
      SMS_SENDING_ENABLED: "1",
      SMS_TEST_MODE_ENABLED: "1",
      SMS_CREDIT_ENFORCEMENT: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: probeEmail,
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
      SMS_TEST_SEND_DAILY_LIMIT: "20",
      TWILIO_ACCOUNT_SID: account,
      TWILIO_AUTH_TOKEN: token,
      TWILIO_SMS_FROM: platformFrom,
      TWILIO_PLATFORM_TO_NUMBERS: platformFrom,
      TWILIO_WEBHOOK_BASE_URL: "https://example.test",
      TWILIO_STATUS_CALLBACK_URL: "https://example.test/api/webhooks/twilio/sms-status",
    },
    async () => {
      const liveBefore = await loadSmsCreditSummary(owner.id, false, "live");
      const testBefore = await loadSmsCreditSummary(owner.id, false, "test");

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
      assert.equal(httpCalls, 1);
      const messageId = oks[0] && oks[0].ok ? oks[0].messageId : "";
      assert.ok(messageId);
      createdMessageIds.push(messageId);

      const msg = await prisma.smsMessage.findUniqueOrThrow({ where: { id: messageId } });
      assert.equal(msg.providerMessageSid, `SM${stamp}ok`);
      assert.equal(msg.status, SMS_STATUS.QUEUED, "accepted/queued stays QUEUED");
      assert.match(msg.body, /Reply STOP to unsubscribe/);

      const liveAfter = await loadSmsCreditSummary(owner.id, false, "live");
      const testAfter = await loadSmsCreditSummary(owner.id, false, "test");
      assert.equal(liveAfter.available, liveBefore.available, "test sends must not hit live credits");
      assert.ok(testAfter.allowanceUsed > testBefore.allowanceUsed);
      const testRows = await prisma.smsCreditLedger.findMany({
        where: { ownerId: owner.id, reason: TEST_REASON },
      });
      assert.ok(testRows.length >= 1);

      // Status race: webhook DELIVERED before/while API would set SENT
      const raceId = (
        await sendOwnerSmsLive({
          ownerId: owner.id,
          customerId: customer.id,
          purpose: "MARKETING",
          body: "Race me",
          idempotencyKey: `live-${stamp}-race`,
          transport: async () => {
            // Simulate webhook winning first
            return { status: 201, json: { sid: `SM${stamp}race`, status: "queued" } };
          },
        })
      );
      assert.equal(raceId.ok, true);
      if (raceId.ok) createdMessageIds.push(raceId.messageId);

      await applySmsStatusTransition({
        messageId: raceId.ok ? raceId.messageId : "",
        nextStatus: SMS_STATUS.DELIVERED,
        providerMessageSid: `SM${stamp}race`,
      });
      // Late API-style SENT must not regress DELIVERED
      const late = await applySmsStatusTransition({
        messageId: raceId.ok ? raceId.messageId : "",
        nextStatus: SMS_STATUS.SENT,
        providerMessageSid: `SM${stamp}race`,
      });
      assert.equal(late.ok, true);
      assert.equal(late.changed, false);
      const raced = await prisma.smsMessage.findUniqueOrThrow({
        where: { id: raceId.ok ? raceId.messageId : "" },
      });
      assert.equal(raced.status, SMS_STATUS.DELIVERED);

      // Concurrent status callbacks cannot regress
      const statusUrl = `https://example.test/api/webhooks/twilio/sms-status?mid=${raced.id}`;
      const deliveredParams = {
        AccountSid: account,
        MessageSid: `SM${stamp}race`,
        MessageStatus: "delivered",
        To: phone,
        From: platformFrom,
      };
      const sentParams = {
        AccountSid: account,
        MessageSid: `SM${stamp}race`,
        MessageStatus: "sent",
        To: phone,
        From: platformFrom,
      };
      const bodyDel = new URLSearchParams(deliveredParams).toString();
      const bodySent = new URLSearchParams(sentParams).toString();
      await Promise.all([
        handleTwilioSmsStatusWebhook({
          rawBody: bodyDel,
          requestUrl: statusUrl,
          signature: sign(token, statusUrl, deliveredParams),
        }),
        handleTwilioSmsStatusWebhook({
          rawBody: bodySent,
          requestUrl: statusUrl,
          signature: sign(token, statusUrl, sentParams),
        }),
      ]);
      const afterCb = await prisma.smsMessage.findUniqueOrThrow({ where: { id: raced.id } });
      assert.equal(afterCb.status, SMS_STATUS.DELIVERED);

      // 5xx → uncertain, no refund of test credits relative to prior test used
      const testBeforeUnc = await loadSmsCreditSummary(owner.id, false, "test");
      const unc = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "maybe",
        idempotencyKey: `live-${stamp}-unc`,
        transport: async () => ({ status: 503, json: { message: "unavailable" } }),
      });
      assert.equal(unc.ok, true);
      if (unc.ok) {
        assert.equal(unc.status, SMS_STATUS.UNCERTAIN);
        createdMessageIds.push(unc.messageId);
      }
      const testAfterUnc = await loadSmsCreditSummary(owner.id, false, "test");
      assert.ok(testAfterUnc.allowanceUsed > testBeforeUnc.allowanceUsed, "uncertain keeps charge");

      // Definitive 4xx → refund test credits
      const testBeforeRej = await loadSmsCreditSummary(owner.id, false, "test");
      const rej = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "nope",
        idempotencyKey: `live-${stamp}-rej`,
        transport: async () => ({ status: 400, json: { message: "bad", code: 21211 } }),
      });
      assert.equal(rej.ok, false);
      const rejMsg = await prisma.smsMessage.findFirst({
        where: { ownerId: owner.id, idempotencyKey: `live-${stamp}-rej` },
      });
      assert.ok(rejMsg);
      createdMessageIds.push(rejMsg!.id);
      assert.equal(rejMsg!.status, SMS_STATUS.FAILED);
      const testAfterRej = await loadSmsCreditSummary(owner.id, false, "test");
      assert.equal(testAfterRej.available, testBeforeRej.available);

      // Refund skipped when acceptance evidence already present (webhook won)
      const acceptKey = `live-${stamp}-accept-first`;
      let acceptMsgId = "";
      const accept = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "MARKETING",
        body: "accept first",
        idempotencyKey: acceptKey,
        transport: async () => ({
          status: 201,
          json: { sid: `SM${stamp}accept`, status: "queued", from: platformFrom },
        }),
      });
      assert.equal(accept.ok, true);
      if (accept.ok) {
        acceptMsgId = accept.messageId;
        createdMessageIds.push(accept.messageId);
      }
      const beforeNoRefund = await loadSmsCreditSummary(owner.id, false, "test");
      // Simulate late definitive path against a message that already has SID
      const noRefund = await prisma.$transaction(async (tx) => {
        const { applySmsStatusTransition, hasProviderAcceptanceEvidence } = await import(
          "./status-transitions"
        );
        const { refundSmsCredits } = await import("./ledger");
        await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${owner.id} FOR UPDATE`;
        const rows = await tx.$queryRaw<
          Array<{ id: string; status: string; providerMessageSid: string | null }>
        >`SELECT id, status, "providerMessageSid" FROM "SmsMessage" WHERE id = ${acceptMsgId} FOR UPDATE`;
        const current = rows[0]!;
        assert.equal(hasProviderAcceptanceEvidence(current), true);
        if (hasProviderAcceptanceEvidence(current)) return "skipped";
        await applySmsStatusTransition(
          { messageId: acceptMsgId, nextStatus: SMS_STATUS.FAILED, error: "late" },
          tx,
        );
        await refundSmsCredits({
          ownerId: owner.id,
          actionId: `sms:${acceptKey}`,
          segments: 1,
          mode: "test",
          db: tx,
        });
        return "refunded";
      });
      assert.equal(noRefund, "skipped");
      assert.equal(
        (await loadSmsCreditSummary(owner.id, false, "test")).available,
        beforeNoRefund.available,
      );

      // SYSTEM without trusted caller
      const sys = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "SYSTEM",
        body: "platform",
        idempotencyKey: `live-${stamp}-sys`,
        transport: okTransport,
      });
      assert.equal(sys.ok, false);
      if (!sys.ok) assert.equal(sys.reason, "system_requires_trusted_caller");

      // TRANSACTIONAL without event
      const txMissing = await sendOwnerSmsLive({
        ownerId: owner.id,
        customerId: customer.id,
        purpose: "TRANSACTIONAL",
        transactionalTemplateId: "order_ready",
        idempotencyKey: `live-${stamp}-tx`,
        transport: okTransport,
      });
      assert.equal(txMissing.ok, false);
      if (!txMissing.ok) assert.equal(txMissing.reason, "transactional_event_required");

      // Dry-run isolation still ok
      const dry = await sendOwnerSmsDryRun({
        ownerId: owner.id,
        customerId: customer.id,
        body: "dry only",
        purpose: "MARKETING",
        businessName: owner.businessName,
        idempotencyKey: `dry-${stamp}-1`,
      });
      assert.equal(dry.ok, true);
      if (dry.ok) createdMessageIds.push(dry.messageId);
      assert.equal(
        (await loadSmsCreditSummary(owner.id, false, "live")).available,
        liveBefore.available,
      );
    },
  );
});
