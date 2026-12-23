const PLACEHOLDER_DOMAINS = new Set([
  "example.com",
  "example.net",
  "example.org",
  "localhost",
]);

/** True for guest placeholders and other addresses that must never go to Resend. */
export function isUndeliverableEmail(email: string | null | undefined): boolean {
  const value = email?.trim().toLowerCase() ?? "";
  const at = value.lastIndexOf("@");
  if (at < 1 || at === value.length - 1) return true;
  const domain = value.slice(at + 1);
  if (domain.endsWith(".invalid") || domain.endsWith(".test") || domain.endsWith(".example")) {
    return true;
  }
  return PLACEHOLDER_DOMAINS.has(domain);
}
