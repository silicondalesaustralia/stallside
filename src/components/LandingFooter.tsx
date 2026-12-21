import Link from "next/link";
import BrandLockup from "@/components/BrandLockup";
import FooterSellingFoodNav from "@/components/FooterSellingFoodNav";
import {
  FOOTER_SOCIALS,
  FooterSocialIcon,
} from "@/components/footer-socials";
import { APP_DOMAIN, APP_NAME } from "@/lib/constants";
import { HOME_SKOOL_URL } from "@/lib/home-page-copy";
import { FOOTER_SELL_NICHES } from "@/lib/sell/niche-links";

const linkClass =
  "text-sm text-[var(--ink-on-dark)]/75 transition-colors hover:text-[var(--ink-on-dark)]";

type FooterLink = { href: string; label: string; external?: boolean };

const PRODUCT: FooterLink[] = [
  { href: "/sell", label: "What you make" },
  { href: "/features", label: "Product Features" },
  { href: "/stall", label: "Stall" },
  { href: "/pre-orders", label: "Pre-orders" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/login", label: "Login" },
];

const COMPANY: FooterLink[] = [
  { href: "/about", label: "About" },
  { href: "/testimonials-and-gallery", label: "Testimonials & gallery" },
  { href: "/featured-on", label: "Featured on" },
  { href: "/farms-stand-news", label: "News" },
  { href: "/changelog", label: "Changelog" },
  { href: "/guides", label: "Guides" },
  { href: HOME_SKOOL_URL, label: "Join Our School", external: true },
  { href: HOME_SKOOL_URL, label: "Knowledge Base", external: true },
  { href: "/contact", label: "Contact" },
  { href: "/contact?subject=feature-request", label: "Feature request" },
];

const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/dmca", label: "DMCA" },
] as const;

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--ink-on-dark)]">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function LinkList({ items }: { items: readonly FooterLink[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((link) => (
        <li key={`${link.label}:${link.href}`}>
          {link.external ? (
            <a href={link.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {link.label}
            </a>
          ) : (
            <Link href={link.href} className={linkClass}>
              {link.label}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function LandingFooter() {
  return (
    <footer className="bg-[var(--field)] px-6 py-12 text-[var(--ink-on-dark)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <BrandLockup variant="dark" href="/" />
          <div className="flex items-center gap-3">
            <p className="text-sm text-[var(--ink-on-dark)]/70">{APP_DOMAIN}</p>
            {FOOTER_SOCIALS.map((social) => (
              <a
                key={social.href}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${APP_NAME} on ${social.label}`}
                className="text-[var(--ink-on-dark)]/70 transition-colors hover:text-[var(--ink-on-dark)]"
              >
                <FooterSocialIcon path={social.path} className="size-5" />
              </a>
            ))}
          </div>
        </div>

        <nav
          aria-label="Footer"
          className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5"
        >
          <FooterColumn title="Product">
            <LinkList items={PRODUCT} />
          </FooterColumn>
          <FooterColumn title="Sell your…">
            <LinkList items={FOOTER_SELL_NICHES} />
          </FooterColumn>
          <FooterColumn title="Company">
            <LinkList items={COMPANY} />
          </FooterColumn>
          <FooterColumn title="Selling food in your region">
            <FooterSellingFoodNav />
          </FooterColumn>
          <FooterColumn title="Legal">
            <LinkList items={LEGAL} />
          </FooterColumn>
        </nav>


        <div className="text-[var(--field)] [&_a]:text-[var(--field)] [&_a]:hover:text-[var(--field)] [&_img]:opacity-0">
          <a href="https://twelve.tools">Twelve Tools</a>
          <a href="https://indielaunch.dev/?ref=badge" target="_blank" rel="noopener">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://indielaunch.dev/badges/indielaunch-light.svg"
              alt="Featured on IndieLaunch"
            />
          </a>
          <a href="https://productwatch.io/products/vendl?utm_source=badge" target="_blank">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://productwatch.io/backend/api/v1/badge/featured?productId=63fdf7f7-d5da-4fe1-80d1-b9dfc45faafe&darkMode=false"
              alt="Vendl"
              width={200}
            />
          </a>
          <a href="https://fazier.com" target="_blank">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light"
              alt="Fazier badge"
            />
          </a>
        </div>
      </div>
    </footer>
  );
}
