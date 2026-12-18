import DashboardMobileNav from "@/components/DashboardMobileNav";
import DashboardNav from "@/components/DashboardNav";
import { loadDashboardSetupAlerts } from "@/lib/load-dashboard-setup-alerts";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { prisma } from "@/lib/prisma";
import { websiteSectionEnabledFor } from "@/lib/website/access";
import { socialAdminPreview } from "@/lib/beta-features";
import type { BusinessOption } from "@/lib/selected-business";
import { getAuthSession } from "@/lib/session";

export default async function DashboardNavWithUnread({
  ownerId,
  businesses,
  selectedBusinessId,
  stripeAccountId,
  stripeChargesEnabled,
  variant,
}: {
  ownerId: string;
  businesses: BusinessOption[];
  selectedBusinessId: string | null;
  stripeAccountId: string | null;
  stripeChargesEnabled: boolean;
  variant: "sidebar" | "mobile";
}) {
  const session = await getAuthSession();
  // Social stays "Soon" in the nav for everyone except admin preview accounts.
  const social = socialAdminPreview(session?.user?.email, session?.impersonator?.email);
  const [unreadNotifications, setupAlerts, pro] = await Promise.all([
    prisma.notification.count({
      where: { ownerId, status: "OPEN" },
    }),
    loadDashboardSetupAlerts({
      ownerId,
      businessCount: businesses.length,
      selectedStandId: selectedBusinessId,
      stripeAccountId,
      stripeChargesEnabled,
    }),
    ownerIdHasProAccess(ownerId),
  ]);
  const navAccess = { website: websiteSectionEnabledFor(ownerId), social, pro };

  if (variant === "mobile") {
    return (
      <DashboardMobileNav
        businesses={businesses}
        selectedBusinessId={selectedBusinessId}
        unreadNotifications={unreadNotifications}
        setupAlerts={setupAlerts}
        navAccess={navAccess}
      />
    );
  }

  return (
    <DashboardNav
      businesses={businesses}
      selectedBusinessId={selectedBusinessId}
      unreadNotifications={unreadNotifications}
      setupAlerts={setupAlerts}
      navAccess={navAccess}
    />
  );
}
