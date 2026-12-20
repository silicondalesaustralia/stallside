-- CreateEnum
CREATE TYPE "MarketingPageKind" AS ENUM ('SYSTEM', 'CUSTOM');

-- CreateEnum
CREATE TYPE "MarketingPageStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateTable
CREATE TABLE "AdminMcpToken" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AdminMcpToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingPage" (
    "id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "kind" "MarketingPageKind" NOT NULL DEFAULT 'SYSTEM',
    "title" TEXT NOT NULL DEFAULT '',
    "seoTitle" TEXT NOT NULL DEFAULT '',
    "seoDescription" TEXT NOT NULL DEFAULT '',
    "copy" JSONB NOT NULL DEFAULT '{}',
    "bodyHtml" TEXT NOT NULL DEFAULT '',
    "status" "MarketingPageStatus" NOT NULL DEFAULT 'PUBLISHED',
    "noindex" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSeoSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "robotsAllow" TEXT[] DEFAULT ARRAY['/']::TEXT[],
    "robotsDisallow" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sitemapExtraPaths" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sitemapExcludePaths" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSeoSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminMcpToken_tokenHash_key" ON "AdminMcpToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AdminMcpToken_createdByUserId_idx" ON "AdminMcpToken"("createdByUserId");

-- CreateIndex
CREATE INDEX "AdminMcpToken_revokedAt_idx" ON "AdminMcpToken"("revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingPage_path_key" ON "MarketingPage"("path");

-- CreateIndex
CREATE INDEX "MarketingPage_kind_status_idx" ON "MarketingPage"("kind", "status");

-- AddForeignKey
ALTER TABLE "AdminMcpToken" ADD CONSTRAINT "AdminMcpToken_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "PlatformSeoSettings" ("id", "robotsAllow", "robotsDisallow", "sitemapExtraPaths", "sitemapExcludePaths", "updatedAt")
VALUES (
  'default',
  ARRAY['/']::TEXT[],
  ARRAY['/dashboard', '/admin', '/api', '/login', '/onboarding', '/checkout', '/s/*/cart', '/studio-preview', '/craft-preview', '/puck-preview', '/*?draft=1']::TEXT[],
  ARRAY[]::TEXT[],
  ARRAY[]::TEXT[],
  CURRENT_TIMESTAMP
);

INSERT INTO "MarketingPage" ("id", "path", "kind", "title", "seoTitle", "seoDescription", "copy", "bodyHtml", "status", "noindex", "createdAt", "updatedAt")
VALUES
  ('mp_home', '/', 'SYSTEM', 'Home', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_about', '/about', 'SYSTEM', 'About', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_sell', '/sell', 'SYSTEM', 'Sell', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_features', '/features', 'SYSTEM', 'Features', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_contact', '/contact', 'SYSTEM', 'Contact', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_privacy', '/privacy', 'SYSTEM', 'Privacy', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_terms', '/terms', 'SYSTEM', 'Terms', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_dmca', '/dmca', 'SYSTEM', 'DMCA', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_changelog', '/changelog', 'SYSTEM', 'Changelog', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_gallery', '/testimonials-and-gallery', 'SYSTEM', 'Testimonials and gallery', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_featured', '/featured-on', 'SYSTEM', 'Featured on', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_guides', '/guides', 'SYSTEM', 'Guides', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_news', '/farms-stand-news', 'SYSTEM', 'Farm Stand News', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_authors', '/authors', 'SYSTEM', 'Authors', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_editorial', '/editorial-policy', 'SYSTEM', 'Editorial policy', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_stall', '/stall', 'SYSTEM', 'Stall', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_preorders', '/pre-orders', 'SYSTEM', 'Pre-orders', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_sell_food', '/sell-food-from-home', 'SYSTEM', 'Sell food from home', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mp_cottage', '/cottage-food-laws', 'SYSTEM', 'Cottage food laws', '', '', '{}', '', 'PUBLISHED', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
