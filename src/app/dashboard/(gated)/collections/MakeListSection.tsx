import Link from "next/link";
import type { MakeListSkuWithRecipe } from "@/lib/collections/make-list-production";

const linkClass = "underline text-[var(--leaf-dark)]";

/** What to make (and where deliveries go) for one pre-order page or cycle. */
export default function MakeListSection({
  skus,
  suburbs,
}: {
  skus: MakeListSkuWithRecipe[];
  suburbs: { name: string; count: number }[];
}) {
  const hasProducts = skus.some((s) => s.productId);

  return (
    <section className="dash-card px-4 py-3">
      <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--muted)]">Make list</h2>
      {skus.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--muted)]">No items</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          {skus.map((s) => (
            <li
              key={`${s.productId ?? "none"}:${s.name}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[var(--wash)] px-3 py-2"
            >
              <span>
                <span className="font-semibold tabular-nums">{s.qty}×</span> {s.name}
              </span>
              {s.productId ? (
                <span className="flex flex-wrap gap-x-3 text-xs font-semibold">
                  {s.recipeId ? (
                    <>
                      <Link href={`/dashboard/production/recipes/${s.recipeId}`} className={linkClass}>
                        Recipe
                      </Link>
                      <Link
                        href={`/dashboard/production?recipe=${encodeURIComponent(s.recipeId)}`}
                        className={linkClass}
                      >
                        Record batch
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link href="/dashboard/production/recipes#new" className={linkClass}>
                        Add recipe
                      </Link>
                      <Link href="/dashboard/production" className={linkClass}>
                        Record batch
                      </Link>
                    </>
                  )}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {suburbs.length > 0 ? (
        <p className="mt-2 text-sm text-[var(--muted)]">
          Deliveries: {suburbs.map((s) => `${s.count} in ${s.name}`).join(", ")}
        </p>
      ) : null}
      {hasProducts ? (
        <p className="mt-2 text-sm text-[var(--muted)]">
          Order materials in{" "}
          <Link href="/dashboard/production/materials" className={linkClass}>
            Materials
          </Link>
          .
        </p>
      ) : null}
    </section>
  );
}
