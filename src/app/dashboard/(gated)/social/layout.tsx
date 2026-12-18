import SocialComingSoon from "@/components/social/SocialComingSoon";
import { requireOwner } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Social stays Coming soon for every owner while we move to a partner social setup.
 * Feature set on the page stays the same; the underlying integration will change.
 */
export default async function SocialLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  void children;
  return <SocialComingSoon />;
}
