import { NextRequest, NextResponse } from "next/server";
import { recoverAbandonedSmsWebhookClaims } from "@/lib/sms/webhook-claim";
import { recoverPendingSegmentReconciles } from "@/lib/sms/segment-reconcile";

export const runtime = "nodejs";

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Phase 8A recovery cron — abandoned webhook claims (VEN-13) + pending
 * segment reconcile retries (VEN-15). Does NOT enable sending, purchasing,
 * campaigns, or transactional crons. Safe while all kill-switches stay OFF.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const claims = await recoverAbandonedSmsWebhookClaims();
  const segments = await recoverPendingSegmentReconciles({ mode: "dry_run" });

  return NextResponse.json({
    ok: true,
    abandonedWebhookClaimsReaped: claims.reaped,
    segmentReconcile: segments,
  });
}
