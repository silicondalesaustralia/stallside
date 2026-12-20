import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import { createMarketingPageAction } from "./actions";

export default async function AdminPagesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdmin();
  const { error } = await searchParams;
  const pages = await prisma.marketingPage.findMany({
    orderBy: [{ kind: "asc" }, { path: "asc" }],
  });

  return (
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Pages</h1>
        <p className="mt-1 text-[var(--muted)]">
          Edit marketing SEO, home copy, legal HTML, and custom pages.
        </p>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <form action={createMarketingPageAction} className="dash-card grid gap-3 p-5">
        <h2 className="text-lg font-semibold">New custom page</h2>
        <input name="path" placeholder="/makers" className="rounded-lg border border-[var(--line)] px-3 py-2" />
        <input name="title" placeholder="Title" className="rounded-lg border border-[var(--line)] px-3 py-2" />
        <input name="seoTitle" placeholder="SEO title" className="rounded-lg border border-[var(--line)] px-3 py-2" />
        <input name="seoDescription" placeholder="SEO description" className="rounded-lg border border-[var(--line)] px-3 py-2" />
        <textarea name="bodyHtml" rows={4} placeholder="HTML body" className="rounded-lg border border-[var(--line)] px-3 py-2" />
        <button type="submit" className={dashCtaClass}>Create draft</button>
      </form>

      <ul className="dash-card divide-y divide-[var(--line)] px-5">
        {pages.map((page) => (
          <li key={page.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
            <div>
              <Link href={`/admin/pages/${page.id}`} className="font-semibold underline">
                {page.title || page.path}
              </Link>
              <p className="text-[var(--muted)]">
                {page.path} · {page.kind.toLowerCase()} · {page.status.toLowerCase()}
                {page.noindex ? " · noindex" : ""}
              </p>
            </div>
            <Link href={page.path} className="text-[var(--leaf-dark)] underline">View</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
