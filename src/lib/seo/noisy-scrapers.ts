/** Low-value scrapers that still obey robots.txt — blocked on marketing and store hosts. */
export const NOISY_SCRAPER_USER_AGENTS = [
  "Bytespider",
  "PetalBot",
  "CCBot",
  "Diffbot",
  "omgili",
  "omgilibot",
  "Baiduspider",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
] as const;
