const BLOCKED_KEYS = new Set([
  "accessTokenEnc",
  "refreshTokenEnc",
  "access_token",
  "refresh_token",
  "id_token",
  "tokenHash",
  "stripePaymentMethodId",
  "squareCardId",
  "manageToken",
  "opsLookupToken",
  "inviteToken",
  "sessionToken",
  "token",
  "passwordHash",
  "otpHash",
  "cardLast4",
  "cardBrand",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}

export function redactAdminPayload<T>(value: T): T {
  return redactValue(value) as T;
}

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactValue);
  if (value instanceof Date) return value.toISOString();
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (BLOCKED_KEYS.has(key) || key.endsWith("Enc") || key.toLowerCase().includes("password")) {
      continue;
    }
    out[key] = redactValue(nested);
  }
  return out;
}

export function jsonToolResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(redactAdminPayload(data), null, 2) }],
  };
}

export function errorToolResult(message: string) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: message }],
  };
}
