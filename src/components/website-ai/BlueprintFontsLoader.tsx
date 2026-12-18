import { BLUEPRINT_FONT_PAIRS } from "@/lib/website/blueprints/font-pairs";
import { toSelfHostedFontHref } from "@/lib/storefront/self-hosted-font-href";

/** Preload blueprint fonts via same-origin proxy for the style gallery. */
export default function BlueprintFontsLoader() {
  return (
    <>
      {BLUEPRINT_FONT_PAIRS.map((pair) => {
        const href = toSelfHostedFontHref(pair.googleFontsHref);
        return href ? <link key={pair.id} rel="stylesheet" href={href} /> : null;
      })}
    </>
  );
}
