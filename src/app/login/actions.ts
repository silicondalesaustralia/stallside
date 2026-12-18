"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { issueLoginOtp, RateLimitError } from "@/lib/login-otp";
import { safeCallbackUrl } from "@/lib/login-callback";
import {
  getOpenLifetimeInvite,
} from "@/lib/lifetime-invite";
import { attributionFromFormData } from "@/lib/ad-attribution";
import { referralIntentData } from "@/lib/affiliate/ref-cookie";
import { isBillingCurrency } from "@/lib/saas-pricing";
import { requireAgeConfirmed } from "@/lib/signup-age";
import type { Prisma } from "@/generated/prisma/client";

function normalizeEmail(raw: FormDataEntryValue | null) {
  return String(raw ?? "")
    .trim()
    .toLowerCase();
}

function otpSendError(error: unknown): Error {
  if (error instanceof RateLimitError) return error;
  console.error("Login OTP send failed", error);
  return new Error("Could not send sign-in code. Try again in a moment.");
}

export async function requestLoginCode(formData: FormData) {
  const email = normalizeEmail(formData.get("email"));
  if (!email || !email.includes("@")) {
    throw new Error("Enter a valid email address.");
  }
  const callbackUrl = safeCallbackUrl(String(formData.get("callbackUrl") ?? ""));

  // Login is existing accounts only. New owners must use /signup so pixels fire.
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!existing) {
    const qs = new URLSearchParams({ unknown: "1" });
    if (callbackUrl !== "/dashboard") qs.set("callbackUrl", callbackUrl);
    redirect(`/login?${qs.toString()}`);
  }

  try {
    await issueLoginOtp(email);
  } catch (error) {
    throw otpSendError(error);
  }

  const codeQs = new URLSearchParams({ email });
  if (callbackUrl !== "/dashboard") {
    codeQs.set("callbackUrl", callbackUrl);
  }
  redirect(`/login/code?${codeQs.toString()}`);
}

export async function verifyLoginCode(formData: FormData): Promise<
  | { error: string; ok?: undefined; redirectTo?: undefined }
  | { ok: true; redirectTo: string; error?: undefined }
> {
  const email = normalizeEmail(formData.get("email"));
  const code = String(formData.get("code") ?? "").trim();
  const callbackUrl = safeCallbackUrl(String(formData.get("callbackUrl") ?? ""));
  if (!email || !email.includes("@")) {
    return { error: "Enter a valid email address." };
  }
  if (!/^\d{6}$/.test(code.replace(/\s+/g, ""))) {
    return { error: "Enter the 6-digit code from your email." };
  }

  try {
    const result = await signIn("otp", {
      email,
      code: code.replace(/\s+/g, ""),
      redirect: false,
    });
    if (result?.error) {
      return { error: "That code is wrong or expired. Request a new one." };
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "That code is wrong or expired. Request a new one." };
    }
    console.error("Login OTP verify failed", error);
    return { error: "Could not sign in. Try again." };
  }

  // Client does a full navigation (Safari breaks on server-action redirects here).
  return { ok: true, redirectTo: callbackUrl };
}

/** Signup: name + email → Free account intent, then email code. */
export async function requestSignup(formData: FormData) {
  requireAgeConfirmed(formData);
  const email = normalizeEmail(formData.get("email"));
  const name = String(formData.get("name") ?? "").trim();
  if (!email || !email.includes("@")) {
    throw new Error("Enter a valid email address.");
  }
  if (name.length < 2) {
    throw new Error("Enter your name.");
  }

  const adAttribution = attributionFromFormData(formData);
  const referral = await referralIntentData();

  await prisma.signupIntent.upsert({
    where: { email },
    create: {
      email,
      name,
      ...referral,
      ...(adAttribution
        ? { adAttribution: adAttribution as Prisma.InputJsonValue }
        : {}),
    },
    update: {
      name,
      inviteToken: null,
      ...referral,
      ...(adAttribution
        ? { adAttribution: adAttribution as Prisma.InputJsonValue }
        : {}),
    },
  });

  try {
    await issueLoginOtp(email);
  } catch (error) {
    throw otpSendError(error);
  }

  redirect(
    `/login/code?email=${encodeURIComponent(email)}&callbackUrl=${encodeURIComponent(signupCompleteUrl(formData))}`,
  );
}

/** Pro signups land on the welcome page with a "Continue to Pro" step. */
function signupCompleteUrl(formData: FormData): string {
  if (formData.get("plan") !== "pro") return "/signup-complete";
  const qs = new URLSearchParams({ plan: "pro" });
  const currency = String(formData.get("currency") ?? "");
  if (isBillingCurrency(currency)) qs.set("currency", currency);
  if (formData.get("interval") === "year") qs.set("interval", "year");
  return `/signup-complete?${qs.toString()}`;
}

/** Free for Life invite: name + email → claim invite, then email code. */
export async function requestLifetimeSignup(formData: FormData) {
  requireAgeConfirmed(formData);
  const email = normalizeEmail(formData.get("email"));
  const name = String(formData.get("name") ?? "").trim();
  const token = String(formData.get("inviteToken") ?? "").trim();
  if (!token) {
    throw new Error("This invite link is invalid.");
  }
  if (!email || !email.includes("@")) {
    throw new Error("Enter a valid email address.");
  }
  if (name.length < 2) {
    throw new Error("Enter your name.");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new Error("That email already has an account. Sign in instead.");
  }

  const invite = await getOpenLifetimeInvite(token);
  if (!invite) {
    throw new Error(
      "This invite link is full or invalid. Ask for a new link if you still need access.",
    );
  }

  const adAttribution = attributionFromFormData(formData);
  const referral = await referralIntentData();

  await prisma.signupIntent.upsert({
    where: { email },
    create: {
      email,
      name,
      inviteToken: token,
      ...referral,
      ...(adAttribution
        ? { adAttribution: adAttribution as Prisma.InputJsonValue }
        : {}),
    },
    update: {
      name,
      inviteToken: token,
      ...referral,
      ...(adAttribution
        ? { adAttribution: adAttribution as Prisma.InputJsonValue }
        : {}),
    },
  });

  try {
    await issueLoginOtp(email);
  } catch (error) {
    throw otpSendError(error);
  }

  redirect(
    `/login/code?email=${encodeURIComponent(email)}&callbackUrl=${encodeURIComponent("/signup-complete")}`,
  );
}

export async function logout() {
  await signOut({ redirectTo: "/" });
}
