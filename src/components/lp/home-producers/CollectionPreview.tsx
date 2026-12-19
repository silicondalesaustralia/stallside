import Image from "next/image";
import { HOME_H2, HOME_H3, HOME_HEADING_FONT, HOME_WRAP } from "@/components/home/home-styles";

const LIST = [
  { product: "Veggie boxes", qty: 12, unit: "boxes", src: "/lp/home-producers/card-vegetables.jpg", pos: "object-center" },
  { product: "Jam jars", qty: 18, unit: "jars", src: "/lp/home-producers/card-pantry.jpg", pos: "object-[12%_45%]" },
  { product: "Herb bundles", qty: 10, unit: "bundles", src: "/lp/home-producers/card-pantry.jpg", pos: "object-[60%_75%]" },
] as const;

const STEPS = [
  {
    title: "Set your next collection.",
    body: "Add your products, prices, available quantities and collection time.",
  },
  {
    title: "Share your link.",
    body: "Send it to customers or add it to your social posts.",
  },
  {
    title: "Prepare from your orders.",
    body: "See what to pick, make and pack for collection day.",
  },
] as const;

export default function CollectionPreview() {
  return (
    <section className="border-y border-[var(--line)] bg-[#f1efe8] py-14 md:py-20">
      <div className={`${HOME_WRAP} grid gap-10 lg:grid-cols-2 lg:gap-16`}>
        <div>
          <h2 className={HOME_H2}>
            See what to prepare.{" "}
            <span className="sm:block">Know who it is for.</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[var(--muted)] sm:text-lg">
            Get a clear list of orders for collection day, then pack by customer and keep track
            of handover.
          </p>

          <figure className="mt-7 max-w-md border border-[var(--line)] bg-white p-4 sm:p-5">
            <figcaption className="text-sm font-semibold text-[var(--field)]">
              Example collection list
            </figcaption>
            <table className="mt-3 w-full border-separate border-spacing-y-2">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Quantity</th>
                </tr>
              </thead>
              <tbody>
                {LIST.map((row) => (
                  <tr key={row.product} className="bg-[#faf9f5]">
                    <th scope="row" className="p-2 text-left font-semibold">
                      <span className="flex items-center gap-3">
                        <Image
                          src={row.src}
                          alt=""
                          width={40}
                          height={40}
                          sizes="40px"
                          className={`size-10 shrink-0 object-cover ${row.pos}`}
                        />
                        {row.product}
                      </span>
                    </th>
                    <td className="p-2 pr-4 text-right">
                      <span className={`${HOME_HEADING_FONT} block text-xl leading-none text-[var(--field)]`}>
                        {row.qty}
                      </span>
                      <span className="text-xs text-[var(--muted)]">{row.unit}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
        </div>

        <ol className="flex flex-col justify-center">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-6 border-b border-[var(--line)] py-6 first:pt-0 last:border-b-0">
              <span className="text-xs tabular-nums text-[var(--muted)]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className={`${HOME_H3} text-lg`}>{step.title}</h3>
                <p className="mt-1 text-base leading-relaxed text-[var(--muted)]">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
