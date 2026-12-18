import { dashCtaClass } from "@/components/DashPrimaryCta";
import {
  publishStorefrontAction,
  unpublishStorefrontAction,
} from "@/app/dashboard/(gated)/website/actions";
import PublishLockedNote from "@/components/website/PublishLockedNote";

type Props = {
  isPublished: boolean;
  liveUrl: string;
  readyToPublish: boolean;
  flash?: { published?: boolean; unpublished?: boolean };
  publishLocked?: { createHref: string; editorHref: string };
};

const bigCta = `${dashCtaClass} px-6 py-3.5 text-base`;
const bigSecondary =
  "inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-white px-6 py-3.5 text-base font-semibold text-[var(--field)] hover:bg-[var(--surface)]";

/** Always-visible Publish / Unpublish controls at the top of Web Studio. */
export default function WebStudioPublishBar({
  isPublished,
  liveUrl,
  readyToPublish,
  flash,
  publishLocked,
}: Props) {
  return (
    <section className="dash-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-base font-semibold text-[var(--field)]">
          <span
            className={`size-2.5 shrink-0 rounded-full ${
              isPublished ? "bg-[var(--ok)]" : "bg-[var(--muted)]"
            }`}
            aria-hidden
          />
          {isPublished ? "Website is live" : "Website not published"}
        </p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {isPublished
            ? "Your subdomain (or custom domain) is public. Unpublish to take it offline; your farmstand link keeps working."
            : "Your farmstand link stays public. Publish when the site is ready — then your subdomain goes live."}
        </p>
        {flash?.published ? (
          <p className="mt-2 text-sm font-medium text-[var(--ok)]">Published — your site is live.</p>
        ) : null}
        {flash?.unpublished ? (
          <p className="mt-2 text-sm font-medium text-[var(--ok)]">
            Unpublished — subdomain is offline; farmstand still works.
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        {isPublished ? (
          <>
            <a href={liveUrl} target="_blank" rel="noreferrer" className={bigSecondary}>
              View live site
            </a>
            <form action={publishStorefrontAction}>
              <button type="submit" className={bigCta}>
                Publish changes
              </button>
            </form>
            <form action={unpublishStorefrontAction}>
              <button type="submit" className={bigSecondary}>
                Unpublish
              </button>
            </form>
          </>
        ) : publishLocked ? (
          <PublishLockedNote {...publishLocked} />
        ) : (
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <form action={publishStorefrontAction}>
              <button type="submit" className={bigCta} disabled={!readyToPublish}>
                Publish site
              </button>
            </form>
            {!readyToPublish ? (
              <p className="max-w-xs text-xs text-[var(--muted)] sm:text-right">
                Finish the checklist above, then publish to go live on your subdomain.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
