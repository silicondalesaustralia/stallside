/** STOP / START keyword detection + OptOutType helpers (Twilio Advanced Opt-Out). */

const STOP_WORDS = new Set([
  "STOP",
  "STOPALL",
  "UNSUBSCRIBE",
  "CANCEL",
  "END",
  "QUIT",
]);

const START_WORDS = new Set(["START", "YES", "UNSTOP"]);

export type SmsOptOutType = "STOP" | "START" | "HELP" | null;

function firstToken(body: string): string {
  return body.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
}

export function isStopKeyword(body: string): boolean {
  return STOP_WORDS.has(firstToken(body));
}

export function isStartKeyword(body: string): boolean {
  return START_WORDS.has(firstToken(body));
}

/**
 * Prefer Twilio Advanced Opt-Out `OptOutType` when present; fall back to body keywords.
 * Provider suppression is independent of tenant consent mutations.
 */
export function resolveOptOutType(input: {
  optOutType?: string | null;
  body?: string | null;
}): SmsOptOutType {
  const raw = (input.optOutType ?? "").trim().toUpperCase();
  if (raw === "STOP" || raw === "START" || raw === "HELP") return raw;
  const body = input.body ?? "";
  if (isStopKeyword(body)) return "STOP";
  if (isStartKeyword(body)) return "START";
  return null;
}
