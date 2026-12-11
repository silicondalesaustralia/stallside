import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Bricolage_Grotesque, DM_Sans, Spline_Sans_Mono } from "next/font/google";
import { APP_DOMAIN, APP_NAME, APP_SEO_DESCRIPTION, APP_SEO_TITLE } from "@/lib/constants";
import { DEFAULT_OG_IMAGE } from "@/lib/og-image";
import AdClickCapture from "@/components/AdClickCapture";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import MetaPixel from "@/components/MetaPixel";
import PerformPixel from "@/components/PerformPixel";
import RedditPixel from "@/components/RedditPixel";
import StitchStackIdentity from "@/components/StitchStackIdentity";
import NativeShellBootstrap from "@/components/NativeShellBootstrap";
import NavigationBusy from "@/components/NavigationBusy";
import V2AnnouncementBanner from "@/components/V2AnnouncementBanner";
import "./globals.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  // Variable font only — discrete weight woff2 URLs on gstatic currently 404
  // and break Turbopack production builds.
  axes: ["opsz"],
});

const body = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

const mono = Spline_Sans_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL(`https://${APP_DOMAIN}`),
  title: {
    default: APP_SEO_TITLE,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_SEO_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: `https://${APP_DOMAIN}`,
    siteName: APP_NAME,
    title: APP_SEO_TITLE,
    description: APP_SEO_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: APP_SEO_TITLE,
    description: APP_SEO_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/brand/app-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#17361f",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = (await headers()).get("x-stallside-pathname") ?? "";
  const loadTracking =
    !pathname.startsWith("/dashboard") && !pathname.startsWith("/admin");
  const showMainV2Banner =
    loadTracking && !pathname.startsWith("/s/");

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <AdClickCapture />
        {loadTracking ? (
          <>
            <GoogleAnalytics />
            <MetaPixel />
            <StitchStackIdentity />
            <PerformPixel />
            <RedditPixel />
          </>
        ) : null}
        <NativeShellBootstrap />
        <Suspense fallback={null}>
          <NavigationBusy />
        </Suspense>
        {showMainV2Banner ? <V2AnnouncementBanner /> : null}
        {children}
      </body>
    </html>
  );
}
