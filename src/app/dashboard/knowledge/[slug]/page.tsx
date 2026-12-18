import { permanentRedirect } from "next/navigation";
import { requireOwner } from "@/lib/session";

type PageProps = {
  params: Promise<{ slug: string }>;
};

/** Old article URLs stay reserved; content remains in the codebase, but the app
 *  no longer serves them — send people to the Skool guides explainer. */
export default async function KnowledgeArticlePage({ params }: PageProps) {
  await requireOwner();
  await params;
  permanentRedirect("/dashboard/knowledge");
}
