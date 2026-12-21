const STAGING_HOSTS = new Set(["staging.vendl.app", "stagingv2.vendl.app"]);

function normalizeHost(hostname: string | null | undefined): string {
  return (hostname ?? "").trim().toLowerCase().replace(/\.$/, "").replace(/:\d+$/, "");
}

/** Staging marketing and seller hosts that must stay out of the index. */
export function isNoindexStagingHost(hostname: string | null | undefined): boolean {
  const host = normalizeHost(hostname);
  if (!host) return false;
  if (STAGING_HOSTS.has(host) || host === "www.staging.vendl.app" || host === "www.stagingv2.vendl.app") {
    return true;
  }
  return host.endsWith(".stagingv2.vendl.app") || host.endsWith(".staging.vendl.app");
}

/** Staging apex hosts stay crawlable so Google can see the noindex header. */
export function isCrawlableStagingHost(hostname: string | null | undefined): boolean {
  const host = normalizeHost(hostname);
  return (
    STAGING_HOSTS.has(host) ||
    host === "www.staging.vendl.app" ||
    host === "www.stagingv2.vendl.app"
  );
}
