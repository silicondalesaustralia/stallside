# Vendl × Stitchstack Analytics — partner SSO (social-kit)

Vendl dashboard nav **Stitchstack Analytics** → server handoff → Stitchstack GA4/GSC (gated free).

## Vendl wiring (done on `feature/social-kit`)

| Piece | Path |
|-------|------|
| Nav | `StitchstackAnalyticsNavLink` → `/dashboard/analytics/stitchstack` |
| Handoff route | `GET /dashboard/analytics/stitchstack` (first connect also backfills orders) |
| Sync now | `POST /dashboard/analytics/stitchstack/sync` |
| Hourly cron | `GET /api/cron/stitchstack-sync` (`0 * * * *`) |
| Real-time order push | `hookStitchstackOrderSync` on paid / refund / balance paths |
| Client | `src/lib/stitchstack.ts` → `POST {STITCHSTACK_APP_URL}/api/partners/vendl/ensure-account` |
| Orders | `src/lib/stitchstack-orders-sync.ts` → `POST …/orders` (≤500/batch, retries, rate limits) |

### Env (Vendl / beta)

```bash
STITCHSTACK_APP_URL=https://stitchstack.app
STITCHSTACK_PARTNER_API_KEY=<same value as Stitchstack VENDL_PARTNER_API_KEY>
```

If the key is unset, the route redirects to `https://stitchstack.app` (old behaviour).

### Identity sent

| Field | Value |
|-------|--------|
| `external_account_id` | Vendl `owner.id` |
| `external_user_id` | Vendl `user.id` |
| `email` / `name` | Session user |
| `business_name` | Selected stand name (fallback owner business name) |
| `site_url` | Stand `websiteUrl` or public storefront URL |
| `role` | `owner` |
| Impersonation | Login-as (admin-only) **may** SSO and **Sync now** as the seller workspace. |

## Stitchstack side

See Stitchstack repo `docs/partners/vendl-analytics-sso.md`. Requires:

1. Deploy partner API + migration `20261120_vendl_partner`
2. `VENDL_PARTNER_API_KEY` on Stitchstack matching Vendl’s key
