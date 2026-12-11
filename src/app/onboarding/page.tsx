import { ArrowRight } from "lucide-react";
import BrandLockup from "@/components/BrandLockup";
import { HOME_BUTTON, HOME_HEADING_FONT } from "@/components/home/home-styles";
import { completeOnboarding } from "./actions";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

const INPUT_CLASS =
  "rounded-md border border-[var(--line)] bg-white px-3.5 py-3 text-base text-[var(--field)] outline-none ring-[var(--leaf)] focus:ring-2";

export default async function OnboardingPage() {
  const user = await requireUser();
  const existing = await prisma.owner.findUnique({ where: { userId: user.id } });
  if (existing) redirect("/dashboard");

  return (
    <div className="flex min-h-full flex-1 flex-col bg-[#faf9f5] text-[var(--field)]">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
        <BrandLockup size="md" />
        <h1 className={`${HOME_HEADING_FONT} mt-10 text-[36px] leading-[1.08] text-[var(--field)]`}>
          Set up your business
        </h1>
        <p className="mt-3 text-base text-[var(--muted)]">One quick step before your dashboard.</p>
        <form action={completeOnboarding} className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium text-[var(--field)]">Business / farm name</span>
            <input
              name="businessName"
              required
              defaultValue={user.name ?? ""}
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium text-[var(--field)]">Contact email</span>
            <input
              name="contactEmail"
              type="email"
              required
              defaultValue={user.email ?? ""}
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            <span className="font-medium text-[var(--field)]">Phone (optional)</span>
            <input
              name="contactPhone"
              className={INPUT_CLASS}
            />
          </label>
          <button type="submit" className={`${HOME_BUTTON} mt-2 w-full`}>
            Continue <ArrowRight aria-hidden className="size-4 shrink-0" />
          </button>
        </form>
      </main>
    </div>
  );
}
