import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { loadMarketingPage, listPublishedCustomPages } from "@/lib/marketing-cms/load";
import { loadPlatformSeo } from "@/lib/marketing-cms/seo-settings";
import { runTool, type AdminMcpServer } from "@/lib/admin-mcp/tool-kit";

export function registerPageReadTools(server: AdminMcpServer) {
  server.registerTool("list_marketing_pages", {
    description: "List marketing CMS pages.",
    inputSchema: z.object({}),
  }, async () => runTool(() => prisma.marketingPage.findMany({
    orderBy: [{ kind: "asc" }, { path: "asc" }],
    select: { id: true, path: true, kind: true, title: true, seoTitle: true, status: true, noindex: true, updatedAt: true },
  })));

  server.registerTool("get_marketing_page", {
    description: "Get a marketing page by path.",
    inputSchema: z.object({ path: z.string() }),
  }, async ({ path }) => runTool(async () => {
    const page = await loadMarketingPage(path);
    if (!page) throw new Error("Page not found");
    return page;
  }));

  server.registerTool("get_robots", {
    description: "Current marketing robots.txt settings.",
    inputSchema: z.object({}),
  }, async () => runTool(() => loadPlatformSeo()));

  server.registerTool("get_sitemap", {
    description: "Sitemap extras, exclusions and published custom pages.",
    inputSchema: z.object({}),
  }, async () => runTool(async () => {
    const seo = await loadPlatformSeo();
    return { ...seo, customPages: await listPublishedCustomPages() };
  }));
}
