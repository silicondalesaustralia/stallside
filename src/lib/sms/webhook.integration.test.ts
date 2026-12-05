import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { createHmac } from "crypto";
import { prisma } from "@/lib/prisma";
import { handleTwilioInboundSmsWebhook } from "./webhook-inbound";
import { handleTwilioSmsStatusWebhook } from "./webhook-status";
import { SMS_STATUS } from "./status";
import { isPeerPlatformSuppressed } from "./suppression";
import { failSmsWebhookEvent, claimSmsWebhookEvent, completeSmsWebhookEvent } from "./webhook-claim";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

const PLATFORM_TO = "+61411111111";
const ACCOUNT = "ACwebhooktest";
const TOKEN = "webhook_auth_token";

function sign(url: string, params: Record<string, string>): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return createHmac("sha1", TOKEN).update(Buffer.from(data, "utf-8")).digest("base64");
}

function formBody(params: Record<string, string>): string {
  return new URLSearchParams(params).toString();
}

const ENV_KEYS = [
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_SMS_FROM",
  "TWILIO_PLATFORM_TO_NUMBERS",
  "TWILIO_WEBHOOK_BASE_URL",
  "TWILIO_INBOUND_URL",
  "TWILIO_STATUS_CALLBACK_URL",
] as const;

function withEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>, fn: () => Promise<void>) {
  const prev = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  return (async () => {
    try {
      for (const k of ENV_KEYS) {
        const v = values[k];
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await fn();
    } finally {
      for (const k of ENV_KEYS) {
        if (prev[k] === undefined) delete process.env[k];
        else process.env[k] = prev[k]!;
      }
    }
  })();
}

test("webhooks hardening: STOP fail ack, suppression, concurrent status, isolation", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const peer = `+61400${String(stamp).slice(-6)}22`;
  const inboundUrl = "https://beta.vendl.app/api/webhooks/twilio/sms";
  const statusUrlBase = "https://beta.vendl.app/api/webhooks/twilio/sms-status";

  const ownerA = await prisma.owner.findFirst();
  assert.ok(ownerA);

  const probeEmail = `wh.probe.${stamp}@example.com`;
  const ownerB = await prisma.owner.create({
    data: {
      businessName: "Webhook Probe B",
      contactEmail: probeEmail,
      user: { create: { email: probeEmail, name: "Probe B", role: "OWNER" } },
    },
  });

  const custA = await prisma.customer.create({
    data: {
      ownerId: ownerA.id,
      name: "Cust A",
      phone: peer,
      email: `wh.a.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsOptedOut: false,
    },
  });
  const custB = await prisma.customer.create({
    data: {
      ownerId: ownerB.id,
      name: "Cust B",
      phone: peer,
      email: `wh.b.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsOptedOut: false,
    },
  });

  const sidOutA = `SM${stamp}outA`;
  const sidOutB = `SM${stamp}outB`;
  const msgA = await prisma.smsMessage.create({
    data: {
      ownerId: ownerA.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: PLATFORM_TO,
      body: "hello A",
      purpose: "MARKETING",
      provider: "TWILIO",
      providerMessageSid: sidOutA,
      status: SMS_STATUS.SENT,
      segmentCount: 1,
    },
  });
  const msgB = await prisma.smsMessage.create({
    data: {
      ownerId: ownerB.id,
      customerId: custB.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: PLATFORM_TO,
      body: "hello B",
      purpose: "MARKETING",
      provider: "TWILIO",
      providerMessageSid: sidOutB,
      status: SMS_STATUS.SENT,
      segmentCount: 1,
    },
  });

  const createdInboundSids: string[] = [];

  t.after(async () => {
    if (createdInboundSids.length) {
      await prisma.smsMessage.deleteMany({
        where: { providerMessageSid: { in: createdInboundSids } },
      });
      await prisma.smsWebhookEvent.deleteMany({
        where: { providerMessageSid: { in: createdInboundSids } },
      });
    }
    await prisma.smsWebhookEvent.deleteMany({
      where: { providerMessageSid: { in: [sidOutA, sidOutB, `SM${stamp}failstop`] } },
    });
    await prisma.smsMessage.deleteMany({ where: { id: { in: [msgA.id, msgB.id] } } });
    await prisma.smsThread.deleteMany({
      where: { peerE164: peer, ownerId: { in: [ownerA.id, ownerB.id] } },
    });
    await prisma.smsPlatformSuppression.deleteMany({ where: { peerE164: peer } });
    await prisma.customer.deleteMany({ where: { id: { in: [custA.id, custB.id] } } });
    await prisma.owner.delete({ where: { id: ownerB.id } }).catch(() => {});
    await prisma.user.delete({ where: { id: ownerB.userId } }).catch(() => {});
  });

  await withEnv(
    {
      TWILIO_ACCOUNT_SID: ACCOUNT,
      TWILIO_AUTH_TOKEN: TOKEN,
      TWILIO_SMS_FROM: PLATFORM_TO,
      TWILIO_PLATFORM_TO_NUMBERS: PLATFORM_TO,
      TWILIO_WEBHOOK_BASE_URL: "https://beta.vendl.app",
      TWILIO_INBOUND_URL: inboundUrl,
      TWILIO_STATUS_CALLBACK_URL: statusUrlBase,
    },
    async () => {
      // Invalid signature
      const bad = await handleTwilioInboundSmsWebhook({
        rawBody: formBody({
          AccountSid: ACCOUNT,
          From: peer,
          To: PLATFORM_TO,
          Body: "STOP",
          MessageSid: `SM${stamp}bad`,
        }),
        requestUrl: inboundUrl,
        signature: "invalid",
      });
      assert.equal(bad.status, 403);

      // Ambiguous multi-owner STOP → platform suppression, no tenant opt-outs
      const ambSid = `SM${stamp}amb`;
      createdInboundSids.push(ambSid);
      const ambParams = {
        AccountSid: ACCOUNT,
        From: peer,
        To: PLATFORM_TO,
        Body: "STOP",
        MessageSid: ambSid,
        OptOutType: "STOP",
        DateSent: "Fri, 05 Dec 2026 01:00:00 +0000",
      };
      const amb = await handleTwilioInboundSmsWebhook({
        rawBody: formBody(ambParams),
        requestUrl: inboundUrl,
        signature: sign(inboundUrl, ambParams),
      });
      assert.equal(amb.status, 200);
      assert.match(amb.detail ?? "", /unattributed/);
      assert.equal(await isPeerPlatformSuppressed(peer), true);
      assert.equal((await prisma.customer.findUniqueOrThrow({ where: { id: custA.id } })).smsOptedOut, false);
      assert.equal((await prisma.customer.findUniqueOrThrow({ where: { id: custB.id } })).smsOptedOut, false);

      // Duplicate inbound
      const ambDup = await handleTwilioInboundSmsWebhook({
        rawBody: formBody(ambParams),
        requestUrl: inboundUrl,
        signature: sign(inboundUrl, ambParams),
      });
      assert.equal(ambDup.detail, "duplicate");

      // Failed claim recoverable; concurrent ownership exclusive
      const failSid = `SM${stamp}failstop`;
      const failClaim = await claimSmsWebhookEvent({
        providerMessageSid: failSid,
        eventKind: "inbound",
        optOutType: "STOP",
      });
      assert.equal(failClaim.kind, "claimed");
      if (failClaim.kind === "claimed") {
        await failSmsWebhookEvent(failClaim.eventId, failClaim.claimToken, "injected");
      }
      const retryClaim = await claimSmsWebhookEvent({
        providerMessageSid: failSid,
        eventKind: "inbound",
        optOutType: "STOP",
      });
      assert.equal(retryClaim.kind, "claimed");
      if (retryClaim.kind === "claimed") {
        await completeSmsWebhookEvent(retryClaim.eventId, retryClaim.claimToken);
      }
      await prisma.smsWebhookEvent.deleteMany({ where: { providerMessageSid: failSid } });

      // Make sole owner — attributed STOP
      await prisma.smsMessage.delete({ where: { id: msgB.id } });
      const stopSid = `SM${stamp}stop`;
      createdInboundSids.push(stopSid);
      const stopParams = {
        AccountSid: ACCOUNT,
        From: peer,
        To: PLATFORM_TO,
        Body: "STOP",
        MessageSid: stopSid,
        OptOutType: "STOP",
        DateSent: "Fri, 05 Dec 2026 02:00:00 +0000",
      };
      const stop = await handleTwilioInboundSmsWebhook({
        rawBody: formBody(stopParams),
        requestUrl: inboundUrl,
        signature: sign(inboundUrl, stopParams),
      });
      assert.equal(stop.mutated, true);
      assert.equal((await prisma.customer.findUniqueOrThrow({ where: { id: custA.id } })).smsOptedOut, true);
      assert.equal((await prisma.customer.findUniqueOrThrow({ where: { id: custB.id } })).smsOptedOut, false);

      // START clears only attributed tenant + platform suppression; no marketing auto-consent
      await prisma.customer.update({
        where: { id: custA.id },
        data: { smsMarketingOptIn: false },
      });
      const startSid = `SM${stamp}start`;
      createdInboundSids.push(startSid);
      const startParams = {
        AccountSid: ACCOUNT,
        From: peer,
        To: PLATFORM_TO,
        Body: "START",
        MessageSid: startSid,
        OptOutType: "START",
        DateSent: "Fri, 05 Dec 2026 03:00:00 +0000",
      };
      await handleTwilioInboundSmsWebhook({
        rawBody: formBody(startParams),
        requestUrl: inboundUrl,
        signature: sign(inboundUrl, startParams),
      });
      const a3 = await prisma.customer.findUniqueOrThrow({ where: { id: custA.id } });
      assert.equal(a3.smsOptedOut, false);
      assert.equal(a3.smsMarketingOptIn, false);
      assert.equal((await prisma.customer.findUniqueOrThrow({ where: { id: custB.id } })).smsOptedOut, false);

      // Unknown SID
      const unkParams = {
        AccountSid: ACCOUNT,
        MessageSid: `SM${stamp}unknown`,
        MessageStatus: "delivered",
        To: peer,
        From: PLATFORM_TO,
      };
      const unk = await handleTwilioSmsStatusWebhook({
        rawBody: formBody(unkParams),
        requestUrl: statusUrlBase,
        signature: sign(statusUrlBase, unkParams),
      });
      assert.equal(unk.detail, "unknown_sid");

      // Concurrent delivered + sent — no regression
      const statusUrl = `${statusUrlBase}?mid=${msgA.id}`;
      const delParams = {
        AccountSid: ACCOUNT,
        MessageSid: sidOutA,
        MessageStatus: "delivered",
        To: peer,
        From: PLATFORM_TO,
      };
      const sentParams = {
        AccountSid: ACCOUNT,
        MessageSid: sidOutA,
        MessageStatus: "sent",
        To: peer,
        From: PLATFORM_TO,
      };
      await Promise.all([
        handleTwilioSmsStatusWebhook({
          rawBody: formBody(delParams),
          requestUrl: statusUrl,
          signature: sign(statusUrl, delParams),
        }),
        handleTwilioSmsStatusWebhook({
          rawBody: formBody(sentParams),
          requestUrl: statusUrl,
          signature: sign(statusUrl, sentParams),
        }),
      ]);
      const delivered = await prisma.smsMessage.findUniqueOrThrow({ where: { id: msgA.id } });
      assert.equal(delivered.status, SMS_STATUS.DELIVERED);
    },
  );
});
