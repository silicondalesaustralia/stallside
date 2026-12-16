"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Editor, Frame } from "@craftjs/core";
import { unstable_rethrow } from "next/navigation";
import type { SerializedNodes } from "@craftjs/core";
import { studioResolver } from "@/lib/studio/resolver";
import { buildStudioStarterTree } from "@/lib/studio/starter-composition";
import type { StudioMetadata, StudioTemplateId } from "@/lib/studio/types";
import { resolveStudioTemplate } from "@/lib/studio/templates";
import {
  publishWebsiteStudioDraft,
  saveWebsiteStudioDraft,
  saveStorefrontHeaderStyle,
} from "@/app/dashboard/(gated)/website/studio/actions";
import {
  publishCustomPageDraft,
  saveCustomPageDraft,
} from "@/app/dashboard/(gated)/website/pages/actions";
import {
  publishCommerceLayoutDraft,
  saveCommerceLayoutDraft,
} from "@/app/dashboard/(gated)/website/commerce/actions";
import { buildCustomPageStarterTree } from "@/lib/studio/page-starters";
import { buildCommerceStarterTree } from "@/lib/studio/commerce-starters";
import type { CustomPageTemplateId } from "@/lib/studio/custom-pages";
import type { CommercePageKind } from "@/lib/studio/commerce-pages";
import type { BrandMarkMode, HeaderLayout } from "@/lib/storefront/header-style";
import type { ChromeTarget, StudioSaveStatus } from "@/components/craft/CraftEditorContext";
import type { EditorSaveResult } from "@/lib/website/persistence/editor-result";
import StudioEditorShell from "@/components/studio/shell/StudioEditorShell";
import StudioSiteWidePage from "@/components/studio/StudioSiteWidePage";
import StudioEditSourcePopover from "@/components/studio/StudioEditSourcePopover";
import type { SiteWideTabId } from "@/lib/studio/site-wide-tabs";
import { StudioEditorProvider } from "./StudioEditorContext";
import StudioEditorHeader from "./StudioEditorHeader";
import StudioSaveNotice from "./StudioSaveNotice";
import StudioSectionPalette from "./StudioSectionPalette";
import StudioSettingsPanel from "./StudioSettingsPanel";
import StudioSettingsColumn from "./StudioSettingsColumn";
import StudioAddSectionModal from "./StudioAddSectionModal";
import StudioPageAddFooter from "./StudioPageAddFooter";
import { useLayoutAutosave } from "./useLayoutAutosave";
import { useThemeOverridesCoalesce } from "./useThemeOverridesCoalesce";
import { useSitePageBackground } from "./useSitePageBackground";
import { useHeaderMenu } from "./useHeaderMenu";
import { useAnnouncementBar } from "./useAnnouncementBar";
import { useFooterSettings } from "./useFooterSettings";
import { useSiteButtonColours } from "./useSiteButtonColours";
import { useSiteLinkColour } from "./useSiteLinkColour";
import { useSiteFavicon } from "./useSiteFavicon";
import { useNavTextSize } from "./useNavTextSize";
import { useBrandNameSize } from "./useBrandNameSize";
import { useSiteStyle } from "./useSiteStyle";
import { siteButtonColoursOf } from "@/lib/storefront/site-buttons";
import type { AutosaveTargetInput } from "@/app/dashboard/(gated)/website/autosave/actions";

export default function StudioEditorInner({
  initialNodes,
  metadata,
  templateId,
  previewUrl,
  viewPreviewUrl,
  isPublished,
  liveUrl,
  starter,
  pageId,
  pageTitle,
  pageTemplate,
  commercePageKind,
  returnTo,
  surface = "dashboard",
  pageOptions,
  currentPage,
}: {
  initialNodes: SerializedNodes | null;
  metadata: StudioMetadata;
  templateId: StudioTemplateId;
  previewUrl: string;
  viewPreviewUrl?: string;
  isPublished: boolean;
  liveUrl?: string;
  starter: {
    headline: string;
    subheadline: string | null;
    about: string | null;
    showNextDrop: boolean;
  };
  pageId?: string;
  pageTitle?: string;
  pageTemplate?: CustomPageTemplateId;
  commercePageKind?: CommercePageKind;
  returnTo?: string;
  surface?: "dashboard" | "storefront-preview";
  pageOptions?: { value: string; label: string; href: string }[];
  currentPage?: string;
}) {
  const editorMetadata = useMemo(
    () => ({ ...metadata, templateId }),
    [metadata, templateId],
  );
  const template = resolveStudioTemplate(templateId, metadata.businessMode);
  const [viewportWidth, setViewportWidth] = useState(1280);
  const [addAtIndex, setAddAtIndex] = useState<number | null>(null);
  const [paletteCollapsed, setPaletteCollapsed] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<StudioSaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [pending, startSaveTransition] = useTransition();
  const serializedRef = useRef<string>("");
  const revisionRef = useRef(metadata.draftRevision);
  const manualSaveInFlightRef = useRef(false);
  useEffect(() => {
    revisionRef.current = Math.max(revisionRef.current, metadata.draftRevision);
  }, [metadata.draftRevision]);
  const [changeTick, setChangeTick] = useState(0);
  const autosaveTarget = useMemo<AutosaveTargetInput>(
    () =>
      commercePageKind
        ? { kind: "commerce", commerceKind: commercePageKind }
        : pageId
          ? { kind: "page", pageId }
          : { kind: "home", templateId },
    [commercePageKind, pageId, templateId],
  );
  const { markInteraction, settle, runExclusive, needsLayoutSave } = useLayoutAutosave({
    target: autosaveTarget,
    serializedRef,
    revisionRef,
    changeTick,
    dirty,
    setDirty,
    setSaveStatus,
    setSaveError,
    manualSaveInFlightRef,
  });
  const themeSave = useThemeOverridesCoalesce({ revisionRef, runExclusive });
  const sitePageBackground = useSitePageBackground({
    initial: metadata.resolvedBranding.pageBackground,
    themeSave,
  });
  const headerMenuState = useHeaderMenu({ initial: metadata.headerMenu, revisionRef, runExclusive });
  const announcementState = useAnnouncementBar({ initial: metadata.announcementBar, revisionRef, runExclusive });
  const footerState = useFooterSettings({ initial: metadata.footer, revisionRef, runExclusive });
  const siteButtonState = useSiteButtonColours({
    initial: siteButtonColoursOf(metadata.resolvedBranding),
    themeSave,
  });
  const siteLinkState = useSiteLinkColour({ initial: metadata.resolvedBranding.linkColour, themeSave });
  const navTextSizeState = useNavTextSize({ initial: metadata.resolvedBranding.navTextSize, themeSave });
  const brandNameSizeState = useBrandNameSize({ initial: metadata.resolvedBranding.brandNameSize, themeSave });
  const siteStyleState = useSiteStyle({ initial: metadata.resolvedBranding.siteStyle, themeSave });
  const faviconState = useSiteFavicon({ initial: metadata.resolvedBranding.faviconUrl, revisionRef, runExclusive });
  const [chromeTarget, setChromeTarget] = useState<ChromeTarget>(null);
  const [siteWideOpen, setSiteWideOpen] = useState(false);
  const [siteWideTab, setSiteWideTab] = useState<SiteWideTabId>("text");
  const [headerLayout, setHeaderLayout] = useState<HeaderLayout>(
    metadata.resolvedBranding.headerLayout,
  );
  const [brandMark, setBrandMark] = useState<BrandMarkMode>(
    metadata.resolvedBranding.brandMark,
  );
  const [logoHeight, setLogoHeight] = useState(metadata.resolvedBranding.logoHeight);
  const [headerStyleStatus, setHeaderStyleStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [headerStyleError, setHeaderStyleError] = useState<string | null>(null);

  const setHeaderStyle = useCallback(
    (patch: { headerLayout?: HeaderLayout; brandMark?: BrandMarkMode; logoHeight?: number }) => {
      if (patch.headerLayout) setHeaderLayout(patch.headerLayout);
      if (patch.brandMark) setBrandMark(patch.brandMark);
      if (patch.logoHeight !== undefined) setLogoHeight(patch.logoHeight);
      setHeaderStyleStatus("saving");
      setHeaderStyleError(null);
      startTransition(async () => {
        try {
          const result = await runExclusive(() =>
            saveStorefrontHeaderStyle({ ...patch, expectedRevision: revisionRef.current }),
          );
          if (result.ok) revisionRef.current = result.revision;
          else setHeaderStyleError(result.error);
          setHeaderStyleStatus(result.ok ? "saved" : "error");
        } catch (err) {
          console.error("[header style save]", err);
          setHeaderStyleError("Couldn't reach the server. Try again.");
          setHeaderStyleStatus("error");
        }
      });
    },
    [runExclusive],
  );

  const runSave = useCallback(
    (mode: "save" | "publish") => {
      setSaveStatus("saving");
      setSaveError(null);
      manualSaveInFlightRef.current = true;
      startSaveTransition(async () => {
        try {
          await themeSave.flush();
          await settle();
          if (mode === "save" && !needsLayoutSave()) {
            setDirty(false);
            setSaveStatus("saved");
            return;
          }
          const nodes = serializedRef.current;
          const revision = revisionRef.current;
          const publish = mode === "publish";
          const result: EditorSaveResult | undefined = commercePageKind
            ? await (publish ? publishCommerceLayoutDraft : saveCommerceLayoutDraft)(
                commercePageKind,
                nodes,
                revision,
                returnTo,
              )
            : pageId
              ? await (publish ? publishCustomPageDraft : saveCustomPageDraft)(pageId, nodes, revision, returnTo)
              : await (publish ? publishWebsiteStudioDraft : saveWebsiteStudioDraft)(
                  nodes,
                  templateId,
                  revision,
                  returnTo,
                );
          // Successful saves redirect, so the action resolves without a result.
          if (!result) {
            setDirty(false);
            setSaveStatus("saved");
            return;
          }
          setSaveStatus(result.error === "conflict" ? "conflict" : "error");
          setSaveError(result.message);
        } catch (err) {
          if (String((err as { digest?: unknown } | null)?.digest ?? "").startsWith("NEXT_REDIRECT")) {
            setDirty(false);
            setSaveStatus("saved");
            unstable_rethrow(err);
          }
          console.error("[editor save]", err);
          setSaveStatus("error");
          setSaveError("Could not save. Check your connection and try again.");
        } finally {
          manualSaveInFlightRef.current = false;
        }
      });
    },
    [templateId, pageId, commercePageKind, returnTo, settle, themeSave, needsLayoutSave],
  );
  const onSave = useCallback(() => runSave("save"), [runSave]);
  const onPublish = useCallback(() => runSave("publish"), [runSave]);

  const chrome = useMemo(
    () => ({
      metadata: editorMetadata,
      businessMode: metadata.businessMode,
      viewportWidth,
      setViewportWidth,
      addAtIndex,
      setAddAtIndex,
      previewUrl,
      viewPreviewUrl,
      isPublished,
      liveUrl,
      dirty,
      saveStatus,
      saveError,
      onSave,
      onPublish,
      pending,
      registryMode: "studio" as const,
      templateId,
      templateClass: template.cssClass,
      templateStyle: template.style,
      paletteCollapsed,
      setPaletteCollapsed,
      commercePageKind: commercePageKind ?? null,
      surface,
      chromeTarget,
      setChromeTarget,
      siteWideOpen,
      setSiteWideOpen,
      siteWideTab,
      setSiteWideTab,
      headerLayout,
      brandMark,
      logoHeight,
      previewLogoHeight: setLogoHeight,
      setHeaderStyle,
      headerStyleStatus,
      headerStyleError,
      ...sitePageBackground,
      ...headerMenuState,
      ...announcementState,
      ...footerState,
      ...siteButtonState,
      ...siteLinkState,
      ...navTextSizeState,
      ...brandNameSizeState,
      ...siteStyleState,
      ...faviconState,
      pageOptions,
      currentPage,
    }),
    [
      pageOptions,
      currentPage,
      editorMetadata,
      metadata.businessMode,
      viewportWidth,
      addAtIndex,
      previewUrl,
      viewPreviewUrl,
      isPublished,
      liveUrl,
      dirty,
      saveStatus,
      saveError,
      onSave,
      onPublish,
      pending,
      templateId,
      template.cssClass,
      template.style,
      paletteCollapsed,
      commercePageKind,
      surface,
      chromeTarget,
      siteWideOpen,
      siteWideTab,
      headerLayout,
      brandMark,
      logoHeight,
      setHeaderStyle,
      headerStyleStatus,
      headerStyleError,
      sitePageBackground,
      headerMenuState,
      announcementState,
      footerState,
      siteButtonState,
      siteLinkState,
      navTextSizeState,
      brandNameSizeState,
      siteStyleState,
      faviconState,
    ],
  );

  const starterTree = commercePageKind
    ? buildCommerceStarterTree({
        kind: commercePageKind,
        templateId,
        headline: starter.headline,
      })
    : pageTemplate
      ? buildCustomPageStarterTree({
          template: pageTemplate,
          templateId,
          title: pageTitle ?? "Page",
          headline: starter.headline,
          about: starter.about,
        })
      : buildStudioStarterTree({
          templateId,
          ...starter,
        });

  return (
    <StudioEditorProvider value={chrome}>
      <div
        className={`vendl-studio-editor vendl-studio-editor--preview-first bg-[#f5f5f4] ${
          surface === "storefront-preview"
            ? "min-h-screen border-0"
            : "overflow-hidden rounded-xl border border-[var(--line)]"
        }`}
        onPointerDownCapture={markInteraction}
        onKeyDownCapture={markInteraction}
      >
        <Editor
          resolver={studioResolver}
          indicator={{
            success: "rgb(23 54 31 / 0.35)",
            error: "#dc2626",
            thickness: 2,
          }}
          onNodesChange={(query) => {
            serializedRef.current = query.serialize();
            setChangeTick((t) => t + 1);
          }}
        >
          <StudioEditorHeader />
          <StudioSaveNotice />
          <div className="vendl-studio-editor__workspace">
            <StudioSectionPalette />
            <div className="vendl-studio-editor__canvas-wrap">
              <div
                className={`vendl-studio-editor__viewport ${template.cssClass}`}
                style={{ maxWidth: viewportWidth, ...template.style }}
              >
                <StudioEditorShell metadata={editorMetadata}>
                  <Frame data={initialNodes ?? undefined}>
                    {starterTree}
                  </Frame>
                  <StudioPageAddFooter />
                </StudioEditorShell>
              </div>
            </div>
            <StudioSettingsColumn>
              <StudioSettingsPanel />
            </StudioSettingsColumn>
          </div>
          <StudioAddSectionModal />
          <StudioSiteWidePage />
          <StudioEditSourcePopover />
        </Editor>
      </div>
    </StudioEditorProvider>
  );
}
