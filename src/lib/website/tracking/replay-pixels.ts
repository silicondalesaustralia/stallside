import type { TrackingIdKey } from "./types";

/** Session-replay tools that must never run without an explicit consent grant. */
export const REPLAY_PIXEL_KEYS = ["clarityId", "hotjarId"] as const satisfies readonly TrackingIdKey[];

export function isReplayPixel(key: TrackingIdKey): boolean {
  return (REPLAY_PIXEL_KEYS as readonly string[]).includes(key);
}
