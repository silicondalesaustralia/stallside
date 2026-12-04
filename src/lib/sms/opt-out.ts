/** STOP / START keyword detection (Twilio Advanced Opt-Out style). */

const STOP_WORDS = new Set([
  "STOP",
  "STOPALL",
  "UNSUBSCRIBE",
  "CANCEL",
  "END",
  "QUIT",
]);

const START_WORDS = new Set(["START", "YES", "UNSTOP"]);

function firstToken(body: string): string {
  return body.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
}

export function isStopKeyword(body: string): boolean {
  return STOP_WORDS.has(firstToken(body));
}

export function isStartKeyword(body: string): boolean {
  return START_WORDS.has(firstToken(body));
}
