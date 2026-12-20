import { requireAdmin } from "@/lib/session";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import { loadPlatformSeo } from "@/lib/marketing-cms/seo-settings";
import { savePlatformSeoAction } from "./actions";

function Field({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: string[];
}) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <textarea
        name={name}
        defaultValue={value.join("\n")}
        rows={8}
        className="rounded-lg border border-[var(--line)] px-3 py-2 font-mono text-xs"
      />
    </label>
  );
}

export default async function AdminSeoPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireAdmin();
  const { saved } = await searchParams;
  const seo = await loadPlatformSeo();
  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">SEO</h1>
        <p className="mt-1 text-[var(--muted)]">
          robots.txt and sitemap extras for vendl.app. /admin, /dashboard, /api and /login stay blocked.
        </p>
      </div>
      {saved ? <p className="text-sm text-[var(--leaf-dark)]">Saved.</p> : null}
      <form action={savePlatformSeoAction} className="dash-card grid gap-4 p-5">
        <Field name="robotsAllow" label="robots allow" value={seo.robotsAllow} />
        <Field name="robotsDisallow" label="robots disallow" value={seo.robotsDisallow} />
        <Field name="sitemapExtraPaths" label="sitemap extra paths" value={seo.sitemapExtraPaths} />
        <Field name="sitemapExcludePaths" label="sitemap exclude paths" value={seo.sitemapExcludePaths} />
        <button type="submit" className={dashCtaClass}>Save SEO</button>
      </form>
    </main>
  );
}
