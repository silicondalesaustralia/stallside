/** Shared Stitchstack partner HTTP: rate limits + 429/5xx backoff. */

const PER_ACCOUNT_PER_MIN = 20;
const GLOBAL_PER_MIN = 60;
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;

type Bucket = { times: number[] };

const globalBucket: Bucket = { times: [] };
const accountBuckets = new Map<string, Bucket>();

function prune(bucket: Bucket, now: number) {
  bucket.times = bucket.times.filter((t) => now - t < WINDOW_MS);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForSlot(accountId: string) {
  for (;;) {
    const now = Date.now();
    prune(globalBucket, now);
    const acct = accountBuckets.get(accountId) ?? { times: [] };
    prune(acct, now);
    if (globalBucket.times.length < GLOBAL_PER_MIN && acct.times.length < PER_ACCOUNT_PER_MIN) {
      globalBucket.times.push(now);
      acct.times.push(now);
      accountBuckets.set(accountId, acct);
      return;
    }
    const oldest = Math.min(
      globalBucket.times[0] ?? now,
      acct.times[0] ?? now,
    );
    await sleep(Math.min(1_000, Math.max(50, oldest + WINDOW_MS - now)));
  }
}

export async function stitchstackPartnerPost(input: {
  url: string;
  apiKey: string;
  accountId: string;
  body: unknown;
}): Promise<Response> {
  let attempt = 0;
  for (;;) {
    await waitForSlot(input.accountId);
    const response = await fetch(input.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(input.body),
      cache: "no-store",
    });

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= MAX_ATTEMPTS - 1) return response;

    attempt += 1;
    const retryAfter = Number(response.headers.get("retry-after"));
    const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : Math.min(8_000, 250 * 2 ** attempt) + Math.floor(Math.random() * 200);
    await sleep(backoffMs);
  }
}
