import { appBaseUrl } from "@/lib/app-url";

export function lifecycleLinks() {
  const base = appBaseUrl();
  return {
    base,
    dashboard: `${base}/dashboard`,
    square: `${base}/dashboard/settings/square`,
    newStand: `${base}/dashboard/businesses/new`,
    stands: `${base}/dashboard/businesses`,
    newPreOrder: `${base}/dashboard/pre-order-pages/new`,
    newSubscription: `${base}/dashboard/subscriptions/new`,
    knowledge: `${base}/dashboard/knowledge`,
    firstStand: `${base}/dashboard/knowledge`,
    knowledgePreOrder: `${base}/dashboard/knowledge`,
    knowledgeSubscriptions: `${base}/dashboard/knowledge`,
    customerPayments: `${base}/dashboard/knowledge`,
    billingGuide: `${base}/dashboard/knowledge`,
    settings: `${base}/dashboard/settings`,
    billing: `${base}/dashboard/settings/billing`,
    billingPro: `${base}/dashboard/settings/billing`,
    stripe: `${base}/dashboard/settings/stripe`,
    contact: `${base}/contact`,
    featureRequest: `${base}/contact?subject=feature-request`,
    feedback: `${base}/contact?subject=feedback`,
    gallerySubmit: `${base}/dashboard/gallery/submit`,
    gallery: `${base}/gallery`,
  };
}

export type LifecycleLinks = ReturnType<typeof lifecycleLinks>;
