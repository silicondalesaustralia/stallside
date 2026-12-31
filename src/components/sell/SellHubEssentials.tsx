import Image from "next/image";
import Link from "next/link";
import { getCalculatorExample } from "@/lib/sell/calculator-examples";
import { getDemoStore } from "@/lib/sell/demo-store";
import { unitCost } from "@/lib/sell/calculator";

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

export default function SellHubEssentials() {
  const store = getDemoStore("bread");
  const example = getCalculatorExample("bread");
  const materials = example.batchLines
    .filter((line) => !/labour/i.test(line.label))
    .reduce((sum, line) => sum + line.value, 0);
  const labour =
    example.batchLines.find((line) => /labour/i.test(line.label))?.value ?? 0;
  const materialsPerLoaf = materials / example.saleableYield;
  const labourPerLoaf = labour / example.saleableYield;
  const cost = unitCost(
    materials + labour,
    example.saleableYield,
    example.packagingPerUnit,
  );

  return (
    <section className="section pale">
      <div className="wrap">
        <h2 className="serif">Different products. The same business essentials.</h2>
        <div className="three">
          <article>
            <div className="visual">
              <div className="browser-bar">
                <span className="dots">•••</span>
                <span className="demo-label">Illustrative shop concept</span>
              </div>
              <div className="mini-store">
                <div className="store-title">OVEN &amp; BATCH</div>
                <div className="store-nav">Shop Collections About</div>
                <div className="shop-products">
                  {store.products.map((product) => (
                    <div key={product.name} className="store-product">
                      <Image
                        src="/sell/assets/bread.jpg"
                        alt="Illustrative bread photography"
                        width={200}
                        height={160}
                      />
                      <p>
                        {product.name}
                        <br />
                        {money(product.price)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <h3>A place to sell</h3>
            <p>
              Start with a Free shop link. Give your brand its own website and domain with
              Pro.
            </p>
          </article>
          <article>
            <div className="visual cost-mini">
              <span className="badge">Example figures · 10 loaves</span>
              <div className="cost-row">
                <span>Materials &amp; energy</span>
                <b>{money(materialsPerLoaf)}</b>
              </div>
              <div className="cost-row">
                <span>Labour</span>
                <b>{money(labourPerLoaf)}</b>
              </div>
              <div className="cost-row">
                <span>Packaging</span>
                <b>{money(example.packagingPerUnit)}</b>
              </div>
              <div className="cost-total">
                <span>Cost per loaf</span>
                <span>{money(cost)}</span>
              </div>
            </div>
            <h3>Know what it costs</h3>
            <p>
              Bring materials, labour and packaging together so you can price with
              confidence.
            </p>
          </article>
          <article>
            <div className="visual">
              <Image
                src="/sell/assets/bread.jpg"
                alt="Bread product photography"
                width={480}
                height={320}
              />
            </div>
            <h3>Keep customers coming back</h3>
            <p>
              Share what you make and stay in touch. Email with Pro; social and video use
              credits.
            </p>
          </article>
        </div>
        <div className="center space-top">
          <Link className="btn outline" href="/#platform">
            Explore the platform
          </Link>
        </div>
      </div>
    </section>
  );
}
