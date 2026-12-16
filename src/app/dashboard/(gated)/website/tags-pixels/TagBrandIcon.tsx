import { TAG_BRAND_MARKS } from "./tag-brand-marks";

/** Coloured brand mark for a Tags & Pixels row or detail header. */
export default function TagBrandIcon({
  slug,
  className = "size-8",
}: {
  slug: string;
  className?: string;
}) {
  const mark = TAG_BRAND_MARKS[slug];
  if (!mark) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--wash)] text-xs font-bold text-[var(--muted)] ${className}`}
        aria-hidden
      >
        ?
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/5 ${className}`}
      style={{ background: mark.bg }}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-[70%]" role="img">
        {mark.paths.map((p) => (
          <path key={p.d} d={p.d} fill={p.fill} />
        ))}
      </svg>
    </span>
  );
}
