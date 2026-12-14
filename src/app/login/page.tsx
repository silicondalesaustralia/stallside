import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import AdAttributionFields from "@/components/AdAttributionFields";
import BrandLockup from "@/components/BrandLockup";
import { HOME_BUTTON, HOME_HEADING_FONT } from "@/components/home/home-styles";
import { APP_NAME } from "@/lib/constants";
import { auth } from "@/lib/auth";
import { safeCallbackUrl } from "@/lib/login-callback";
import { requestLoginCode } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; unknown?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const callbackUrl = safeCallbackUrl(params.callbackUrl);
  const unknownEmail = params.unknown === "1";

  if (session?.user?.id) {
    redirect(callbackUrl);
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-[#faf9f5] text-[var(--field)]">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
        <BrandLockup size="md" />
        <h1 className={`${HOME_HEADING_FONT} mt-10 text-[36px] leading-[1.08] text-[var(--field)]`}>
          Owner sign in
        </h1>
        <p className="mt-3 text-base text-[var(--muted)]">
          Existing accounts only. We&apos;ll email a 6-digit code - no passwords.
        </p>
        {unknownEmail ? (
          <p className="mt-4 rounded-md border border-[var(--line)] bg-white px-3.5 py-3 text-sm text-[var(--field)]">
            No Vendl account for that email.{" "}
            <Link href="/signup" className="font-semibold text-[var(--leaf-dark)] underline">
              Get Free Account
            </Link>{" "}
            to sign up first.
          </p>
        ) : null}
        <form action={requestLoginCode} className="mt-8 flex w-full flex-col gap-4">
          <AdAttributionFields />
          {callbackUrl !== "/dashboard" ? (
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
          ) : null}
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium text-[var(--field)]">Email</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="you@farm.com"
              className="rounded-md border border-[var(--line)] bg-white px-3.5 py-3 text-base text-[var(--field)] outline-none ring-[var(--leaf)] focus:ring-2"
            />
          </label>
          <button type="submit" className={`${HOME_BUTTON} mt-2 w-full`}>
            Email me a code <ArrowRight aria-hidden className="size-4 shrink-0" />
          </button>
        </form>
        <p className="mt-6 text-sm text-[var(--muted)]">
          New here?{" "}
          <Link href="/signup" className="border-b border-current pb-0.5 font-medium text-[var(--field)] transition-colors hover:text-[var(--leaf)]">
            Get Free Account
          </Link>
        </p>
        <p className="mt-4 text-xs text-[var(--muted)]">{APP_NAME.toLowerCase()}.app</p>
      </main>
    </div>
  );
}
