"use client";

import { useState, type KeyboardEvent } from "react";
import type { SellMarket } from "@/lib/sell";
import { formatDemoPrice, getDemoStore } from "@/lib/sell/demo-store";

type TabId = "products" | "orders" | "stock";
const TAB_IDS: TabId[] = ["products", "orders", "stock"];

export default function SellDashboardTabs({ market }: { market: SellMarket }) {
  const store = getDemoStore(market.slug);
  const [active, setActive] = useState<TabId>("products");
  const products = store.products;
  const unit = store.orderItemLabel;
  const data = {
    products: {
      headers: ["Product", "Size", "Price"],
      rows: products.map((p) => [p.name, p.size, formatDemoPrice(p.price)]),
    },
    orders: {
      headers: ["Order", "Items", "Status"],
      rows: [
        ["Example #1042", `2 ${unit}`, "Ready to ship"],
        ["Example #1043", `1 ${market.calculator.saleUnit}`, "Preparing"],
        ["Example #1044", `3 ${unit}`, "Paid"],
      ],
    },
    stock: {
      headers: ["Product", "Available", "Stock status"],
      rows: products.map((p) => [p.name, String(p.stock), "In stock"]),
    },
  }[active];

  function onKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number | undefined;
    if (e.key === "ArrowRight") next = (index + 1) % TAB_IDS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TAB_IDS.length) % TAB_IDS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TAB_IDS.length - 1;
    else return;
    e.preventDefault();
    const id = TAB_IDS[next]!;
    setActive(id);
    document.getElementById(`tab-${id}`)?.focus();
  }

  return (
    <div className="visual dashboard">
      <div className="browser-bar">
        <span className="dots">•••</span>
        <span className="demo-label">Illustrative dashboard concept</span>
      </div>
      <div className="dash-body">
        <div className="tabs" role="tablist" aria-label="Example dashboard">
          {TAB_IDS.map((id, i) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={active === id}
              tabIndex={active === id ? 0 : -1}
              aria-controls="dashboard-panel"
              data-tab={id}
              onClick={() => setActive(id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {id[0]!.toUpperCase() + id.slice(1)}
            </button>
          ))}
        </div>
        <div id="dashboard-panel" role="tabpanel" aria-labelledby={`tab-${active}`}>
          <table>
            <thead>
              <tr>
                {data.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.join("-")}>
                  {row.map((cell) => (
                    <td key={cell}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
