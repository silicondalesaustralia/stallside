import Link from "next/link";
import { auth } from "@/lib/auth";

type StartFreeNavLinkProps = {
  variant?: "hero" | "marketing";
};

const STYLES = {
  hero: "rounded-[10px] bg-[var(--leaf)] px-3 py-1.5 text-xs font-medium whitespace-nowrap text-white transition-colors duration-150 hover:bg-[var(--leaf-dark)] sm:px-4 sm:py-2 sm:text-sm",
  marketing:
    "rounded-[10px] bg-[var(--leaf)] px-3 py-1.5 text-xs font-medium whitespace-nowrap text-white transition-colors duration-150 hover:bg-[var(--leaf-dark)] sm:px-4 sm:py-2 sm:text-sm",
} as const;

/** Primary signup CTA for cold visitors; hidden when already signed in. */
export default async function StartFreeNavLink({
  variant = "marketing",
}: StartFreeNavLinkProps) {
  const session = await auth();
  if (session?.user?.id) return null;

  return (
    <Link href="/signup" className={STYLES[variant]}>
      Get Free Account
    </Link>
  );
}
