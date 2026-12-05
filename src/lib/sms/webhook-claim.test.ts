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

  assert.ok(first.kind === "claimed");
  await completeSmsWebhookEvent(first.eventId, first.claimToken);
  const third = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(third.kind, "duplicate");

  // Completed must not revert to failed (stale token)
  if (first.kind === "claimed") {
    await failSmsWebhookEvent(first.eventId, first.claimToken, "should_not_apply");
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
    await failSmsWebhookEvent(c2.eventId, c2.claimToken, "injected failure");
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

test("webhook claim VEN-13: reclaim invalidates prior worker complete", async (t) => {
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
    providerEventAt: new Date("2026-12-05T09:00:00.000Z"),
  });
  assert.equal(first.kind, "claimed");
  if (first.kind !== "claimed") return;

  await prisma.smsWebhookEvent.update({
    where: { id: first.eventId },
    data: { updatedAt: new Date(Date.now() - 15 * 60 * 1000) },
  });
  // Refresh claimToken for the backdated row so we simulate the original worker's token
  // being the pre-reclaim updatedAt — re-read after backdate.
  const backdated = await prisma.smsWebhookEvent.findUniqueOrThrow({
    where: { id: first.eventId },
  });
  const staleToken = backdated.updatedAt.toISOString();

  const { reaped } = await recoverAbandonedSmsWebhookClaims({ olderThanMs: 60_000 });
  assert.ok(reaped >= 1);

  // Previous worker cannot complete after reclaim
  const staleComplete = await completeSmsWebhookEvent(first.eventId, staleToken);
  assert.equal(staleComplete, false);
  const afterStale = await prisma.smsWebhookEvent.findUniqueOrThrow({
    where: { id: first.eventId },
  });
  assert.equal(afterStale.processingStatus, "failed");

  // Recovery works without Twilio retry — reclaim from failed
  const retry = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(retry.kind, "claimed");
  if (retry.kind === "claimed") {
    const ok = await completeSmsWebhookEvent(retry.eventId, retry.claimToken);
    assert.equal(ok, true);
  }
});
