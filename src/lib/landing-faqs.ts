import type { FaqItem } from "@/lib/schema";
import { APP_NAME } from "@/lib/constants";
import { formatMoney } from "@/lib/money";
import { CARD_PLAN_BY_CURRENCY } from "@/lib/saas-pricing";

export const LANDING_FAQS: FaqItem[] = [
  {
    question: "Won't customers just scan and not pay?",
    answer:
      "The same reason your honesty box already works: people who stop at an unattended stall are there to pay, not to dodge. Vendl doesn't replace that trust, it backs it up. Every sale is logged the moment it happens, you get an instant alert, and stock updates in real time, so you always know what left and what came in. If anything, a QR catches the sales a cash-only tin quietly loses: the customer who'd have driven off because they had nothing smaller than a fifty.",
  },
  {
    question: `What is ${APP_NAME}?`,
    answer:
      "Vendl is QR self-checkout and inventory for unattended stalls of any kind: produce, firewood, flowers, car parks and more. Shoppers scan a printed QR, pick what they're taking, and pay, while you track stock and sales from your phone. It also includes your own online shop, pre-orders, subscriptions and memberships, a customer list, supplier logins, and email campaigns (25/month on Free; 1,000 on Pro).",
  },
  {
    question: "Do I get an online shop?",
    answer:
      "Yes. Every business gets its own shop link with your logo, colours and socials - no website to build. Group products into categories with their own pages and a Shop menu, choose whether your shop page shows all products or category tiles, and set the order products appear in.",
  },
  {
    question: "How do I keep track of stock?",
    answer:
      "Stock counts down automatically as you sell. The inventory report shows every product's stock status, units sold in the last 7 and 30 days, days of cover, and stock value at cost and retail. Do a stock count to correct differences in one tap, or download a spreadsheet template, fill in your counts and import it. You can also mark products In production, On order, Seasonal or Discontinued.",
  },
  {
    question: "Can I email my customers?",
    answer:
      "Yes. Vendl builds a customer list from your orders, with lifetime spend and notes. Make smart lists (for example, everyone who bought eggs in the last 30 days) or upload your own, then send branded email campaigns and see sent and click counts. Free includes 25 campaign emails per month; Pro includes 1,000. Buy extra packs anytime. Unsubscribes and marketing consent are handled for you.",
  },
  {
    question: "Can I sell stock from other producers?",
    answer:
      "Yes. Invite a supplier and they get their own login to add stock to your products or list their own. You approve their stock, oldest supplier stock sells first, and Vendl keeps a running tally of what you owe them. Vendl doesn't move the money - you pay them and tap Mark paid.",
  },
  {
    question: "Can I run more than one business?",
    answer:
      "Yes. Add as many businesses as you like under one login and switch between them. Each has its own shop, QR poster, products and payment settings. Pro is priced per site.",
  },
  {
    question: "What's the difference between Free and Pro?",
    answer:
      "Free is $0/mo with everything you need to sell: stall checkout, shop, pre-orders, subscriptions, customers, discount codes, social (with credit packs), and 25 campaign emails/month. Free has a 2.5% Vendl platform fee on card, Tap & Go and pay-later via Stripe, Square or PayPal (cash and PayID stay free). Absorb that fee or pass it on at checkout. Pro removes the Vendl fee and adds your website, production costing, calendar, reviews, 1,000 emails/month, the Vendl app and more. Standard Stripe processing fees apply on both plans.",
  },
  {
    question: "Does Vendl charge transaction fees?",
    answer:
      "On Free, Vendl charges a 2.5% platform fee on successful card, Tap & Go and pay-later payments (via Stripe, Square or PayPal). Cash and PayID do not have a Vendl fee. Standard Stripe processing fees apply separately. Vendl Pro removes the Vendl platform fee.",
  },
  {
    question: "Are Stripe fees included in the Vendl fee?",
    answer:
      "No. Stripe charges its own payment-processing fees separately. Vendl's Free-plan fee (2.5% on Stripe, Square and PayPal) is an additional platform fee. Pro removes the Vendl fee, but Stripe processing fees still apply.",
  },
  {
    question: "What payment methods can customers use?",
    answer:
      "Cash and PayID (no Vendl fee), plus card, Tap & Go, Apple Pay, Google Pay, and PayTo (Australia). On larger orders, customers can also use Buy Now, Pay Later with Zip or Klarna. On Free, Vendl fee is 2.5% on card, Tap & Go, pay-later and PayTo; removed on Pro. Cash and PayID are always free of Vendl fees.",
  },
  {
    question: "What countries can I use Vendl in?",
    answer:
      "Everywhere you run a stall. Cash works in any region. Cards, Tap & Go, and wallets follow what Stripe supports locally, and some methods are country-specific - for example PayID and PayTo in Australia, or Cash App in the US. Missing a payment option you need? Contact us and we'll add it when it's available for your country.",
  },
  {
    question: "Is there a fee on card payments?",
    answer:
      "On Free, Vendl charges 2.5% on card, Tap & Go (Apple Pay / Google Pay), and pay-later, whether via Stripe, Square or PayPal. Cash and PayID have no Vendl fee. Outside Australia you can absorb the Vendl fee or pass it on to customers (shown as a card fee line at checkout) in Payments → Stripe. Card surcharges aren't allowed in Australia, so Australian sellers absorb it. On Pro there is no Vendl cut. Stripe's own processing fees still apply either way (pay-later providers usually charge more than cards).",
  },
  {
    question: "Are cash and PayID free?",
    answer:
      "Yes. Vendl does not charge a platform fee on cash payments or PayID transfers. PayID is currently available in Australia only.",
  },
  {
    question: "Can customers pay by bank transfer / PayID?",
    answer:
      "Yes on Australian (AUD) stands. Add your PayID in stand settings and shoppers can choose Pay with PayID at checkout. They pay in their own banking app, then tap I've paid. Vendl marks the sale and updates stock. The payment is customer-confirmed, not verified by us. Money goes straight to your account.",
  },
  {
    question: "How does QR checkout work?",
    answer:
      "You print a QR poster for each stand. On the QR setup page you choose cart type: Product cart (browse named items and stock) or Customer Choice (shoppers enter dollar amounts as they pick things up, then pay the total — no catalogue). Same payment methods either way. When paying cash they confirm at the stand and you are alerted. When paying digitally they use Stripe checkout (card, Apple Pay, Google Pay, and on larger orders Zip or Klarna). Stock updates on Product cart; Customer Choice is amount-only.",
  },
  {
    question: "What is Customer Choice cart?",
    answer:
      "Customer Choice is a stall checkout mode for unattended shelves with price tags already on the goods. Shoppers scan your QR, add amounts (e.g. $10 then $5), and pay the total with cash, card, or local transfer. There is no product list or inventory. Switch it on under My Businesses → QR & print. Included on Free and Pro. Pre-orders and subscriptions are separate.",
  },
  {
    question: "How do pre-orders work?",
    answer:
      "Mark a product as a pre-order with an order-by deadline and collection day. Customers scan your QR, choose what they want, and pay by card to reserve - money goes to your Stripe or Square account at checkout (Square currently Australia only). They get a confirmation email; you see their name and email on the order. In Collections you track who's coming by day and mark Ready, then Collected. You can show exact slots left on the stall, and message buyers from Vendl if plans change. Take-now and pre-order items need separate checkouts.",
  },
  {
    question: "How much does it cost?",
    answer: `Free is $0/mo with everything you need to sell; Vendl fee is 2.5% on card, Tap & Go, and pay-later via Stripe or Square (cash and PayID stay free) - absorb it or pass it on in Payments → Stripe. Vendl Pro is ${formatMoney(CARD_PLAN_BY_CURRENCY.AUD, "AUD")} / ${formatMoney(CARD_PLAN_BY_CURRENCY.USD, "USD")} / ${formatMoney(CARD_PLAN_BY_CURRENCY.GBP, "GBP")} / ${formatMoney(CARD_PLAN_BY_CURRENCY.EUR, "EUR")} per month per site, removes the Vendl platform fee and adds your own website, discount codes, production costing, the Vendl app and more. Standard Stripe processing fees apply on both plans. Pick billing currency at signup or in billing settings.`,
  },
  {
    question: "Who is Vendl for?",
    answer:
      "Anyone running an unattended stall of any kind: produce, firewood, flowers, car parks and more, who needs checkout and stock tracking without staffing the stall all day.",
  },
  {
    question: "Can shoppers see exact stock counts?",
    answer:
      "Public stock shows Availability bands (Available, Low stock, Sold out) by default. Exact counts stay private unless you choose otherwise.",
  },
  {
    question: "Do I need special hardware?",
    answer:
      "A printer for your QR poster is enough. Customers use their own phones. Paying by card / Tap & Go needs no terminal or card reader - payments happen on the shopper's phone via Stripe Checkout.",
  },
  {
    question: "What about cash going missing?",
    answer:
      "It happens: a tin by the road is easy to empty. Cash sales are still logged the moment a customer confirms, so your records stay right even if the box doesn't. With Tap & Go, that money lands straight in your Stripe or Square account, with nothing left at the stand to take.",
  },
];
