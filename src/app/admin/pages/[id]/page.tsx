import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import { HTML_OVERRIDE_PATHS } from "@/lib/marketing-cms/defaults";
import { saveMarketingPageAction, setMarketingPageStatusAction } from "../actions";

export default async function AdminMarketingPageEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { saved, error } = await searchParams;
  const page = await prisma.marketingPage.findUnique({ where: { id } });
  if (!page) notFound();
  const allowHtml = page.kind === "CUSTOM" || HTML_OVERRIDE_PATHS.has(page.path);

  return (
    <main className="flex flex-col gap-6">
      <p className="text-sm text-[var(--muted)]">
        <Link href="/admin/pages" className="underline">Pages</Link>
      </p>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{page.title || page.path}</h1>
        <p className="mt-1 text-[var(--muted)]">{page.path}</p>
      </div>
      {saved ? <p className="text-sm text-[var(--leaf-dark)]">Saved.</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <form action={saveMarketingPageAction} className="dash-card grid gap-3 p-5">
        <input type="hidden" name="id" value={page.id} />
        <input type="hidden" name="path" value={page.path} />
        <label className="grid gap-1 text-sm">Title
          <input name="title" defaultValue={page.title} className="rounded-lg border border-[var(--line)] px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">SEO title
          <input name="seoTitle" defaultValue={page.seoTitle} className="rounded-lg border border-[var(--line)] px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">SEO description
          <textarea name="seoDescription" defaultValue={page.seoDescription} rows={3} className="rounded-lg border border-[var(--line)] px-3 py-2" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="noindex" defaultChecked={page.noindex} />
          Hide from search
        </label>
        {page.path === "/" ? (
          <label className="grid gap-1 text-sm">Home copy JSON
            <textarea name="copyJson" defaultValue={JSON.stringify(page.copy, null, 2)} rows={12} className="rounded-lg border border-[var(--line)] px-3 py-2 font-mono text-xs" />
          </label>
        ) : null}
        {allowHtml ? (
          <label className="grid gap-1 text-sm">Body HTML
            <textarea name="bodyHtml" defaultValue={page.bodyHtml} rows={12} className="rounded-lg border border-[var(--line)] px-3 py-2 font-mono text-xs" />
          </label>
        ) : null}
        <button type="submit" className={dashCtaClass}>Save</button>
      </form>

      {page.kind === "CUSTOM" ? (
        <form action={setMarketingPageStatusAction}>
          <input type="hidden" name="id" value={page.id} />
          <input type="hidden" name="path" value={page.path} />
          <input type="hidden" name="status" value={page.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED"} />
          <button type="submit" className="rounded-full border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold">
            {page.status === "PUBLISHED" ? "Unpublish" : "Publish"}
          </button>
        </form>
      ) : null}
    </main>
  );
}
