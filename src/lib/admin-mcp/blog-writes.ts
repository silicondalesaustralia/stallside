import { prisma } from "@/lib/prisma";
import { publishBlockers } from "@/lib/blog/admin-form";
import { defaultBlogAuthorId } from "@/lib/blog/authors";
import { revalidateBlogAuthor, revalidateBlogPost } from "@/lib/blog/revalidate";
import { uniqueBlogSlug, slugifyBlogTitle } from "@/lib/blog/slug";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize-blog-html";

export async function createAdminBlogDraft(input: {
  title?: string;
  section?: "NEWS" | "GUIDE";
}) {
  const title = input.title?.trim() || "Untitled post";
  return prisma.blogPost.create({
    data: {
      slug: await uniqueBlogSlug(title === "Untitled post" ? `untitled-${Date.now()}` : title),
      title,
      seoTitle: title.slice(0, 70),
      seoDescription: "",
      excerpt: "",
      bodyHtml: "",
      section: input.section ?? "GUIDE",
      source: "MANUAL",
      authorId: await defaultBlogAuthorId(),
    },
    select: { id: true, slug: true, title: true, status: true },
  });
}

export async function updateAdminBlogPost(input: {
  id: string;
  title?: string;
  slug?: string;
  section?: "NEWS" | "GUIDE";
  seoTitle?: string;
  seoDescription?: string;
  excerpt?: string;
  bodyHtml?: string;
  keywords?: string;
  authorId?: string;
}) {
  const existing = await prisma.blogPost.findUnique({ where: { id: input.id } });
  if (!existing) throw new Error("Post not found");
  const slug =
    existing.publishedAt || !input.slug || input.slug === existing.slug
      ? existing.slug
      : await uniqueBlogSlug(input.slug, existing.id);
  const post = await prisma.blogPost.update({
    where: { id: existing.id },
    data: {
      title: input.title?.trim() || existing.title,
      slug,
      section: input.section ?? existing.section,
      seoTitle: input.seoTitle ?? existing.seoTitle,
      seoDescription: input.seoDescription ?? existing.seoDescription,
      excerpt: input.excerpt ?? existing.excerpt,
      bodyHtml: input.bodyHtml === undefined ? existing.bodyHtml : sanitizeBlogHtml(input.bodyHtml),
      keywords: input.keywords ?? existing.keywords,
      authorId: input.authorId ?? existing.authorId,
    },
  });
  if (existing.status === "PUBLISHED") {
    revalidateBlogPost(existing.section, existing.slug, existing.alsoListedIn);
    revalidateBlogPost(post.section, post.slug, post.alsoListedIn);
  }
  return { id: post.id, slug: post.slug, status: post.status };
}

export async function publishAdminBlogPost(id: string, scheduledFor?: string) {
  const post = await prisma.blogPost.findUnique({ where: { id } });
  if (!post) throw new Error("Post not found");
  const blockers = publishBlockers(post);
  if (!post.authorId) blockers.push("Choose an author");
  if (blockers.length) throw new Error(blockers.join("; "));
  const when = scheduledFor ? new Date(scheduledFor) : null;
  if (scheduledFor && (!when || Number.isNaN(when.getTime()) || when <= new Date())) {
    throw new Error("Pick a future date and time to schedule");
  }
  const now = new Date();
  const publishedAt = when ?? now;
  const updated = await prisma.blogPost.update({
    where: { id },
    data: { status: "PUBLISHED", publishedAt, contentUpdatedAt: publishedAt, rejectionReason: null },
  });
  revalidateBlogPost(updated.section, updated.slug, updated.alsoListedIn);
  return { id: updated.id, status: updated.status, publishedAt: updated.publishedAt };
}

export async function unpublishAdminBlogPost(id: string) {
  const post = await prisma.blogPost.update({ where: { id }, data: { status: "ARCHIVED" } });
  revalidateBlogPost(post.section, post.slug, post.alsoListedIn);
  return { id: post.id, status: post.status };
}

export async function rejectAdminBlogPost(id: string, reason: string) {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error("Add a reason so the agent can learn from it");
  return prisma.blogPost.update({
    where: { id },
    data: { status: "REJECTED", rejectionReason: trimmed.slice(0, 2000) },
    select: { id: true, status: true },
  });
}

export async function upsertAdminBlogAuthor(input: {
  id?: string;
  name: string;
  slug?: string;
  jobTitle: string;
  shortBio: string;
  bio?: string;
  avatarUrl?: string;
  expertise?: string[];
  sameAs?: string[];
  isDefault?: boolean;
  active?: boolean;
}) {
  const slug = slugifyBlogTitle(input.slug || input.name);
  const data = {
    name: input.name.trim(),
    slug,
    jobTitle: input.jobTitle.trim(),
    shortBio: input.shortBio.trim(),
    bio: input.bio?.trim() ?? "",
    avatarUrl: input.avatarUrl?.trim() || null,
    expertise: input.expertise ?? [],
    sameAs: input.sameAs ?? [],
    isDefault: Boolean(input.isDefault && input.active !== false),
    active: input.active !== false,
  };
  const author = input.id
    ? await prisma.blogAuthor.update({ where: { id: input.id }, data })
    : await prisma.blogAuthor.create({ data });
  if (data.isDefault) {
    await prisma.blogAuthor.updateMany({
      where: { isDefault: true, id: { not: author.id } },
      data: { isDefault: false },
    });
  }
  revalidateBlogAuthor(author.slug);
  return { id: author.id, slug: author.slug, name: author.name };
}
