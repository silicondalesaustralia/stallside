import Link from "next/link";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import {
  publishStorefrontAction,
  unpublishStorefrontAction,
} from "@/app/dashboard/(gated)/website/actions";
import type { BusinessSiteUrl } from "@/lib/storefront/business-site-url";

export type StoreLink = { url: string; label: string };

const boxClass = "truncate rounded-lg border border-[var(--line)] bg-[var(--wash)] px-3 py-2.5";

export default function StandSiteUrlField({
  site,
  isPro,
  canPublish = false,
}: {
  site: BusinessSiteUrl | null;
  isPro: boolean;
  /** Pro + Website section — show Publish / Unpublish here. */
  canPublish?: boolean;
  /** @deprecated kept for call-site compatibility; shop URL comes from `site`. */
  storeLink?: StoreLink;
}) {
  const published = Boolean(site?.published);

  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{isPro ? "Your site URL" : "Your store link"}</span>
        {site ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              published
                ? "bg-[var(--ok)]/15 text-[var(--field)]"
                : "bg-[var(--surface)] text-[var(--muted)]"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${published ? "bg-[var(--ok)]" : "bg-[var(--muted)]"}`}
              aria-hidden
            />
            {published ? "Published" : "Not published"}
          </span>
        ) : null}
      </div>
      {site ? (
        <a href={site.url} target="_blank" rel="noreferrer" className={`${boxClass} text-[var(--leaf-dark)] underline`}>
          {site.label}
        </a>
      ) : (
        <span className={`${boxClass} text-[var(--muted)]`}>No store address yet</span>
      )}
      <span className="text-[var(--muted)]">
        {!isPro ? (
          <>
            Reserved Vendl subdomain (same shape as Web Studio). A live subdomain or custom domain
            needs{" "}
            <Link href="/dashboard/settings/billing" className="font-semibold text-[var(--field)] underline">
              Pro
            </Link>{" "}
            and Publish. Until then shoppers use your farmstand link (vendl.app/s/…).
          </>
        ) : site?.customDomain ? (
          <>
            Your connected custom domain{published ? " is live." : " — publish when the site is ready."}{" "}
            <Link href="/dashboard/website/domains" className="underline">
              Manage domain
            </Link>
          </>
        ) : published ? (
          <>
            Your Vendl subdomain is live. Unpublish anytime; farmstand links (vendl.app/s/…) keep
            working.{" "}
            <Link href="/dashboard/website/domains" className="underline">
              Connect a custom domain
            </Link>
          </>
        ) : (
          <>
            Your Vendl subdomain. Publish to make the subdomain live (custom domains also need Pro).
            Until then shoppers use your farmstand link (vendl.app/s/…). Build in{" "}
            <Link href="/dashboard/website/web-studio" className="underline">
              Web Studio
            </Link>
            , then publish here.
          </>
        )}
      </span>
      {canPublish && site ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {published ? (
            <>
              <form action={publishStorefrontAction}>
                <button type="submit" className={dashCtaClass}>
                  Publish changes
                </button>
              </form>
              <form action={unpublishStorefrontAction}>
                <button
                  type="submit"
                  className="rounded-full border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--field)]"
                >
                  Unpublish
                </button>
              </form>
            </>
          ) : (
            <form action={publishStorefrontAction}>
              <button type="submit" className={dashCtaClass}>
                Publish site
              </button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
