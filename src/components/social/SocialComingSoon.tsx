import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { SOCIAL_SOON_FEATURES } from "@/components/social-soon-features";

const PLATFORMS: { name: string; icon: ReactNode }[] = [
  {
    name: "Facebook",
    icon: (
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <path
          fill="#1877F2"
          d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.54-4.7 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.5 0-1.96.93-1.96 1.89v2.26h3.34l-.53 3.49h-2.81V24C19.61 23.09 24 18.1 24 12.07"
        />
      </svg>
    ),
  },
  {
    name: "Instagram",
    icon: (
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <defs>
          <radialGradient id="ig" cx="30%" cy="107%" r="150%">
            <stop offset="0%" stopColor="#fdf497" />
            <stop offset="5%" stopColor="#fdf497" />
            <stop offset="45%" stopColor="#fd5949" />
            <stop offset="60%" stopColor="#d6249f" />
            <stop offset="90%" stopColor="#285AEB" />
          </radialGradient>
        </defs>
        <rect width="24" height="24" rx="6" fill="url(#ig)" />
        <circle cx="12" cy="12" r="5" fill="none" stroke="#fff" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1.2" fill="#fff" />
      </svg>
    ),
  },
  {
    name: "TikTok",
    icon: (
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <path
          fill="#000"
          d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .56.04.82.12V9.01a6.28 6.28 0 0 0-.82-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.72a8.2 8.2 0 0 0 4.78 1.52V6.79a4.85 4.85 0 0 1-1.01-.1z"
        />
      </svg>
    ),
  },
  {
    name: "YouTube",
    icon: (
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <path
          fill="#FF0000"
          d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8Z"
        />
        <path fill="#fff" d="m9.6 15.6 6.2-3.6-6.2-3.6v7.2Z" />
      </svg>
    ),
  },
  {
    name: "Pinterest",
    icon: (
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <circle cx="12" cy="12" r="12" fill="#E60023" />
        <path
          fill="#fff"
          d="M12.3 4.5c-4.1 0-6.2 2.9-6.2 5.4 0 1.5.6 2.8 1.8 3.3.2.1.4 0 .4-.2l.2-.7c.1-.2 0-.3-.1-.5-.4-.4-.6-1-.6-1.8 0-2.3 1.7-4.4 4.5-4.4 2.5 0 3.8 1.5 3.8 3.5 0 2.6-1.2 4.9-2.9 4.9-1 0-1.7-.8-1.4-1.8.3-1.1.8-2.4.8-3.2 0-.7-.4-1.4-1.2-1.4-1 0-1.7 1-1.7 2.3 0 .8.3 1.4.3 1.4l-1.1 4.7c-.3 1.4 0 3.1 0 3.3 0 .1.1.1.2 0 .1-.1 1-1.3 1.4-2.6l.5-2.1c.3.5 1.1 1 2 1 2.6 0 4.4-2.4 4.4-5.6 0-2.4-2-4.6-5.1-4.6Z"
        />
      </svg>
    ),
  },
  {
    name: "X",
    icon: (
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <path
          fill="#000"
          d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"
        />
      </svg>
    ),
  },
];

export default function SocialComingSoon() {
  return (
    <section className="dash-card flex max-w-3xl flex-col gap-8 p-6">
      <div>
        <span className="inline-flex rounded-full bg-[var(--wash)] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
          Coming soon
        </span>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
          Social posts, made from your shop
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          We&apos;re finishing a new social setup that plugs into Vendl the same way our other
          partner tools do. The features below stay the same — you&apos;ll still create,
          schedule and publish from your shop.
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          Platforms
        </p>
        <ul className="mt-3 flex flex-wrap gap-4">
          {PLATFORMS.map((platform) => (
            <li
              key={platform.name}
              className="flex flex-col items-center gap-1.5 text-xs font-medium text-[var(--field)]"
            >
              {platform.icon}
              <span>{platform.name}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          What you&apos;ll get
        </p>
        <ul className="mt-3 space-y-2.5">
          {SOCIAL_SOON_FEATURES.map((feature) => (
            <li key={feature} className="flex gap-2.5 text-sm text-[var(--field)]">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--leaf)]" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-sm text-[var(--muted)]">
        There&apos;s nothing to set up yet. This page will open once Social is ready for your
        account.
      </p>
    </section>
  );
}
