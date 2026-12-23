/**
 * Lifecycle journeys v2 (Free 60-day, inactive recovery, Pro 45-day) replace the Day 3 note
 * when LIFECYCLE_JOURNEYS_V2=1. Day-0 welcomes always use the journey templates.
 *
 * Also requires LIFECYCLE_JOURNEYS_V2_SINCE (ISO date). Without a cutoff, every existing owner
 * would match by account age and get catch-up journey mail — fail closed until SINCE is set.
 */
export function journeysEnabled(): boolean {
  return process.env.LIFECYCLE_JOURNEYS_V2 === "1" && journeysSince() !== null;
}

/** Done-For-You website emails and sentences stay hidden until LIFECYCLE_DFY_LIVE=1. */
export function doneForYouLive(): boolean {
  return process.env.LIFECYCLE_DFY_LIVE === "1";
}

/** ISO date: only owners created on or after it join the journeys. Required when V2 is on. */
export function journeysSince(): Date | null {
  const raw = process.env.LIFECYCLE_JOURNEYS_V2_SINCE?.trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** How long the last email of a journey stays sendable if a cron run is missed. */
export const LAST_STAGE_GRACE_DAYS = 7;
