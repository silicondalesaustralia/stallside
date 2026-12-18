import { getFontPair } from "@/lib/website/brand-looks";
import { selfHostedFontHrefs } from "@/lib/storefront/self-hosted-font-href";

/** Loads curated font-pair + site fonts via same-origin proxy (no browser → Google). */
export default function StorefrontFontLoader({
  fontPairId,
  extraHrefs = [],
}: {
  fontPairId?: string | null;
  extraHrefs?: string[];
}) {
  const hrefs = selfHostedFontHrefs([getFontPair(fontPairId)?.googleFontsHref, ...extraHrefs]);
  return (
    <>
      {hrefs.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
    </>
  );
}
