import { requireOwner } from "@/lib/session";
import { listStorefrontPublications } from "@/lib/website/persistence/publications";
import WebsitePublishHistory from "@/components/website/WebsitePublishHistory";
import {
  ensureStorefront,
  loadStorefrontContext,
  storefrontFullUrl,
  storefrontPublicPath,
} from "@/lib/catalogue/storefront";
import { studioEditorPath } from "@/lib/studio/editor-target";
import { extractWebsiteStudio, defaultTemplateId } from "@/lib/studio/storage";
import { buildStudioMetadata } from "@/lib/studio/build-metadata";
import type { StudioTemplateId } from "@/lib/studio/types";
import { extractWebsiteAiScaffold } from "@/lib/website-ai/scaffold-storage";
import { canUseAiWebsiteBuilder, aiWebsiteBuilderEnabled } from "@/lib/website-ai/config";
import { buildWebsiteBusinessContext } from "@/lib/website-ai/business-context";
import { assessWebsiteContext } from "@/lib/website-ai/assess-context";
import { withSavedSelections } from "@/lib/website-ai/saved-selections";
import type { BrandLookCombo } from "@/lib/website/brand-looks";
import {
  parseWebStudioTab,
  type WebStudioTabId,
} from "@/lib/website/web-studio-nav";
import WebStudioShell from "@/components/website/WebStudioShell";
import WebStudioPublishBar from "@/components/website/WebStudioPublishBar";
import DfyBuildCard from "@/components/website/DfyBuildCard";
import WebStudioDetailsPanel from "@/components/website/WebStudioDetailsPanel";
import WebsiteStandPicker from "@/components/website/WebsiteStandPicker";
import WebStudioBrandingPanel from "@/components/website/WebStudioBrandingPanel";
import WebStudioAiPanel from "@/components/website/WebStudioAiPanel";
import WebStudioLayoutPanel from "@/components/website/WebStudioLayoutPanel";
import AssistantEntryCard from "@/components/website-assistant/AssistantEntryCard";
import { assistantEnabledFor } from "@/lib/website-ai/assistant/access";
import WebsiteReadinessChecklist from "@/components/website/WebsiteReadinessChecklist";
import { ASSISTANT_PATH, websiteReadiness } from "@/lib/website/readiness";
import { publishLockedForAssistant } from "@/lib/website-ai/assistant/publish-lock";
import { latestBuildState } from "@/lib/website-ai/assistant/jobs/latest-build";
import { findPublishBlockers } from "@/lib/website/persistence/publish-checks";
import BusinessProfileCard from "@/components/website/search-profile/BusinessProfileCard";
import { loadSearchProfileView } from "@/lib/seo/load-search-profile";
import { hasUsefulSearchProfile } from "@/lib/seo/search-profile-status";
import { parseBusinessProfile } from "@/lib/seo/business-profile";
import { parseStorefrontConfig } from "@/lib/storefront/config";
import { overlayStorefrontIdentity } from "@/lib/storefront/identity";

export const dynamic = "force-dynamic";

function resolveTemplateId(
  stored: ReturnType<typeof extractWebsiteStudio>,
  param: string | undefined,
  businessMode: import("@/lib/business-mode").BusinessMode,
): StudioTemplateId {
  if (param === "artisan" || param === "farmhouse" || param === "market") return param;
  return defaultTemplateId(stored ?? null, businessMode);
}

export default async function WebStudioPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    saved?: string;
    published?: string;
    unpublished?: string;
    restored?: string;
    error?: string;
    template?: string;
    stand_saved?: string;
    profile_saved?: string;
    profile_error?: string;
  }>;
}) {
  const { owner } = await requireOwner();
  const sp = await searchParams;
  const useAssistant = assistantEnabledFor(owner.id);
  const initialTab: WebStudioTabId = !sp.tab && useAssistant ? "ai" : parseWebStudioTab(sp.tab);
  const storefront = await ensureStorefront(owner.id, owner.businessName);

  const ctx = await loadStorefrontContext(storefront.slug, {
    draft: true,
    ownerId: owner.id,
  });
  if (!ctx) throw new Error("Storefront context unavailable");

  const websiteStudio = extractWebsiteStudio(storefront.draftConfig);
  const templateId = resolveTemplateId(
    websiteStudio,
    sp.template,
    ctx.businessMode,
  );
  const metadata = await buildStudioMetadata(ctx, templateId, true);

  const draft = ctx.branding;
  const siteContactEmail =
    overlayStorefrontIdentity(storefront, parseStorefrontConfig(storefront.draftConfig).identity).contactEmail?.trim() ?? "";
  const { logoUrl, accentColor, secondaryColor } = draft;
  const overrides = ctx.config.themeOverrides;
  const history = await listStorefrontPublications(owner.id);

  const aiEnabled = aiWebsiteBuilderEnabled();
  const aiAllowed = canUseAiWebsiteBuilder(owner.id);
  let assessment: ReturnType<typeof assessWebsiteContext> | undefined;
  let scaffoldLooks: BrandLookCombo[] = [];
  if (aiEnabled && aiAllowed && !useAssistant) {
    const businessContext = await buildWebsiteBusinessContext(ctx);
    const scaffold = extractWebsiteAiScaffold(storefront.draftConfig);
    assessment = withSavedSelections(assessWebsiteContext(businessContext), scaffold?.intent);
    scaffoldLooks = scaffold?.looks ?? [];
  }

  const previewPath = `${storefrontPublicPath(storefront.slug)}/studio-preview?draft=1`;
  const searchProfile = await loadSearchProfileView(ctx);
  const readiness = websiteReadiness({
    hasSearchProfile: hasUsefulSearchProfile(parseBusinessProfile(storefront.businessProfile)),
    hasHeadline: Boolean(draft.headline?.trim()),
    hasLayout: Boolean(websiteStudio?.nodes),
    productCount: metadata.products.length,
    canTakeCardPayments: owner.stripeChargesEnabled || owner.paypalOnboardingComplete,
    publishBlockers: findPublishBlockers(storefront.draftConfig),
    isPublished: storefront.isPublished,
    useAssistant,
  });

  const publishLocked = publishLockedForAssistant(owner.id, storefront)
    ? { createHref: ASSISTANT_PATH, editorHref: studioEditorPath(storefront.slug) }
    : undefined;
  const liveUrl = storefrontFullUrl(storefront.slug);

  return (
    <main>
      {readiness.complete ? null : (
        <WebsiteReadinessChecklist items={readiness.items} readyToPublish={readiness.readyToPublish} />
      )}
      <div className="mx-auto max-w-2xl pb-4">
        <WebStudioPublishBar
          isPublished={storefront.isPublished}
          liveUrl={liveUrl}
          readyToPublish={readiness.readyToPublish}
          flash={{
            published: sp.published === "1",
            unpublished: sp.unpublished === "1",
          }}
          publishLocked={publishLocked}
        />
      </div>
      <WebStudioShell
        initialTab={initialTab}
        useAssistant={useAssistant}
        details={
          <WebStudioDetailsPanel
            headline={draft.headline}
            subheadline={draft.subheadline ?? ""}
            about={draft.about ?? ""}
            slug={storefront.slug}
            contactEmail={siteContactEmail}
            businessEmail={owner.contactEmail}
            showPhone={draft.showPhone}
            isPublished={storefront.isPublished}
            liveUrl={liveUrl}
            flash={{
              saved: sp.saved === "1" && initialTab === "details",
              published: false,
              unpublished: false,
              restored: sp.restored === "1" && initialTab === "details",
              error: initialTab === "details" ? sp.error : undefined,
            }}
            history={<WebsitePublishHistory {...history} />}
            publishLocked={publishLocked}
            searchProfile={
              <BusinessProfileCard
                {...searchProfile}
                isPublished={storefront.isPublished}
                flash={{ saved: sp.profile_saved === "1", error: sp.profile_error }}
              />
            }
            standPicker={
              <WebsiteStandPicker
                ownerId={owner.id}
                draftConfig={storefront.draftConfig}
                saved={sp.stand_saved === "1"}
              />
            }
          />
        }
        branding={
          <WebStudioBrandingPanel
            logoUrl={logoUrl}
            faviconUrl={draft.faviconUrl}
            heroImageUrl={draft.heroImageUrl}
            accentColor={accentColor}
            secondaryColor={secondaryColor}
            fontPairId={overrides?.fontPairId ?? "market-default"}
            flash={{
              saved: sp.saved === "1" && initialTab === "branding",
              error: initialTab === "branding" ? sp.error : undefined,
            }}
          />
        }
        ai={
          useAssistant ? (
            <AssistantEntryCard
              hasSite={Boolean(websiteStudio?.nodes)}
              productCount={metadata.products.length}
              editorHref={studioEditorPath(storefront.slug)}
              build={await latestBuildState(owner.id, storefront.id)}
              previewPath={previewPath}
            />
          ) : (
          <WebStudioAiPanel
            enabled={aiEnabled}
            allowed={aiAllowed}
            assessment={assessment}
            previewPath={previewPath}
            initialLooks={scaffoldLooks}
            draftTemplateId={websiteStudio?.templateId ?? null}
            publishedFlash={sp.published === "1" && initialTab === "ai"}
            error={initialTab === "ai" ? sp.error : undefined}
            businessName={owner.businessName}
            logoUrl={logoUrl}
          />
          )
        }
        studio={
          <WebStudioLayoutPanel
            editorHref={studioEditorPath(storefront.slug)}
            useAssistant={useAssistant}
            flash={{ published: sp.published === "1" && initialTab === "studio" }}
          />
        }
      />
      <div className="mx-auto max-w-2xl pb-12">
        <DfyBuildCard currency={owner.billingCurrency} />
      </div>
    </main>
  );
}
