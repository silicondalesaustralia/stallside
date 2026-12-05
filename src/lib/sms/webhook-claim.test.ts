import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import {
  claimSmsWebhookEvent,
  completeSmsWebhookEvent,
  failSmsWebhookEvent,
  recoverAbandonedSmsWebhookClaims,
} from "./webhook-claim";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("webhook claim: exclusive ownership; completed never fails; failed recoverable", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const sid = `SMclaim${stamp}`;

  t.after(async () => {
    await prisma.smsWebhookEvent.deleteMany({
      where: { providerMessageSid: { startsWith: `SMclaim${stamp}` } },
    });
  });

  const first = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(first.kind, "claimed");

  // Concurrent second handler while processing → busy (not shared ownership)
  const second = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(second.kind, "busy");

  await completeSmsWebhookEvent(first.kind === "claimed" ? first.eventId : "");
  const third = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(third.kind, "duplicate");

  // Completed must not revert to failed
  if (first.kind === "claimed") {
    await failSmsWebhookEvent(first.eventId, "should_not_apply");
    const still = await prisma.smsWebhookEvent.findUniqueOrThrow({
      where: {
        providerMessageSid_eventKind: { providerMessageSid: sid, eventKind: "inbound" },
      },
    });
    assert.equal(still.processingStatus, "completed");
  }

  // Failed is recoverable via exclusive reclaim
  const sid2 = `SMclaim${stamp}b`;
  const c2 = await claimSmsWebhookEvent({ providerMessageSid: sid2, eventKind: "inbound" });
  assert.equal(c2.kind, "claimed");
  if (c2.kind === "claimed") {
    await failSmsWebhookEvent(c2.eventId, "injected failure");
    const row = await prisma.smsWebhookEvent.findUniqueOrThrow({
      where: {
        providerMessageSid_eventKind: { providerMessageSid: sid2, eventKind: "inbound" },
      },
    });
    assert.equal(row.processingStatus, "failed");

    const retry = await claimSmsWebhookEvent({ providerMessageSid: sid2, eventKind: "inbound" });
    assert.equal(retry.kind, "claimed");
    const busy = await claimSmsWebhookEvent({ providerMessageSid: sid2, eventKind: "inbound" });
    assert.equal(busy.kind, "busy");
  }

  // Concurrent claims race → exactly one claimed
  const sid3 = `SMclaim${stamp}c`;
  const raced = await Promise.all(
    Array.from({ length: 8 }, () =>
      claimSmsWebhookEvent({ providerMessageSid: sid3, eventKind: "status:delivered" }),
    ),
  );
  assert.equal(raced.filter((r) => r.kind === "claimed").length, 1);
  assert.ok(raced.every((r) => r.kind === "claimed" || r.kind === "busy"));
});

test("webhook claim VEN-13: recoverAbandoned reaps stale processing", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const sid = `SMabandon${stamp}`;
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
  if (first.kind !== "claimed") return;

  await prisma.smsWebhookEvent.update({
    where: { id: first.eventId },
    data: { updatedAt: new Date(Date.now() - 15 * 60 * 1000) },
  });

  const { reaped } = await recoverAbandonedSmsWebhookClaims({ olderThanMs: 60_000 });
  assert.ok(reaped >= 1);

  const retry = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(retry.kind, "claimed");
});
