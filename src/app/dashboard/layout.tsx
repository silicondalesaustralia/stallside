import type { Metadata } from "next";
import { Suspense } from "react";
import DashboardNavWithUnread from "@/components/DashboardNavWithUnread";
import ImpersonationBanner from "@/components/ImpersonationBanner";
import OwnerPushRegister from "@/components/OwnerPushRegisterLazy";
import StripeSetupBanner from "@/components/StripeSetupBanner";
import TrialDaysBadge from "@/components/TrialDaysBadge";
import V2AnnouncementBanner from "@/components/V2AnnouncementBanner";
import { redirectBetaOwnerToBetaApp } from "@/lib/beta-handoff";
import { loadStripeSetupBanner } from "@/lib/load-stripe-setup-banner";
import { requireOwner } from "@/lib/session";
import { paidAccessDaysRemaining } from "@/lib/owner-trial";
import { resolveSelectedBusiness } from "@/lib/selected-business";
import { countAppDevices } from "@/lib/push-devices";
import SupplyForOthersLink from "@/components/SupplyForOthersLink";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { owner, user, impersonator } = await requireOwner();
  await redirectBetaOwnerToBetaApp({
    userId: user.id,
    betaFeatures: owner.betaFeatures,
    impersonated: Boolean(impersonator),
  });
  const access = { email: user.email, role: user.role };
  const paidDays = paidAccessDaysRemaining(owner, access);
  const [{ businesses, selected }, appDevices] = await Promise.all([
    resolveSelectedBusiness(owner.id),
    countAppDevices(owner.id),
  ]);
  const stripeSetupBanner = await loadStripeSetupBanner({
    ownerId: owner.id,
    businessCount: businesses.length,
    stripeAccountId: owner.stripeAccountId,
    stripeChargesEnabled: owner.stripeChargesEnabled,
    billingCurrency: owner.billingCurrency,
  });

  return (
    <div className="flex min-h-full flex-1 bg-[var(--wash)] print:bg-white">
      <Suspense fallback={null}>
        <DashboardNavWithUnread
          ownerId={owner.id}
          businesses={businesses}
          selectedBusinessId={selected?.id ?? null}
          stripeAccountId={owner.stripeAccountId}
          stripeChargesEnabled={owner.stripeChargesEnabled}
          variant="sidebar"
        />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col pb-28 print:pb-0 md:pb-0">
        <OwnerPushRegister
          pushAlertsEnabled={owner.pushAlertsEnabled && !impersonator && appDevices === 0}
        />
        <Suspense fallback={null}>
          <DashboardNavWithUnread
            ownerId={owner.id}
            businesses={businesses}
            selectedBusinessId={selected?.id ?? null}
            stripeAccountId={owner.stripeAccountId}
            stripeChargesEnabled={owner.stripeChargesEnabled}
            variant="mobile"
          />
        </Suspense>
        {impersonator ? (
          <ImpersonationBanner
            targetEmail={user.email ?? owner.contactEmail}
            adminEmail={impersonator.email}
          />
        ) : null}
        <V2AnnouncementBanner />
        <div className="mx-auto w-full max-w-[86rem] flex-1 px-4 py-6 print:max-w-none print:px-0 print:py-0 md:px-6 md:py-8">
          {stripeSetupBanner ? (
            <StripeSetupBanner banner={stripeSetupBanner} ownerId={owner.id} />
          ) : null}
          {paidDays != null ? (
            <TrialDaysBadge daysLeft={paidDays} mode="paid" />
          ) : null}
          <SupplyForOthersLink userId={user.id} />
          {children}
        </div>
      </div>
    </div>
  );
}
