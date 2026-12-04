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

/**
 * UCS-2 / UTF-16 code-unit length (SMS encoding uses UTF-16, not Unicode code points).
 * Surrogate pairs (emoji) count as 2 units — JS `string.length` already does this.
 */
export function ucs2CodeUnitLength(text: string): number {
  return text.length;
}

/** Number of SMS segments required for `body`. */
export function smsSegmentCount(body: string): number {
  if (!body) return 0;
  if (isGsm7(body)) {
    const len = gsm7Length(body);
    if (len <= 160) return 1;
    return Math.ceil(len / 153);
  }
  // Must use UTF-16 code units, not [...body] code-point count (emoji undercount bug).
  const len = ucs2CodeUnitLength(body);
  if (len <= 70) return 1;
  return Math.ceil(len / 67);
}

export type SmsEncoding = "GSM-7" | "Unicode";

export type SmsBodyAnalysis = {
  encoding: SmsEncoding;
  /** Encoding units used (GSM-7 septets or UCS-2 code units). */
  unitCount: number;
  segmentCount: number;
  /** Max units in the current single/multi-part segment size. */
  unitsPerSegment: number;
  /** Units left in the last segment before another segment starts. */
  remainingInSegment: number;
};

/** Live editor helper: encoding, segments, and remaining capacity. */
export function analyzeSmsBody(body: string): SmsBodyAnalysis {
  if (!body) {
    return {
      encoding: "GSM-7",
      unitCount: 0,
      segmentCount: 0,
      unitsPerSegment: 160,
      remainingInSegment: 160,
    };
  }
  if (isGsm7(body)) {
    const unitCount = gsm7Length(body);
    const segmentCount = smsSegmentCount(body);
    const unitsPerSegment = segmentCount <= 1 ? 160 : 153;
    const usedInLast =
      segmentCount <= 1 ? unitCount : unitCount - (segmentCount - 1) * 153;
    return {
      encoding: "GSM-7",
      unitCount,
      segmentCount,
      unitsPerSegment,
      remainingInSegment: Math.max(0, unitsPerSegment - usedInLast),
    };
  }
  const unitCount = ucs2CodeUnitLength(body);
  const segmentCount = smsSegmentCount(body);
  const unitsPerSegment = segmentCount <= 1 ? 70 : 67;
  const usedInLast =
    segmentCount <= 1 ? unitCount : unitCount - (segmentCount - 1) * 67;
  return {
    encoding: "Unicode",
    unitCount,
    segmentCount,
    unitsPerSegment,
    remainingInSegment: Math.max(0, unitsPerSegment - usedInLast),
  };
}
