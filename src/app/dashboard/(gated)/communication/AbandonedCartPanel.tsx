import Link from "next/link";
import StatusPill from "@/components/dashboard/ui/StatusPill";

type Seq = {
  id: string;
  name: string;
  enabled: boolean;
  updatedAt: Date;
  _count: { steps: number };
};

export default function AbandonedCartPanel({ sequences }: { sequences: Seq[] }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">Abandoned cart</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Remind shoppers who started checkout and left without paying. Linear steps for now.
        </p>
      </div>
      {sequences.length === 0 ? (
        <div className="dash-card px-4 py-10 text-center text-sm text-[var(--muted)]">
          No sequence yet.{" "}
          <Link href="/dashboard/communication/abandoned-cart" className="underline">
            Set one up
          </Link>
          .
        </div>
      ) : (
        <ul className="dash-card divide-y divide-[var(--line)] overflow-hidden">
          {sequences.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <Link
                  href="/dashboard/communication/abandoned-cart"
                  className="font-semibold hover:underline"
                >
                  {s.name}
                </Link>
                <p className="text-xs text-[var(--muted)]">
                  {s._count.steps} step{s._count.steps === 1 ? "" : "s"} · updated{" "}
                  {s.updatedAt.toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusPill
                  label={s.enabled ? "On" : "Off"}
                  tone={s.enabled ? "success" : "neutral"}
                />
                <Link
                  href="/dashboard/communication/abandoned-cart"
                  className="text-sm font-semibold text-[var(--leaf)] hover:underline"
                >
                  Edit
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
