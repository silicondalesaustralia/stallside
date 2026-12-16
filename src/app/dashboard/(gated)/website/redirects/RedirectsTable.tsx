import DataTable, { cellClass, type DataColumn } from "@/components/dashboard/ui/DataTable";
import StatusPill from "@/components/dashboard/ui/StatusPill";
import {
  normalizeRedirectFromPath,
  type StorefrontRedirect,
} from "@/lib/studio/redirects";
import { publishOneStorefrontRedirect } from "./actions";
import { deleteStorefrontRedirect, toggleStorefrontRedirect } from "./row-actions";

const COLUMNS: DataColumn[] = [
  { label: "From" },
  { label: "To" },
  { label: "Type", hideBelow: "md" },
  { label: "Status" },
  { label: "Live site", hideBelow: "sm" },
  { label: "", align: "right" },
];

const muted = "text-[var(--muted)]";

function displayFromPath(path: string) {
  return normalizeRedirectFromPath(path) ?? path;
}

function isLive(r: StorefrontRedirect, published: StorefrontRedirect[]) {
  const from = displayFromPath(r.fromPath);
  return published.some((p) => {
    const pFrom = displayFromPath(p.fromPath);
    return (
      pFrom === from &&
      p.toPath === r.toPath &&
      p.enabled === r.enabled &&
      p.code === r.code
    );
  });
}

export default function RedirectsTable({
  redirects,
  published,
}: {
  redirects: StorefrontRedirect[];
  published: StorefrontRedirect[];
}) {
  const unpublishedCount = redirects.filter((r) => !isLive(r, published)).length;
  return (
    <DataTable
      columns={COLUMNS}
      footer={
        unpublishedCount > 0
          ? `${unpublishedCount} unpublished redirect${unpublishedCount === 1 ? "" : "s"}`
          : `${redirects.length} redirect${redirects.length === 1 ? "" : "s"}`
      }
    >
      {redirects.map((r) => {
        const live = isLive(r, published);
        return (
          <tr key={r.id} className="align-middle">
            <td className={`${cellClass(COLUMNS[0])} max-w-[220px] truncate font-mono text-xs`}>
              {displayFromPath(r.fromPath)}
            </td>
            <td className={`${cellClass(COLUMNS[1])} max-w-[220px] truncate font-mono text-xs`}>
              {r.toPath}
            </td>
            <td className={`${cellClass(COLUMNS[2])} whitespace-nowrap ${muted}`}>
              {r.code === 301 ? "Permanent (301)" : "Temporary (302)"}
            </td>
            <td className={cellClass(COLUMNS[3])}>
              {r.enabled ? (
                <StatusPill label="Enabled" tone="success" />
              ) : (
                <StatusPill label="Disabled" tone="neutral" />
              )}
            </td>
            <td className={`${cellClass(COLUMNS[4])} whitespace-nowrap ${muted}`}>
              {live ? "Live" : "Draft only"}
            </td>
            <td className={cellClass(COLUMNS[5])}>
              <div className="flex items-center justify-end gap-3 whitespace-nowrap text-sm">
                {!live ? (
                  <form action={publishOneStorefrontRedirect}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="font-semibold text-[var(--leaf-dark)] underline">
                      Publish
                    </button>
                  </form>
                ) : null}
                <form action={toggleStorefrontRedirect}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="font-semibold text-[var(--leaf-dark)] underline">
                    {r.enabled ? "Disable" : "Enable"}
                  </button>
                </form>
                <form action={deleteStorefrontRedirect}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="font-semibold text-[var(--gone)] underline">
                    Delete
                  </button>
                </form>
              </div>
            </td>
          </tr>
        );
      })}
    </DataTable>
  );
}
