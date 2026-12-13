/** Directories and roundups where Vendl is featured. Add badges here. */
export type FeaturedOnBadge = {
  href: string;
  imgSrc: string;
  alt: string;
  width: number;
  height: number;
  rel?: string;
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
];
