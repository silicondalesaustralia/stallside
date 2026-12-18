import SocialComingSoon from "@/components/social/SocialComingSoon";
import SocialSubnav from "@/components/social/SocialSubnav";
import { ToastProvider } from "@/components/ui/Toast";
import { TradiesPostSocialWorkspaceProvider } from "@/components/tradiespost/TradiesPostSocialWorkspaceProvider";
import SocialCreditsPaywall from "@/components/social/credits/SocialCreditsPaywall";
import SocialCreditStatus from "@/components/social/credits/SocialCreditStatus";
import { socialAdminPreview } from "@/lib/beta-features";
import { loadOwnerSocialAccess, withSavedCard } from "@/lib/socialCredits/creditsView";
import { requireOwner } from "@/lib/session";
import "@/styles/tradiespost.css";

export const dynamic = "force-dynamic";

/**
 * Social is Coming soon for all owners until the new social partner setup ships.
 * Admin preview emails can still open the live Social kit for setup/testing.
 */
export default async function SocialLayout({ children }: { children: React.ReactNode }) {
  const { owner, user, impersonator } = await requireOwner();
  if (!socialAdminPreview(user.email, impersonator?.email)) {
    return (
      <>
        <SocialSubnav disabled />
        <SocialComingSoon />
      </>
    );
  }

  const access = await loadOwnerSocialAccess(owner.id);
  const paywall = access.canUseSocial ? null : await withSavedCard(access);
  return (
    <ToastProvider>
      <TradiesPostSocialWorkspaceProvider>
        <SocialSubnav
          aside={<SocialCreditStatus summary={access.summary} unlimited={access.unlimitedCredits} />}
        />
        <div data-tp-theme className="min-h-full text-tradiespost-text">
          {paywall ? <SocialCreditsPaywall view={paywall} locked /> : children}
        </div>
      </TradiesPostSocialWorkspaceProvider>
    </ToastProvider>
  );
}
