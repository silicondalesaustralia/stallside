/**
 * Durable scheduling for transactional SMS hooks under Next.js serverless.
 * Prefer next/server `after()` so the request stays alive until enqueue settles.
 * Outside a request context (cron/tests), run immediately without throwing to callers.
 */

import { after } from "next/server";

export function scheduleTransactionalWork(
  label: string,
  work: () => Promise<void>,
): void {
  const run = () =>
    work().catch((err) => {
      console.error(`[sms-tx] ${label} failed`, err);
    });

  try {
    after(run);
  } catch {
    // Not in a Next.js request (unit tests, scripts) — still durable relative to caller
    // when the caller awaits business commit first; never throw into business flows.
    void run();
  }
}
