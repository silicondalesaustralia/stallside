# Vendl admin MCP

Super-admin MCP at `/api/mcp`. Cursor connects with a Bearer token created in `/admin/mcp`.

## Connect

1. Sign in as a platform admin.
2. Open `/admin/mcp` and create a token. Copy it once.
3. Add this Cursor MCP config, with the token in the header:

```json
{
  "mcpServers": {
    "vendl-admin": {
      "url": "https://vendl.app/api/mcp",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
    }
  }
}
```

Requests without a live token return 401. Revoke tokens on the same page.

## What the agent can do

Reads: SaaS overview, owners, users, stands, orders, billing snapshot, invites, affiliates, AI usage, emails, gallery, blogs, marketing pages, robots, sitemap, and owner-account inspect by `ownerId`.

Writes: blog drafts and authors, marketing page copy/SEO/HTML, robots.txt, sitemap extras, and gallery.

Out of scope: billing changes, refunds, delete owner, cookie login-as, owner storefront editing.

## Marketing CMS

`/admin/pages` and `/admin/seo` edit the same records. Empty CMS fields fall back to the coded page. robots.txt always disallows `/admin`, `/dashboard`, `/api`, and `/login`.
