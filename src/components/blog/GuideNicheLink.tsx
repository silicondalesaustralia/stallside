import Link from "next/link";
import { nicheForGuide } from "@/lib/sell/niche-links";

export default function GuideNicheLink({ slug }: { slug: string }) {
  const niche = nicheForGuide(slug);
  if (!niche) return null;
  return (
    <p className="mt-8 text-base leading-relaxed text-[var(--ink)]">
      Ready to take orders? See{" "}
      <Link href={niche.href} className="font-semibold text-[var(--leaf-dark)] underline-offset-2 hover:underline">
        {niche.label}
      </Link>
      .
    </p>
  );
}
