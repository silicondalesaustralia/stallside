import Link from "next/link";
import { auth } from "@/lib/auth";

type OwnerAuthLinkProps = {
  /** Visual style for the nav pill / text link */
  variant?: "hero" | "marketing" | "footer";
};

const STYLES = {
  hero: "px-2 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--ink-on-dark)]/80 transition-colors duration-150 hover:text-[var(--ink-on-dark)] sm:px-2.5 sm:text-sm",
  marketing:
    "px-2 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--muted)] transition-colors duration-150 hover:text-[var(--field)] sm:px-2.5 sm:text-sm",
  footer: "hover:text-[var(--ink-on-dark)]",
} as const;

/** Owner login when signed out; Dashboard when a session cookie is present. */
export default async function OwnerAuthLink({
  variant = "marketing",
}: OwnerAuthLinkProps) {
  const session = await auth();
  const signedIn = Boolean(session?.user?.id);

  return (
    <Link href={signedIn ? "/dashboard" : "/login"} className={STYLES[variant]}>
      {signedIn ? "Dashboard" : "Owner login"}
    </Link>
  );
}
