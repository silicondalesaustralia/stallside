import Icon from "@/components/NavIconSvg";

/** Icons for content, website and QR links in the owner sidebar. */
export const CONTENT_NAV_ICONS: Record<string, React.ReactNode> = {
  "/dashboard/categories": (
    <Icon d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
  ),
  "/dashboard/website/pages": (
    <Icon d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />
  ),
  "/dashboard/website/blog/topics": (
    <Icon d="M3 12V4h8l10 10-8 8L3 12z" extra={<path d="M7.5 7.5h.01" />} />
  ),
  "/dashboard/website/blog": (
    <Icon d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
  ),
  "/dashboard/website/redirects": (
    <Icon d="M4 7h11l-3-3M15 7l-3 3M20 17H9l3 3M9 17l3-3" />
  ),
  "/dashboard/website/tags-pixels": (
    <Icon d="M8 8l-5 4 5 4M16 8l5 4-5 4M14 4l-4 16" />
  ),
  "/dashboard/website/domains": (
    <Icon d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  ),
  "/dashboard/shipping": (
    <Icon d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
  ),
  "/dashboard/inventory": (
    <Icon d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8" />
  ),
  "/dashboard/upsells": (
    <Icon d="M3 7h18v4H3zM5 11v9h14v-9M12 7v13M12 7c-2-4-6-3-6-1s3 1 6 1c3 0 6 1 6-1s-4-3-6 1" />
  ),
  "/dashboard/discounts": (
    <Icon d="M3 12V4h8l10 10-8 8L3 12zM9 15l6-6" extra={<path d="M7.5 7.5h.01" />} />
  ),
  "/dashboard/reviews": (
    <Icon d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
  ),
  "/dashboard/product-feeds": (
    <Icon d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16" extra={<circle cx="5" cy="19" r="1" />} />
  ),
  "/dashboard/farmstand": (
    <Icon d="M3 10l9-6 9 6M5 9v11h14V9M9 20v-6h6v6" />
  ),
  "/dashboard/qr": (
    <Icon d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" />
  ),
  "/dashboard/settings/tax": (
    <Icon
      d="M19 5 5 19"
      extra={
        <>
          <circle cx="6.5" cy="6.5" r="2.5" />
          <circle cx="17.5" cy="17.5" r="2.5" />
        </>
      }
    />
  ),
};
