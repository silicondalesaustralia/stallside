/**
 * Convert a datetime-local wall clock (YYYY-MM-DDTHH:mm) in an IANA zone to a UTC Date.
 * Stores/campaigns always persist UTC; UI shows the business timezone label.
 */

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function offsetMinutesAt(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  // GMT, GMT+9, GMT+09:30, GMT-5, UTC, UTC+10:00
  if (tz === "GMT" || tz === "UTC") return 0;
  const m = /(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/.exec(tz);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  const hours = Number(m[2] ?? 0);
  const mins = Number(m[3] ?? 0);
  return sign * (hours * 60 + mins);
}

/** Interpret wall-clock local time in `timeZone` as a UTC Instant. */
export function wallClockToUtc(local: string, timeZone: string): Date | null {
  const match = LOCAL_RE.exec(local.trim());
  if (!match) {
    const d = new Date(local);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  // First guess: treat components as UTC, then subtract the zone offset at that instant.
  let utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 3; i += 1) {
    const offset = offsetMinutesAt(utcGuess, timeZone);
    const asUtc = Date.UTC(year, month - 1, day, hour, minute, 0) - offset * 60_000;
    if (asUtc === utcGuess) break;
    utcGuess = asUtc;
  }
  return new Date(utcGuess);
}

export function formatWallClockInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function timezoneLabel(timeZone: string): string {
  try {
    const sample = new Intl.DateTimeFormat("en-AU", {
      timeZone,
      timeZoneName: "shortGeneric",
    }).formatToParts(new Date());
    const name = sample.find((p) => p.type === "timeZoneName")?.value;
    return name ? `${timeZone} (${name})` : timeZone;
  } catch {
    return timeZone;
  }
}
