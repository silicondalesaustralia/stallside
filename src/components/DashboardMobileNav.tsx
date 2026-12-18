"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import BrandLockup from "@/components/BrandLockup";
import DashboardBusinessSelect from "@/components/DashboardBusinessSelect";
import MobileNavLinkItem from "@/components/MobileNavLinkItem";
import UpgradeNavLink from "@/components/UpgradeNavLink";
import SkoolNavLink from "@/components/SkoolNavLink";
import StitchstackAnalyticsNavLink from "@/components/StitchstackAnalyticsNavLink";
import SupportNavLink from "@/components/SupportNavLink";
import { dashLinkActive, mobileTabs, visibleNavGroups, WHY_PRO_PATH, type NavAccess } from "@/components/dash-nav-links";
import {
  setupNavBadge,
  type DashboardSetupAlerts,
} from "@/lib/dashboard-setup-alerts";
import type { BusinessOption } from "@/lib/selected-business";

export default function DashboardMobileNav({
  businesses,
  selectedBusinessId,
  unreadNotifications,
  setupAlerts,
  navAccess,
}: {
  businesses: BusinessOption[];
  selectedBusinessId: string | null;
  unreadNotifications?: number;
  setupAlerts: DashboardSetupAlerts;
  navAccess: NavAccess;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--panel)] print:hidden md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <BrandLockup href="/dashboard" size="sm" />
          <button
            type="button"
            aria-expanded={open}
            aria-controls="dash-more-menu"
            onClick={() => setOpen((v) => !v)}
            className="relative rounded-full bg-[var(--field)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-on-dark)]"
          >
            {open ? "Close" : "More"}
            {!open && (setupAlerts.needsStripe || (unreadNotifications ?? 0) > 0) ? (
              <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[var(--gone)]" />
            ) : null}
          </button>
        </div>
      </header>

      {open ? (
        <div className="fixed inset-0 z-50 print:hidden md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-[var(--field)]/55"
            onClick={() => setOpen(false)}
          />
          <div
            id="dash-more-menu"
            className="absolute right-3 top-3 w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl bg-[var(--field)] p-4 shadow-lg [color-scheme:dark]"
          >
            <DashboardBusinessSelect
              businesses={businesses}
              selectedId={selectedBusinessId}
              tone="dark"
              needsBusiness={setupAlerts.needsBusiness}
            />
            <nav className="mt-3 max-h-[70vh] overflow-y-auto border-t border-white/10 pt-3">
              {navAccess.pro ? null : (
                <UpgradeNavLink active={pathname.startsWith(WHY_PRO_PATH)} onNavigate={() => setOpen(false)} />
              )}
              {visibleNavGroups(navAccess.website, navAccess.social, navAccess.pro).map((group, index) => (
                <div key={group.heading ?? `group-${index}`} className={index > 0 ? "mt-2" : undefined}>
                  {group.heading ? (
                    <p className="px-2 pb-0.5 pt-1 text-xs font-semibold text-[var(--marigold)]/85">
                      {group.heading}
                    </p>
                  ) : null}
                  {group.links.map((link) => (
                    <MobileNavLinkItem
                      key={link.href}
                      link={link}
                      badge={setupNavBadge(link.href, setupAlerts, unreadNotifications)}
                      onNavigate={() => setOpen(false)}
                    />
                  ))}
                </div>
              ))}
              <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                <SkoolNavLink />
                <StitchstackAnalyticsNavLink />
                <MobileNavLinkItem
                  link={{ href: "/dashboard/settings", label: "Account" }}
                  onNavigate={() => setOpen(false)}
                />
                <SupportNavLink />
              </div>
            </nav>
          </div>
        </div>
      ) : null}

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--field)]/20 bg-[var(--field)] pb-[env(safe-area-inset-bottom)] print:hidden md:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5 gap-0.5 px-1 py-2">
          {mobileTabs.map((tab) => {
            const active = dashLinkActive(pathname, tab.href);
            const badge = setupNavBadge(
              tab.href,
              setupAlerts,
              unreadNotifications,
            );
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  className={`relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-medium sm:text-[11px] ${
                    active
                      ? "text-[var(--ink-on-dark)]"
                      : "text-[var(--ink-on-dark)]/55"
                  }`}
                >
                  {badge && badge > 0 ? (
                    <span className="absolute right-1 top-1 size-2 rounded-full bg-[var(--gone)]" />
                  ) : null}
                  <span
                    className={`size-1.5 rounded-full ${
                      active ? "bg-[var(--marigold)]" : "bg-transparent"
                    }`}
                  />
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
