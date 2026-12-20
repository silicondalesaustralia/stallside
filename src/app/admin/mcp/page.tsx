import { requireAdmin } from "@/lib/session";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import { listAdminMcpTokens } from "@/lib/admin-mcp/token-store";
import { appBaseUrl } from "@/lib/app-url";
import { createAdminMcpTokenAction, revokeAdminMcpTokenAction } from "./actions";

export default async function AdminMcpPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  await requireAdmin();
  const { created } = await searchParams;
  const tokens = await listAdminMcpTokens();
  const endpoint = `${appBaseUrl()}/api/mcp`;
  const snippet = `{
  "mcpServers": {
    "vendl-admin": {
      "url": "${endpoint}",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
    }
  }
}`;

  return (
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">MCP</h1>
        <p className="mt-1 text-[var(--muted)]">
          Connect Cursor to Vendl admin. Tokens are shown once and stored as hashes.
        </p>
      </div>
      <section className="dash-card space-y-2 p-5 text-sm">
        <p>Endpoint: <code>{endpoint}</code></p>
        <p>{tokens.some((token) => !token.revokedAt) ? "A live token exists." : "No live token yet."}</p>
        <pre className="overflow-x-auto rounded-lg bg-[var(--panel)] p-3 text-xs">{snippet}</pre>
      </section>
      {created ? (
        <section className="dash-card space-y-2 p-5">
          <h2 className="text-lg font-semibold">Copy this token now</h2>
          <code className="block break-all text-sm">{created}</code>
        </section>
      ) : null}
      <form action={createAdminMcpTokenAction} className="dash-card flex flex-wrap items-end gap-3 p-5">
        <label className="grid gap-1 text-sm">
          Name
          <input name="name" defaultValue="Cursor" className="rounded-lg border border-[var(--line)] px-3 py-2" />
        </label>
        <button type="submit" className={dashCtaClass}>Create token</button>
      </form>
      <ul className="dash-card divide-y divide-[var(--line)] px-5">
        {tokens.map((token) => (
          <li key={token.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
            <div>
              <p className="font-semibold">{token.name}</p>
              <p className="text-[var(--muted)]">
                Created {token.createdAt.toLocaleString("en-AU")}
                {token.lastUsedAt ? ` · last used ${token.lastUsedAt.toLocaleString("en-AU")}` : ""}
                {token.revokedAt ? " · revoked" : ""}
              </p>
            </div>
            {token.revokedAt ? null : (
              <form action={revokeAdminMcpTokenAction}>
                <input type="hidden" name="id" value={token.id} />
                <button type="submit" className="rounded-full border border-[var(--line)] px-3 py-1.5 font-semibold">
                  Revoke
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
