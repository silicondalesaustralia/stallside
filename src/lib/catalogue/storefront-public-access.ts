/**
 * Public shop / subdomain / custom-domain pages only after Publish.
 * Owner draft preview (?draft=1) is allowed without publishing.
 */
export function shouldServePublicStorefront(input: {
  isPublished: boolean;
  ownerDraftPreview: boolean;
}): boolean {
  return input.isPublished || input.ownerDraftPreview;
}
