import {
  HOME_BUTTON,
  HOME_BUTTON_OUTLINE,
  HOME_BUTTON_SMALL,
} from "@/components/home/home-styles";

export const HOME_PRODUCERS_LP_PATH = "/lp/home-producers";

/** Base CTA href; inbound UTMs/click ids are merged by LpCtaParamScript. */
export const HOME_PRODUCERS_SIGNUP_HREF = "/signup?utm_content=lp-home-producers";

export const HOME_PRODUCERS_TESTIMONIALS_ID = "testimonials";

export const HOME_PRODUCERS_COPY = {
  ctaLabel: "Get My Free Account",
  testimonialsLabel: "See testimonials",
  headerCtaLabel: "Get Free Account",
  freePriceLabel: "$0/month on Free",
  reassurance: "No monthly fee on the Free plan. Your online shop is included.",
} as const;

/** Green rectangular CTA matching vendl.app homepage. */
export const PRIMARY_CTA_CLASS = HOME_BUTTON;

export const PRIMARY_CTA_COMPACT_CLASS = HOME_BUTTON_SMALL;

export const OUTLINE_CTA_CLASS = HOME_BUTTON_OUTLINE;

/** @deprecated Prefer PRIMARY_CTA_CLASS — kept for any lingering imports. */
export const GOLD_CTA_CLASS = PRIMARY_CTA_CLASS;

/** @deprecated Prefer PRIMARY_CTA_COMPACT_CLASS */
export const GOLD_CTA_COMPACT_CLASS = PRIMARY_CTA_COMPACT_CLASS;

/** @deprecated Prefer OUTLINE_CTA_CLASS */
export const OUTLINE_ON_DARK_CTA_CLASS = OUTLINE_CTA_CLASS;
