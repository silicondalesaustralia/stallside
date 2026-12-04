/** Delivery status ranks — never regress a higher terminal/progress state. */

export const SMS_STATUS = {
  QUEUED: "QUEUED",
  SENT: "SENT",
  DELIVERED: "DELIVERED",
  FAILED: "FAILED",
  UNCERTAIN: "UNCERTAIN",
  DRY_RUN: "DRY_RUN",
  RECEIVED: "RECEIVED",
} as const;

export type SmsStatusCode = (typeof SMS_STATUS)[keyof typeof SMS_STATUS];

const RANK: Record<string, number> = {
  [SMS_STATUS.QUEUED]: 10,
  [SMS_STATUS.UNCERTAIN]: 15,
  [SMS_STATUS.SENT]: 20,
  [SMS_STATUS.DELIVERED]: 40,
  [SMS_STATUS.FAILED]: 40,
  [SMS_STATUS.DRY_RUN]: 0,
  [SMS_STATUS.RECEIVED]: 50,
};

export function smsStatusRank(status: string): number {
  return RANK[status] ?? 0;
}

/** True when `next` may replace `current` (no regression). Equal rank only if same status. */
export function canProgressSmsStatus(current: string, next: string): boolean {
  if (current === next) return false;
  const a = smsStatusRank(current);
  const b = smsStatusRank(next);
  if (b > a) return true;
  // Same rank different terminals (DELIVERED vs FAILED) — do not flip.
  if (b === a && a >= 40) return false;
  return false;
}

export function mapTwilioMessageStatus(raw: string): SmsStatusCode | null {
  const s = raw.trim().toLowerCase();
  switch (s) {
    case "accepted":
    case "queued":
    case "scheduled":
      return SMS_STATUS.QUEUED;
    case "sending":
    case "sent":
      return SMS_STATUS.SENT;
    case "delivered":
    case "read":
      return SMS_STATUS.DELIVERED;
    case "failed":
    case "undelivered":
    case "canceled":
    case "cancelled":
      return SMS_STATUS.FAILED;
    default:
      return null;
  }
}
