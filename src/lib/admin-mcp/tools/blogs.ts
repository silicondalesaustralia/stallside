import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  loadAdminBlogCounts,
  loadAdminBlogPosts,
  loadAdminBlogRevisions,
  loadAdminBlogTopics,
  parseAdminBlogTab,
} from "@/lib/blog/admin-queries";
import { loadAiVisibility } from "@/lib/blog/ai-visibility-queries";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

export function registerBlogReadTools(server: AdminMcpServer) {
  server.registerTool("blog_queue", {
    description: "Blog admin queue: counts, posts, revisions or topics.",
    inputSchema: z.object({ tab: z.string().optional() }),
  }, async ({ tab }) => runTool(async () => {
    const parsed = parseAdminBlogTab(tab);
    const now = new Date();
    const counts = await loadAdminBlogCounts(now);
    if (parsed === "revisions") return { counts, revisions: await loadAdminBlogRevisions() };
    if (parsed === "topics") return { counts, topics: await loadAdminBlogTopics() };
    return { counts, posts: await loadAdminBlogPosts(parsed, now) };
  }));

  server.registerTool("get_blog_post", {
    description: "Get a blog post by id or slug.",
    inputSchema: z.object({ id: z.string() }),
  }, async ({ id }) => runTool(async () => {
    const post = await prisma.blogPost.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: { revisions: { where: { status: "PENDING" }, select: { id: true, createdAt: true } } },
    });
    if (!post) throw new Error("Post not found");
    return post;
  }));

  server.registerTool("list_blog_authors", {
    description: "List blog authors.",
    inputSchema: z.object({}),
  }, async () => runTool(() => prisma.blogAuthor.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { posts: true } } },
  })));

  server.registerTool("get_blog_author", {
    description: "Get a blog author by id.",
    inputSchema: z.object({ id: z.string() }),
  }, async ({ id }) => runTool(async () => {
    const author = await prisma.blogAuthor.findUnique({ where: { id } });
    if (!author) throw new Error("Author not found");
    return author;
  }));

  server.registerTool("list_blog_revisions", {
    description: "Pending blog revisions.",
    inputSchema: z.object({}),
  }, async () => runTool(() => loadAdminBlogRevisions()));

  server.registerTool("get_blog_revision", {
    description: "Get a blog revision by id.",
    inputSchema: z.object({ id: z.string() }),
  }, async ({ id }) => runTool(async () => {
    const revision = await prisma.blogPostRevision.findUnique({
      where: { id },
      include: { post: { select: { id: true, title: true, slug: true, section: true } } },
    });
    if (!revision) throw new Error("Revision not found");
    return revision;
  }));

  server.registerTool("blog_ai_visibility", {
    description: "AI visibility trend for Vendl content.",
    inputSchema: z.object({}),
  }, async () => runTool(() => loadAiVisibility()));
}
