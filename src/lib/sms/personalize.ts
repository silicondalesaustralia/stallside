/**
 * SMS marketing personalisation tokens for campaigns.
 * Only {{firstName}} is supported in Phase 4.
 */

const FIRST_NAME_RE = /\{\{\s*firstName\s*\}\}/gi;

export function customerFirstName(name: string | null | undefined): string {
  const raw = (name ?? "").trim();
  if (!raw) return "there";
  const first = raw.split(/\s+/)[0] ?? "";
  return first || "there";
}

export function personalizeSmsBody(template: string, vars: { firstName: string }): string {
  return template.replace(FIRST_NAME_RE, vars.firstName);
}

export function previewPersonalizedSmsBody(
  template: string,
  sampleFirstName = "Alex",
): string {
  return personalizeSmsBody(template, { firstName: sampleFirstName });
}
