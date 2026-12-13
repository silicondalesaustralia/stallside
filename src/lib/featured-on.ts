/** Directories and roundups where Vendl is featured. Add badges here. */
export type FeaturedOnBadge = {
  href: string;
  imgSrc: string;
  alt: string;
  width: number;
  height?: number;
  rel?: string;
  target?: "_blank";
};

export const FAZIER_FEATURED_BADGE: FeaturedOnBadge = {
  href: "https://fazier.com/launches/vendl.app",
  imgSrc:
    "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light",
  alt: "Fazier badge",
  width: 250,
  target: "_blank",
  rel: "noopener noreferrer",
};

export const FEATURED_ON_BADGES: readonly FeaturedOnBadge[] = [
  {
    href: "https://thesaasdir.com/product/vendl?ref=badge",
    imgSrc: "https://thesaasdir.com/badge/vendl.svg",
    alt: "Featured on TheSaaSDir",
    width: 160,
    height: 44,
    rel: "dofollow",
  },
  FAZIER_FEATURED_BADGE,
];
