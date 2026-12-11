"use client";

import { useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { HOME_BUTTON, HOME_TEXT_LINK } from "@/components/home/home-styles";
import { requestLoginCode, verifyLoginCode } from "../actions";

type LoginCodeFormProps = {
  email: string;
  callbackUrl?: string;
};

function isNextRedirect(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "digest" in error &&
    String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")
  );
}

export default function LoginCodeForm({
  email,
  callbackUrl = "/dashboard",
}: LoginCodeFormProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onVerify(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await verifyLoginCode(formData);
        if (!result.ok) {
          setMessage(result.error);
          return;
        }
        // Full page load so the session cookie is on the next document request.
        window.location.assign(result.redirectTo);
      } catch (error) {
        if (isNextRedirect(error)) throw error;
        setMessage("Could not sign in. Try again.");
      }
    });
  }

  function onResend(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      try {
        await requestLoginCode(formData);
      } catch (error) {
        if (isNextRedirect(error)) throw error;
        setMessage("Could not resend code. Try again.");
      }
    });
  }

  return (
    <div className="mt-8 flex w-full flex-col gap-6">
      <form action={onVerify} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-semibold text-[var(--field)]">6-digit code</span>
          <input
            type="text"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            required
            placeholder="123456"
            className="rounded-md border border-[var(--line)] bg-white px-3.5 py-3 text-center text-2xl tracking-[0.3em] text-[var(--field)] outline-none ring-[var(--leaf)] focus:ring-2"
          />
        </label>
        {message ? <p className="text-sm text-red-700">{message}</p> : null}
        <button type="submit" disabled={pending} className={`${HOME_BUTTON} mt-2 w-full disabled:opacity-60`}>
          {pending ? "Signing in…" : "Sign in"} <ArrowRight aria-hidden className="size-4" />
        </button>
      </form>
      <form action={onResend}>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <button
          type="submit"
          disabled={pending}
          className={`${HOME_TEXT_LINK} disabled:opacity-60`}
        >
          Resend code
        </button>
      </form>
    </div>
  );
}
