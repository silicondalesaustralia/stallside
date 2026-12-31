import type { CalculatorInput, MarketSeed, SellMarket } from "./types";
import {
  calculatorIntro,
  heroBody,
  heroHeading,
  seoDescription,
  seoTitle,
  storefrontHeading,
} from "./build-market-copy";
import { SHARED_FAQS, nicheFaqs } from "./build-market-faqs";
import {
  operations,
  resourceLinks,
  sellingModes,
  storefrontBody,
  marketingCopy,
} from "./build-market-sections";
import { EXEMPLAR_STORE_LABEL } from "./exemplar-defaults";
import {
  exampleBatchLabel,
  getCalculatorExample,
} from "./calculator-examples";
import {
  getNewCalculator,
  getNewMarketCopy,
} from "./new-markets";

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function resolveCalculator(slug: string) {
  return getNewCalculator(slug) ?? getCalculatorExample(slug);
}

function buildInputs(slug: string): CalculatorInput[] {
  const example = resolveCalculator(slug);
  const batchInputs: CalculatorInput[] = example.batchLines.map((line) => ({
    id: slugify(line.label),
    label: line.label,
    unit: "USD",
    value: line.value,
    scope: "batch",
  }));

  return [
    ...batchInputs,
    {
      id: "packaging-per-unit",
      label: example.packagingLabel,
      unit: "USD",
      value: example.packagingPerUnit,
      scope: "unit",
    },
  ];
}

export function buildMarket(seed: MarketSeed): SellMarket {
  const product = seed.exampleProduct;
  const labelLower = seed.label.toLowerCase();
  const scopeExtra = seed.scope.includes(";")
    ? seed.scope.split(";")[1]!.trim()
    : "";
  const marketing = marketingCopy(seed);
  const extra = getNewMarketCopy(seed.slug);
  const exampleCalc = resolveCalculator(seed.slug);

  return {
    slug: seed.slug,
    label: seed.label,
    aliases: seed.aliases,
    categoryId: seed.categoryId,
    variant: seed.variant,
    status: "published",
    scope: seed.scope,
    seo: {
      title: extra?.seoTitle ?? seoTitle(seed),
      description: extra?.seoDescription ?? seoDescription(seed),
      primaryIntent: `sell ${labelLower} online`,
      exclusions: [
        "consumer buy intent",
        "unrelated DIY tutorials",
        scopeExtra,
      ].filter(Boolean),
    },
    hero: {
      heading: extra?.heroHeading ?? heroHeading(seed),
      body: extra?.heroBody ?? heroBody(seed),
      imageId: `sell-${seed.slug}-hero`,
      imageAlt: `${seed.label} maker storefront example`,
    },
    example: {
      productName: product,
      storeLabel: EXEMPLAR_STORE_LABEL[seed.slug] ?? "Example store",
      isFictional: true,
    },
    calculator: {
      saleUnit: exampleCalc.saleUnit,
      saleUnitPlural: exampleCalc.saleUnitPlural,
      outputLabel: `Cost per ${exampleCalc.saleUnit}`,
      currencyPresetId: seed.currencyPresetId,
      inputs: buildInputs(seed.slug),
      saleableYield: exampleCalc.saleableYield,
      examplePrice: exampleCalc.examplePrice,
      exampleBatchLabel: exampleBatchLabel(exampleCalc),
      unitsPerPack: seed.slug === "cookies" ? 6 : 1,
      assumptions: [
        "Example figures only — not a formulation or typical-profit claim.",
        extra?.calculatorIntro ??
          calculatorIntro({
            slug: seed.slug,
            label: seed.label,
            saleUnit: exampleCalc.saleUnit,
            variant: seed.variant,
          }),
        "Yield is a count of saleable units, not a dollar cost. Packaging is added per saleable unit after batch cost, including labour.",
      ],
    },
    storefront: {
      heading: extra?.storefrontHeading ?? storefrontHeading(seed),
      body: extra?.storefrontBody ?? storefrontBody(seed),
      previewId: `sell-${seed.slug}-store`,
    },
    operations: extra
      ? {
          heading: extra.operationsHeading,
          body: extra.operationsBody,
          steps: extra.steps,
        }
      : operations(seed, product),
    sellingModes: sellingModes(seed),
    marketing,
    faqs: extra ? extra.faqs : [...nicheFaqs(seed), ...SHARED_FAQS],
    relatedSlugs: seed.relatedSlugs,
    resourceLinks: resourceLinks(),
    evidence: [],
    review: {
      contentReviewer: "scaffold",
      productReviewer: "scaffold",
      reviewedAt: "2026-11-19",
      version: 1,
    },
  };
}
