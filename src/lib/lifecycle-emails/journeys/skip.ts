import { doneForYouLive } from "./config";
import type { Adoption, JourneyEmail } from "./types";

/** Why a journey email should not send, or null when it may send. */
export function journeySkipReason(email: JourneyEmail, adoption: Adoption | null): string | null {
  if (email.requiresDfy && !doneForYouLive()) return "dfy_off";
  if (email.skipWhen && adoption?.[email.skipWhen]) return email.skipWhen;
  return null;
}
