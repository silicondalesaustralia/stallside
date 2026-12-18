/**
 * Turn off Cloudflare managed robots.txt / Bot Preference Sync for the SaaS zone.
 * Wrangler cannot change zone Bot Management — use the Cloudflare API instead.
 *
 * Requires CLOUDFLARE_API_TOKEN (Zone Bot Management Edit) + CLOUDFLARE_ZONE_ID.
 * Usage: npx tsx scripts/cf-disable-managed-robots.ts [--dry-run]
 */
import "dotenv/config";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  if (!token || !zoneId) {
    console.error("Need CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID");
    process.exit(1);
  }

  const url = `https://api.cloudflare.com/client/v4/zones/${zoneId}/bot_management`;
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  const getRes = await fetch(url, { headers });
  const getJson = (await getRes.json()) as {
    success?: boolean;
    errors?: { message: string }[];
    result?: Record<string, unknown>;
  };
  if (!getRes.ok || !getJson.success) {
    console.error("GET failed", getRes.status, getJson.errors ?? getJson);
    process.exit(1);
  }

  const before = getJson.result ?? {};
  console.log(
    JSON.stringify(
      {
        before: {
          is_robots_txt_managed: before.is_robots_txt_managed,
          bot_preference_sync_enabled: before.bot_preference_sync_enabled,
          ai_bots_protection: before.ai_bots_protection,
          ai_search: before.ai_search,
          ai_training: before.ai_training,
          ai_user: before.ai_user,
        },
      },
      null,
      2,
    ),
  );

  const body = {
    is_robots_txt_managed: false,
    bot_preference_sync_enabled: false,
    // Allow AI search/agent crawlers at the edge; our robots.txt still blocks noisy scrapers.
    ai_bots_protection: "disabled",
    ai_search: "disabled",
    ai_training: "disabled",
    ai_user: "disabled",
  };

  if (dryRun) {
    console.log(JSON.stringify({ dryRun: true, wouldPut: body }, null, 2));
    return;
  }

  const putRes = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify(body),
  });
  const putJson = (await putRes.json()) as {
    success?: boolean;
    errors?: { message: string }[];
    result?: Record<string, unknown>;
  };
  if (!putRes.ok || !putJson.success) {
    console.error("PUT failed", putRes.status, putJson.errors ?? putJson);
    process.exit(1);
  }

  const after = putJson.result ?? {};
  console.log(
    JSON.stringify(
      {
        after: {
          is_robots_txt_managed: after.is_robots_txt_managed,
          bot_preference_sync_enabled: after.bot_preference_sync_enabled,
          ai_bots_protection: after.ai_bots_protection,
          ai_search: after.ai_search,
          ai_training: after.ai_training,
          ai_user: after.ai_user,
        },
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
