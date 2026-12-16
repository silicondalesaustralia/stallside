import { STITCHSTACK_APP_URL } from "@/lib/stitchstack-constants";
import { TRACKING_FIELD_BY_KEY } from "@/lib/website/tracking/fields";
import type { TrackingIdKey, TrackingIds } from "@/lib/website/tracking/types";
import InstallCheckButton from "./InstallCheckButton";
import { liveStatusText } from "./tags-data";
import { tagsCardClass, tagsSecondaryButton } from "./tags-styles";

export default function TagsValidateCard({
  sitePublished,
  inSync,
  liveIds,
  testUrl,
  stitchstackLive,
}: {
  sitePublished: boolean;
  inSync: boolean;
  liveIds: TrackingIds;
  testUrl: string;
  stitchstackLive: boolean;
}) {
  const checkLinks = (Object.keys(liveIds) as TrackingIdKey[])
    .map((key) => TRACKING_FIELD_BY_KEY.get(key))
    .filter((f): f is NonNullable<typeof f> => Boolean(f?.checkUrl));
  const hasPlatformLinks = stitchstackLive || checkLinks.length > 0;
  return (
    <section className={tagsCardClass}>
      <h2 className="font-semibold text-[var(--field)]">Validate your tags</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">{liveStatusText(sitePublished, inSync)}</p>
      <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm">
        <li>
          <span className="font-medium">Check installation.</span> Vendl loads your homepage and confirms
          each live tag — including Stitchstack — is there.
          <div className="mt-2">
            <InstallCheckButton />
          </div>
        </li>
        <li>
          <span className="font-medium">Watch events fire.</span> Test mode shows which tags loaded and
          each event sent as you browse and add to cart.
          <div className="mt-2">
            <a
              href={testUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${tagsSecondaryButton} inline-block`}
            >
              Open website in test mode
            </a>
          </div>
        </li>
        <li>
          <span className="font-medium">Confirm on each platform.</span>
          {!hasPlatformLinks ? (
            <span className="text-[var(--muted)]">
              {" "}
              Links appear here once Stitchstack or tags are live.
            </span>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-2">
              {stitchstackLive ? (
                <li>
                  <a
                    href={STITCHSTACK_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[var(--field)] underline"
                  >
                    Stitchstack Analytics
                  </a>
                </li>
              ) : null}
              {checkLinks.map((f) => (
                <li key={f.key}>
                  <a
                    href={f.checkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[var(--field)] underline"
                  >
                    {f.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </li>
      </ol>
    </section>
  );
}
