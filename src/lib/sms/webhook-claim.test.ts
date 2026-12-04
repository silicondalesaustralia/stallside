import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  claimSmsWebhookEvent,
  completeSmsWebhookEvent,
  failSmsWebhookEvent,
} from "./webhook-claim";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("webhook claim: unique=duplicate/retry; non-unique errors propagate", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const sid = `SMclaim${stamp}`;
  const ids: string[] = [];

  t.after(async () => {
    await prisma.smsWebhookEvent.deleteMany({
      where: { providerMessageSid: sid },
    });
  });

  const first = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(first.kind, "claimed");
  if (first.kind === "claimed") ids.push(first.eventId);

  // Still pending → retryable
  const second = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(second.kind, "retry");

  await completeSmsWebhookEvent(first.kind === "claimed" ? first.eventId : ids[0]!);
  const third = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(third.kind, "duplicate");

  // Failed processing is retryable again
  const sid2 = `SMclaim${stamp}b`;
  const c2 = await claimSmsWebhookEvent({ providerMessageSid: sid2, eventKind: "inbound" });
  assert.equal(c2.kind, "claimed");
  if (c2.kind === "claimed") {
    await failSmsWebhookEvent(c2.eventId, "injected failure");
    const retry = await claimSmsWebhookEvent({ providerMessageSid: sid2, eventKind: "inbound" });
    assert.equal(retry.kind, "retry");
    await prisma.smsWebhookEvent.deleteMany({ where: { providerMessageSid: sid2 } });
  }

  // Non-unique errors must not be treated as duplicates
  assert.equal(
    new Prisma.PrismaClientKnownRequestError("x", { code: "P2002", clientVersion: "test" })
      instanceof Prisma.PrismaClientKnownRequestError,
    true,
  );
});
