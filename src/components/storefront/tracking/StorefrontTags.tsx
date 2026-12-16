import { hasAnyTracking } from "@/lib/website/tracking/config";
import { parseCustomHeadCode } from "@/lib/website/tracking/custom-code";
import { loadLiveStorefrontTracking, tagsRequestContext } from "@/lib/website/tracking/load-live";
import { loadLiveStitchstackPixel } from "@/lib/stitchstack-pixel";
import StorefrontTagsRuntime from "./StorefrontTagsRuntime";

/**
 * The seller's tags & pixels. Only on their subdomain or custom domain, never on
 * vendl.app/shop/… (shares an origin with the dashboard), in previews or the editor.
 */
export default async function StorefrontTags({ slug }: { slug: string }) {
  const ctx = await tagsRequestContext();
  if (!ctx.enabled) return null;
  const [tracking, stitchstack] = await Promise.all([
    loadLiveStorefrontTracking(slug),
    loadLiveStitchstackPixel(slug),
  ]);
  const stitchstackLive = Boolean(stitchstack?.enabled && stitchstack.scriptSrc);
  const hasTags = Boolean(tracking && hasAnyTracking(tracking));
  // Without tags, only mount for test mode so the debug panel can show Stitchstack too.
  if (!hasTags && !ctx.debug) return null;

  return (
    <StorefrontTagsRuntime
      config={{
        ids: tracking?.ids ?? {},
        consentMode: tracking?.consentMode ?? "eu",
        customScripts: parseCustomHeadCode(tracking?.customHead ?? "").scripts,
        euVisitor: ctx.euVisitor,
        debug: ctx.debug,
        privacyHref: "/privacy",
        stitchstackLive,
      }}
    />
  );
}
