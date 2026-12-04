/** GSM-7 / UCS-2 SMS segment counting (Twilio-compatible rules). */

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";

const GSM7_EXTENDED = "^{}\\[~]|€";

function isGsm7(text: string): boolean {
  for (const ch of text) {
    if (GSM7_BASIC.includes(ch) || GSM7_EXTENDED.includes(ch)) continue;
    return false;
  }
  return true;
}

function gsm7Length(text: string): number {
  let len = 0;
  for (const ch of text) {
    len += GSM7_EXTENDED.includes(ch) ? 2 : 1;
  }
  return len;
}

/** Number of SMS segments required for `body`. */
export function smsSegmentCount(body: string): number {
  if (!body) return 0;
  if (isGsm7(body)) {
    const len = gsm7Length(body);
    if (len <= 160) return 1;
    return Math.ceil(len / 153);
  }
  const len = [...body].length;
  if (len <= 70) return 1;
  return Math.ceil(len / 67);
}
