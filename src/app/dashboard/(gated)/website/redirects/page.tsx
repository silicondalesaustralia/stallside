import WebsiteFormError from "@/components/website/WebsiteFormError";
import PageHeader from "@/components/dashboard/ui/PageHeader";
import { secondaryButtonClass } from "@/components/dashboard/ui/button-styles";
import ProUpgradeCard from "@/components/dashboard/ProUpgradeCard";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { requireOwner } from "@/lib/session";
import { ensureStorefront } from "@/lib/catalogue/storefront";
import { extractStorefrontRedirects } from "@/lib/studio/redirects";
import { publishStorefrontRedirects } from "./actions";
import RedirectAddForm from "./RedirectAddForm";
import RedirectsTable from "./RedirectsTable";

export default async function WebsiteSeoRedirectsPage({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    deleted?: string;
    published?: string;
    error?: string;
  }>;
}) {
  const { owner } = await requireOwner();
  const sp = await searchParams;
  if (!(await ownerIdHasProAccess(owner.id))) {
    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-5 pb-12">
        <PageHeader title="URL redirects" />
        <ProUpgradeCard eyebrow="URL redirects">
          Send old links to new pages when you rename a product or page, so customers and Google never hit a dead
          end. Included with Vendl Pro.
        </ProUpgradeCard>
      </main>
    );
  }
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const redirects = extractStorefrontRedirects(storefront.draftConfig);
  const published = extractStorefrontRedirects(storefront.publishedConfig);

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-5 pb-12">
      <PageHeader
        title="URL redirects"
        subtitle={
          <>
            Send old storefront paths to a new page after you change a slug. Paths are relative to your shop (e.g.{" "}
            <code>/products/old-name</code>). &quot;Publish redirects only&quot; makes just this list live; other
            website edits stay in your draft. Publishing your website also publishes redirects. Permanent (301)
            redirects can stick in the browser after you disable them — try a private window to verify.
          </>
        }
        actions={
          <form action={publishStorefrontRedirects}>
            <button type="submit" className={secondaryButtonClass}>
              Publish redirects only
            </button>
          </form>
        }
      />

      {sp.saved ? (
        <p className="text-sm font-medium text-[var(--ok)]">Redirect saved.</p>
      ) : null}
      {sp.deleted ? (
        <p className="text-sm font-medium text-[var(--ok)]">Redirect deleted.</p>
      ) : null}
      {sp.published ? (
        <p className="text-sm font-medium text-[var(--ok)]">
          Redirects published to the live site.
        </p>
      ) : null}
      <WebsiteFormError
        error={sp.error}
        fallback={
          sp.error === "duplicate"
            ? "A redirect already exists for that from path."
            : sp.error === "not_published"
              ? "Publish your website first, then you can publish redirects."
              : "From must be a storefront path like /products/slug (a full shop URL is fine — we keep the path). To can be a path or https URL."
        }
      />

      <RedirectAddForm />

      {redirects.length === 0 && published.length > 0 ? (
        <div className="dash-card flex flex-col gap-3 px-4 py-6 text-sm">
          <p className="font-medium text-[var(--field)]">
            Draft is empty, but {published.length} redirect
            {published.length === 1 ? " is" : "s are"} still live on the site.
          </p>
          <p className="text-[var(--muted)]">
            Click &quot;Publish redirects only&quot; to clear them from the live storefront.
          </p>
          <ul className="font-mono text-xs text-[var(--muted)]">
            {published.map((r) => (
              <li key={r.id}>
                {r.fromPath} → {r.toPath}
                {r.enabled ? "" : " (disabled)"}
              </li>
            ))}
          </ul>
        </div>
      ) : redirects.length === 0 ? (
        <div className="dash-card px-4 py-10 text-center text-sm text-[var(--muted)]">No redirects yet.</div>
      ) : (
        <RedirectsTable redirects={redirects} published={published} />
      )}
    </main>
  );
}
