import marketsJson from "./markets.json";
import newMarketsJson from "./markets-new.json";
import type { MarketSeed } from "./types";

export const MARKET_SEEDS: MarketSeed[] = [
  ...(marketsJson as MarketSeed[]),
  ...(newMarketsJson as MarketSeed[]),
];
