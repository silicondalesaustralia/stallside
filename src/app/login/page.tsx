import { redirect } from "next/navigation";
import AdAttributionFields from "@/components/AdAttributionFields";
import BrandLockup from "@/components/BrandLockup";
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
    <main className="mx-auto flex min-h-full w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <BrandLockup />
      <h1 className="mt-8 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight text-[var(--field)]">
        Owner sign in
      </h1>
      <p className="mt-2 text-[var(--muted)]">
        Existing accounts only. We&apos;ll email a 6-digit code - no passwords.
      </p>
      {unknownEmail ? (
        <p className="mt-4 rounded-[var(--radius)] border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--field)]">
          No Vendl account for that email.{" "}
          <a href="/signup" className="font-semibold text-[var(--leaf-dark)] underline">
            Get Free Account
          </a>{" "}
          to sign up first.
        </p>
      ) : null}
      <form action={requestLoginCode} className="mt-8 flex w-full flex-col gap-4">
        <AdAttributionFields />
        {callbackUrl !== "/dashboard" ? (
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
        ) : null}
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-medium text-[var(--ink)]">Email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            placeholder="you@farm.com"
            className="rounded-[var(--radius)] border border-[var(--line)] bg-white px-3 py-2.5 text-base outline-none ring-[var(--leaf)] focus:ring-2"
          />
        </label>
        <button
          type="submit"
          className="rounded-[var(--radius-pill)] bg-[var(--leaf)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--leaf-dark)]"
        >
          Email me a code
        </button>
      </form>
      <p className="mt-6 text-sm text-[var(--muted)]">
        New here?{" "}
        <a href="/signup" className="font-semibold text-[var(--leaf-dark)] underline">
          Get Free Account
        </a>
      </p>
      <p className="mt-4 text-xs text-[var(--muted)]">{APP_NAME.toLowerCase()}.app</p>
    </main>
  );
}
