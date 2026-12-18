import Link from "next/link";
import ViewOnSiteLink from "@/components/dashboard/ViewOnSiteLink";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import {
  publishStorefrontAction,
  unpublishStorefrontAction,
} from "@/app/dashboard/(gated)/website/actions";

export default function BusinessPageHeader({
  standId,
  name,
  publicUrl,
  publicLabel,
  isPublished,
  canPublish,
}: {
  standId: string;
  name: string;
  publicUrl: string;
  publicLabel: string;
  isPublished: boolean;
  /** Pro + Website section; otherwise show status with a Studio link. */
  canPublish: boolean;
}) {
  return (
    <div>
      <p className="text-sm text-[var(--muted)]">
        <Link href="/dashboard/businesses" className="underline">
          My Businesses
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <p className="text-[var(--muted)]">
              Your site:{" "}
              <a
                href={publicUrl}
                className="text-[var(--leaf-dark)] underline"
                target="_blank"
                rel="noreferrer"
              >
                {publicLabel}
              </a>
            </p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                isPublished
                  ? "bg-[var(--ok)]/15 text-[var(--field)]"
                  : "bg-[var(--surface)] text-[var(--muted)]"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  isPublished ? "bg-[var(--ok)]" : "bg-[var(--muted)]"
                }`}
                aria-hidden
              />
              {isPublished ? "Published" : "Not published"}
            </span>
            {canPublish ? (
              isPublished ? (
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
              )
            ) : null}
          </div>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
            {isPublished
              ? "Your website is live on this address. Unpublish anytime to take it offline — your farmstand link keeps working. To edit the site, open "
              : "Make sure you’re happy with your website before you publish. Until then, shoppers use your farmstand link. Build and preview in "}
            <Link
              href="/dashboard/website/web-studio"
              className="font-medium text-[var(--leaf-dark)] underline"
            >
              Web Studio
            </Link>
            {isPublished
              ? "."
              : ", then publish here when you’re ready — your subdomain (or custom domain) goes live."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViewOnSiteLink href={publicUrl} />
          <Link
            href={`/dashboard/qr/business/${standId}`}
            className="rounded-lg bg-[var(--leaf)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--leaf-dark)]"
          >
            QR &amp; print
          </Link>
        </div>
      </div>
    </div>
  );
}
