import Link from "next/link";
import ViewOnSiteLink from "@/components/dashboard/ViewOnSiteLink";

export default function BusinessPageHeader({
  standId,
  name,
  publicUrl,
}: {
  standId: string;
  name: string;
  publicUrl: string;
  /** @deprecated publish status lives under Your store link */
  publicLabel?: string;
  isPublished?: boolean;
  canPublish?: boolean;
}) {
  return (
    <div>
      <p className="text-sm text-[var(--muted)]">
        <Link href="/dashboard/businesses" className="underline">
          My Businesses
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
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
