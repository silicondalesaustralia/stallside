import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recoverAbandonedSmsWebhookClaims } from "@/lib/sms/webhook-claim";
import { recoverPendingSegmentReconciles } from "@/lib/sms/segment-reconcile";
import { replayAbandonedOptOutEvent } from "@/lib/sms/recovery-replay";
import { isSmsSendingEnabled } from "@/lib/sms/flags";

export const runtime = "nodejs";

/** Hard bound per invocation — keeps cron cheap and safe. */
const MAX_ABANDONED = 50;
const MAX_SEGMENT = 50;
const MAX_REPLAY = 25;

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * SMS recovery cron — abandoned webhook claims + pending segment reconcile.
 * Does NOT enable sending, purchasing, campaigns, or transactional crons.
 *
 * STOP/START replay uses fail-closed `attributeInboundSms` (never customer
 * phone-recency guessing). Safe while SMS_SENDING_ENABLED is OFF.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Recovery never requires sending; assert kill-switch stays respected.
  void isSmsSendingEnabled();

  const claims = await recoverAbandonedSmsWebhookClaims({
    limit: MAX_ABANDONED,
  });

  let replayed = 0;
  let replaySkipped = 0;
  const abandoned = await prisma.smsWebhookEvent.findMany({
    where: {
      processingStatus: "failed",
      lastError: { contains: "abandoned_processing_reaped" },
      eventKind: "inbound",
    },
    orderBy: { updatedAt: "asc" },
    take: MAX_REPLAY,
  });

  for (const row of abandoned) {
    const result = await replayAbandonedOptOutEvent(row);
    if (result.kind === "replayed") replayed += 1;
    else replaySkipped += 1;
  }

  const segments = await recoverPendingSegmentReconciles({ limit: MAX_SEGMENT });

  return NextResponse.json({
    ok: true,
    sendingEnabled: isSmsSendingEnabled(),
    abandonedWebhookClaimsReaped: claims.reaped,
    optOutReplayed: replayed,
    optOutReplaySkipped: replaySkipped,
    segmentReconcile: segments,
    bounds: {
      maxAbandoned: MAX_ABANDONED,
      maxSegment: MAX_SEGMENT,
      maxReplay: MAX_REPLAY,
    },
  });
}
