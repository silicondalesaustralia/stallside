import demoStoreJson from "./demo-store.json";
import newDemoStoreJson from "./new-demo-store.json";

export type DemoStoreProduct = {
  name: string;
  size: string;
  price: number;
  stock: number;
};

export type DemoStore = {
  products: DemoStoreProduct[];
  orderItemLabel: string;
};

const DEMO_STORES = {
  ...(demoStoreJson as Record<string, DemoStore>),
  ...(newDemoStoreJson as Record<string, DemoStore>),
};

export function getDemoStore(slug: string): DemoStore {
  const store = DEMO_STORES[slug];
  if (!store) {
    throw new Error(`Missing demo store for /sell/${slug}`);
  }
  return store;
}

export function formatDemoPrice(price: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(price);
}
