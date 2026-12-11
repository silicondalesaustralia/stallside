import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { requireOwner } from "@/lib/session";
import { ensureStorefront } from "@/lib/catalogue/storefront";
import { prisma } from "@/lib/prisma";
import { dashCtaClass } from "@/components/DashPrimaryCta";
import { APP_DOMAIN } from "@/lib/constants";
import {
  storefrontPublicUrl,
  storefrontSubdomainHost,
  storefrontSubdomainPrimaryEnabled,
} from "@/lib/tenancy/public-url";
import DomainPrimaryPrompts from "./DomainPrimaryPrompts";
import CustomDomainCard from "./CustomDomainCard";
import BuyDomainSearch from "./BuyDomainSearch";
import DomainPathCards from "./DomainPathCards";
import ConnectDomainForm from "./ConnectDomainForm";
import VendlAddressCard from "./VendlAddressCard";
import DomainsFlash from "./DomainsFlash";
import DomainPurchaseBanner from "./DomainPurchaseBanner";
import StagingConnectedPreview from "./StagingConnectedPreview";
import { ownerCanUseCustomDomains } from "@/lib/domains/entitlements";
import { ensureActivePrimaryDomain } from "@/lib/domains/lifecycle";
import {
  customDomainsFeatureEnabled,
  domainPurchaseEnabled,
  domainSearchEnabled,
} from "@/lib/domains/config";
import { parseDomainRetailCurrency } from "@/lib/domains/registrar/retail-pricing";
import { getStorefrontUrl } from "@/lib/domains/preferred-origin";
import { loadPreferredOriginInput } from "@/lib/domains/resolve";
import { publicHostMode } from "@/lib/tenancy/host-mode";

export default async function WebsiteDomainsPage({
  searchParams,
}: {
  searchParams: Promise<{
    connected?: string;
    checked?: string;
    primary?: string;
    disconnected?: string;
    purchased?: string;
    path?: string;
    error?: string;
    msg?: string;
  }>;
}) {
  const { owner } = await requireOwner();
  const params = await searchParams;
  const storefront = await ensureStorefront(owner.id, owner.businessName);
  const ownerRow = await prisma.owner.findUniqueOrThrow({
    where: { id: owner.id },
    include: { user: { select: { email: true, role: true } } },
  });
  const canCustom = ownerCanUseCustomDomains(ownerRow, {
    email: ownerRow.user.email,
    role: ownerRow.user.role,
    lifetimeAccess: ownerRow.lifetimeAccess,
  });
  const featureOn = customDomainsFeatureEnabled();
  const searchOn = domainSearchEnabled();
  const purchaseOn = domainPurchaseEnabled();
  const defaultCurrency = parseDomainRetailCurrency(
    ownerRow.billingCurrency,
    "AUD",
  );
  const path =
    params.path === "buy" || params.path === "connect" ? params.path : null;

  try {
    await ensureActivePrimaryDomain(storefront.id);
  } catch (e) {
    console.error("[domains] could not set primary domain", e);
  }
  const domains = await prisma.storefrontDomain.findMany({
    where: {
      storefrontId: storefront.id,
      type: "CUSTOM",
      status: { not: "DISCONNECTED" },
    },
    orderBy: { createdAt: "desc" },
  });

  const latestPurchase = await prisma.domainPurchase.findFirst({
    where: {
      storefrontId: storefront.id,
      status: {
        notIn: ["AWAITING_PAYMENT", "CANCELLED"],
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      hostname: true,
      status: true,
      lastError: true,
      storefrontDomainId: true,
    },
  });

  const boughtDomains = await prisma.domainPurchase.findMany({
    where: {
      storefrontId: storefront.id,
      status: { in: ["REGISTERED", "CONNECTING", "ACTIVE"] },
    },
    select: { hostname: true },
  });
  const managedHosts = new Set(
    boughtDomains.flatMap((p) => [p.hostname, `www.${p.hostname}`]),
  );

  const preferred = await loadPreferredOriginInput(storefront);
  const liveUrl = getStorefrontUrl(preferred);
  const isStaging = publicHostMode() === "staging";
  const purchaseConnecting =
    latestPurchase &&
    ["PAID", "REGISTERING", "REGISTERED", "CONNECTING"].includes(
      latestPurchase.status,
    );
  const purchaseFailed =
    latestPurchase?.status === "FAILED" || latestPurchase?.status === "REFUNDED";
  const showStagingConnectedPreview =
    isStaging &&
    latestPurchase &&
    !purchaseFailed &&
    (purchaseConnecting || params.purchased) &&
    domains.length === 0;
  const hasActivePrimary = domains.some((d) => d.isPrimary && d.status === "ACTIVE");
  const primaryCustom =
    domains.find((d) => d.isPrimary && d.status === "ACTIVE") ??
    domains.find((d) => d.status === "ACTIVE") ??
    null;

  return (
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">
          Domains
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Your included Vendl address and optional custom domain.
        </p>
      </div>

      <DomainsFlash
        purchased={purchaseFailed ? undefined : params.purchased}
        connected={params.connected}
        checked={params.checked}
        primary={params.primary}
        disconnected={params.disconnected}
        error={params.error}
        detail={params.msg}
      />

      {latestPurchase ? (
        <DomainPurchaseBanner purchase={latestPurchase} />
      ) : null}

      {showStagingConnectedPreview ? (
        <StagingConnectedPreview hostname={latestPurchase.hostname} />
      ) : null}

      <VendlAddressCard
        vendlHost={
          storefrontSubdomainPrimaryEnabled()
            ? storefrontSubdomainHost(storefront.slug)
            : storefrontPublicUrl(storefront.slug, { forcePath: true }).replace(/^https?:\/\//, "")
        }
        liveUrl={liveUrl}
        customHostname={primaryCustom?.hostname}
        published={storefront.isPublished}
        previewUrl={storefrontPublicUrl(storefront.slug, { forcePath: true, draft: true })}
      />

      {!canCustom ? (
        <section className="dash-card flex flex-col gap-3 p-5">
          <p className="text-xs font-semibold text-[var(--muted)]">
            Use your own domain
          </p>
          <p className="text-sm text-[var(--muted)]">
            Connect your existing domain and publish your Vendl website at your own web
            address. Included with Vendl Pro.
          </p>
          <Link href="/dashboard/settings/billing" className={dashCtaClass}>
            Upgrade to Pro
          </Link>
        </section>
      ) : !featureOn ? (
        <section className="dash-card p-5 text-sm text-[var(--muted)]">
          Custom domain connect is coming online soon. Your {APP_DOMAIN} address stays
          available.
        </section>
      ) : (
        <>
          <DomainPrimaryPrompts domains={domains} />
          {domains.map((d) => (
            <CustomDomainCard
              key={d.id}
              managed={managedHosts.has(d.hostname)}
              canSwitchPrimary={hasActivePrimary}
              domain={{
                id: d.id,
                hostname: d.hostname,
                status: d.status,
                isPrimary: d.isPrimary,
                cnameTarget: d.cnameTarget,
                verificationMethod: d.verificationMethod,
                verificationName: d.verificationName,
                verificationValue: d.verificationValue,
                lastCheckedAt: d.lastCheckedAt,
                errorMessage: d.errorMessage,
                hostnameStatus: d.hostnameStatus,
                sslStatus: d.sslStatus,
              }}
            />
          ))}

          {domains.length === 0 && !path && !purchaseConnecting ? (
            <DomainPathCards />
          ) : null}

          {path === "buy" && searchOn ? (
            <div className="flex flex-col gap-3">
              <Link
                href="/dashboard/website/domains"
                className="text-sm text-[var(--muted)] underline"
              >
                <ArrowLeft aria-hidden className="inline size-3.5 align-middle" /> Back
              </Link>
              <BuyDomainSearch
                purchaseEnabled={purchaseOn}
                defaultCurrency={defaultCurrency}
              />
            </div>
          ) : null}

          {path === "connect" && domains.length === 0 ? (
            <div className="flex flex-col gap-3">
              <Link
                href="/dashboard/website/domains"
                className="text-sm text-[var(--muted)] underline"
              >
                <ArrowLeft aria-hidden className="inline size-3.5 align-middle" /> Back
              </Link>
              <ConnectDomainForm />
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
