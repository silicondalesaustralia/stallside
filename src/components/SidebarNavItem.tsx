import Link from "next/link";
import DashNavIcon from "@/components/DashNavIcon";
import ProNavChip from "@/components/ProNavChip";
import { WHY_PRO_PATH } from "@/components/dash-nav-links";

/** One clickable sidebar link with its icon and optional alert badge. */
export default function SidebarNavItem({
  href,
  label,
  collapsed,
  active,
  badge,
  proLocked,
}: {
  href: string;
  label: string;
  collapsed: boolean;
  active: boolean;
  badge?: number;
  proLocked?: boolean;
}) {
  const destination = proLocked ? WHY_PRO_PATH : href;
  return (
    <Link
      href={destination}
      title={collapsed ? label : undefined}
      className={`flex items-center rounded-lg transition-colors duration-200 ${
        collapsed ? "justify-center px-2 py-2" : "gap-3 px-3 py-2"
      } ${
        active
          ? "bg-white/12 text-[var(--ink-on-dark)]"
          : "text-[var(--ink-on-dark)]/70 hover:bg-white/10 hover:text-[var(--ink-on-dark)]"
      }`}
    >
      <span className={`relative ${active ? "text-[var(--marigold)]" : undefined}`}>
        <DashNavIcon href={href} />
        {badge && badge > 0 ? (
          <span className="absolute -right-1 -top-1 size-2 rounded-full bg-[var(--gone)]" />
        ) : null}
      </span>
      {collapsed ? null : (
        <span className="flex flex-1 items-center justify-between gap-2">
          <span className="truncate text-sm">{label}</span>
          {proLocked ? <ProNavChip /> : null}
          {badge && badge > 0 ? (
            <span className="flex size-5 items-center justify-center rounded-full bg-[var(--gone)] text-[10px] font-semibold text-white">
              {badge > 9 ? "9+" : badge}
            </span>
          ) : null}
        </span>
      )}
    </Link>
  );
}
