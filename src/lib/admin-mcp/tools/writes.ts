import { z } from "zod";
import { GalleryStatus } from "@/generated/prisma/client";
import {
  createAdminBlogDraft,
  publishAdminBlogPost,
  rejectAdminBlogPost,
  unpublishAdminBlogPost,
  updateAdminBlogPost,
  upsertAdminBlogAuthor,
} from "@/lib/admin-mcp/blog-writes";
import {
  addAdminGalleryStand,
  deleteAdminGalleryStand,
  setAdminGalleryStatus,
} from "@/lib/admin-mcp/gallery-writes";
import {
  createCustomMarketingPage,
  setMarketingPageStatus,
  updateMarketingPage,
  updatePlatformSeo,
} from "@/lib/marketing-cms/writes";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

export function registerWriteTools(server: AdminMcpServer) {
  server.registerTool("create_blog_draft", {
    description: "Create a blog draft.",
    inputSchema: z.object({ title: z.string().optional(), section: z.enum(["NEWS", "GUIDE"]).optional() }),
  }, async (input) => runTool(() => createAdminBlogDraft(input)));

  server.registerTool("update_blog_post", {
    description: "Update a blog post.",
    inputSchema: z.object({
      id: z.string(), title: z.string().optional(), slug: z.string().optional(),
      section: z.enum(["NEWS", "GUIDE"]).optional(), seoTitle: z.string().optional(),
      seoDescription: z.string().optional(), excerpt: z.string().optional(), bodyHtml: z.string().optional(),
      keywords: z.string().optional(), authorId: z.string().optional(),
    }),
  }, async (input) => runTool(() => updateAdminBlogPost(input)));

  server.registerTool("publish_blog_post", {
    description: "Publish or schedule a blog post.",
    inputSchema: z.object({ id: z.string(), scheduledFor: z.string().optional() }),
  }, async ({ id, scheduledFor }) => runTool(() => publishAdminBlogPost(id, scheduledFor)));

  server.registerTool("unpublish_blog_post", {
    description: "Unpublish a blog post.",
    inputSchema: z.object({ id: z.string() }),
  }, async ({ id }) => runTool(() => unpublishAdminBlogPost(id)));

  server.registerTool("reject_blog_post", {
    description: "Reject a blog draft.",
    inputSchema: z.object({ id: z.string(), reason: z.string() }),
  }, async ({ id, reason }) => runTool(() => rejectAdminBlogPost(id, reason)));

  server.registerTool("upsert_blog_author", {
    description: "Create or update a blog author.",
    inputSchema: z.object({
      id: z.string().optional(), name: z.string(), slug: z.string().optional(), jobTitle: z.string(),
      shortBio: z.string(), bio: z.string().optional(), avatarUrl: z.string().optional(),
      expertise: z.array(z.string()).optional(), sameAs: z.array(z.string()).optional(),
      isDefault: z.boolean().optional(), active: z.boolean().optional(),
    }),
  }, async (input) => runTool(() => upsertAdminBlogAuthor(input)));

  server.registerTool("create_marketing_page", {
    description: "Create a custom marketing page draft.",
    inputSchema: z.object({
      path: z.string(), title: z.string(), seoTitle: z.string().optional(),
      seoDescription: z.string().optional(), bodyHtml: z.string().optional(),
    }),
  }, async (input) => runTool(() => createCustomMarketingPage(input)));

  server.registerTool("update_marketing_page", {
    description: "Update marketing page SEO, copy or HTML.",
    inputSchema: z.object({
      path: z.string(), title: z.string().optional(), seoTitle: z.string().optional(),
      seoDescription: z.string().optional(), bodyHtml: z.string().optional(),
      copy: z.record(z.string(), z.unknown()).optional(), noindex: z.boolean().optional(),
    }),
  }, async (input) => runTool(() => updateMarketingPage(input)));

  server.registerTool("set_marketing_page_status", {
    description: "Publish or unpublish a custom marketing page.",
    inputSchema: z.object({ path: z.string(), status: z.enum(["DRAFT", "PUBLISHED"]) }),
  }, async ({ path, status }) => runTool(() => setMarketingPageStatus(path, status)));

  server.registerTool("update_robots", {
    description: "Update marketing robots.txt allow and disallow lists.",
    inputSchema: z.object({ robotsAllow: z.array(z.string()).optional(), robotsDisallow: z.array(z.string()).optional() }),
  }, async (input) => runTool(() => updatePlatformSeo(input)));

  server.registerTool("update_sitemap", {
    description: "Update sitemap extra and exclude paths.",
    inputSchema: z.object({ sitemapExtraPaths: z.array(z.string()).optional(), sitemapExcludePaths: z.array(z.string()).optional() }),
  }, async (input) => runTool(() => updatePlatformSeo(input)));

  server.registerTool("gallery_add", {
    description: "Add an approved gallery stand.",
    inputSchema: z.object({
      displayName: z.string(), location: z.string(), imageUrl: z.string(),
      caption: z.string().optional(), sortOrder: z.number().int().optional(),
    }),
  }, async (input) => runTool(() => addAdminGalleryStand(input)));

  server.registerTool("gallery_set_status", {
    description: "Set gallery stand status.",
    inputSchema: z.object({ id: z.string(), status: z.enum(["PENDING", "APPROVED", "HIDDEN"]) }),
  }, async ({ id, status }) => runTool(() => setAdminGalleryStatus(id, status as GalleryStatus)));

  server.registerTool("gallery_delete", {
    description: "Delete a gallery stand.",
    inputSchema: z.object({ id: z.string() }),
  }, async ({ id }) => runTool(() => deleteAdminGalleryStand(id)));
}
