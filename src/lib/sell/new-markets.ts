import copyJson from "./new-market-copy.json";
import calcJson from "./new-calculator-examples.json";
import storeJson from "./new-demo-store.json";
import type { CalculatorInput, SellMarket } from "./types";

export type NewMarketCopy = {
  heroHeading: string;
  heroBody: string;
  seoTitle: string;
  seoDescription: string;
  storefrontHeading: string;
  storefrontBody: string;
  operationsHeading: string;
  operationsBody: string;
  steps: SellMarket["operations"]["steps"];
  faqs: SellMarket["faqs"];
  calculatorIntro: string;
};

export type NewCalculatorExample = {
  saleUnit: string;
  saleUnitPlural: string;
  saleableYield: number;
  examplePrice: number;
  batchLines: Array<{ label: string; value: number }>;
  packagingLabel: string;
  packagingPerUnit: number;
};

export type NewDemoStore = {
  products: Array<{ name: string; size: string; price: number; stock: number }>;
  orderItemLabel: string;
};

const COPY = copyJson as Record<string, NewMarketCopy>;
const CALCS = calcJson as Record<string, NewCalculatorExample>;
const STORES = storeJson as Record<string, NewDemoStore>;

export function isNewMarket(slug: string): boolean {
  return slug in COPY;
}

export function getNewMarketCopy(slug: string): NewMarketCopy | undefined {
  return COPY[slug];
}

export function getNewCalculator(slug: string): NewCalculatorExample | undefined {
  return CALCS[slug];
}

export function getNewDemoStore(slug: string): NewDemoStore | undefined {
  return STORES[slug];
}

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function buildNewCalculatorInputs(slug: string): CalculatorInput[] | null {
  const example = CALCS[slug];
  if (!example) return null;
  return [
    ...example.batchLines.map((line) => ({
      id: slugify(line.label),
      label: line.label,
      unit: "USD",
      value: line.value,
      scope: "batch" as const,
    })),
    {
      id: "packaging-per-unit",
      label: example.packagingLabel,
      unit: "USD",
      value: example.packagingPerUnit,
      scope: "unit" as const,
    },
  ];
}
