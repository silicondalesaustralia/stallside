import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { encode, getToken } from "@auth/core/jwt";
import {
  SESSION_MAX_AGE_SEC,
  requestIsSecure,
  sessionCookieName,
} from "@/lib/auth-session";
import { APP_DOMAIN } from "@/lib/constants";
import { resolveHostname } from "@/lib/tenancy/hostname";
import { appRedirectHost, stagingRootHost } from "@/lib/tenancy/host-mode";
import { betaAppMainOnlyPath, betaAppSkipsCron, mainAppUrl } from "@/lib/beta-app";
import { requestPublicHostname } from "@/lib/tenancy/request-hostname";
import { legacyStorefrontRedirect } from "@/lib/tenancy/legacy-redirects";
import { resolveCustomDomainSlug } from "@/lib/domains/middleware-lookup";
import { resolveFarmstandOnSellerHost } from "@/lib/tenancy/farmstand-routing";
import { isNoindexStagingHost } from "@/lib/seo/staging-noindex";

const STALLSIDE_HOSTS = new Set(["stallside.app", "www.stallside.app"]);

/** Permanent www → apex so marketing and sitemap stay on one host. */
function wwwToApexRedirect(request: NextRequest, host: string): NextResponse | null {
  const staging = stagingRootHost();
  let apex: string | null = null;
  if (host === `www.${APP_DOMAIN}`) apex = APP_DOMAIN;
  else if (host === `www.${staging}`) apex = staging;
  if (!apex) return null;
  const proto = requestIsSecure(request) ? "https" : "http";
  const dest = new URL(
    `${proto}://${apex}${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return NextResponse.redirect(dest, 308);
}

/** This environment's app host (vendl.app, or the staging host on staging), so checkout and login stay on it. */
function apexOrigin(request: NextRequest): string {
  const proto = requestIsSecure(request) ? "https" : "http";
  return `${proto}://${appRedirectHost()}`;
}

function keepOnStallside(pathname: string): boolean {
  return (
    pathname === "/s" ||
    pathname.startsWith("/s/") ||
    pathname.startsWith("/checkout/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/unsubscribe/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname.includes(".")
  );
}

/** Card / PayPal returns to the website's own thank-you page (`/shop/{slug}/checkout/success`). */
function isApexCheckoutPath(pathname: string): boolean {
  return pathname.startsWith("/checkout/") && pathname !== "/checkout/success";
}

const TENANT_SEO_FILES = new Set([
  "/sitemap.xml",
  "/robots.txt",
  "/feeds/google-merchant.xml",
  "/feeds/chatgpt-products.csv",
]);

function tenantRewritePath(slug: string, pathname: string): string | null {
  if (TENANT_SEO_FILES.has(pathname)) return `/shop/${slug}${pathname}`;
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest" ||
    pathname.includes(".")
  ) {
    return null;
  }

  const shopPrefix = `/shop/${slug}`;
  if (pathname === shopPrefix || pathname.startsWith(`${shopPrefix}/`)) {
    return pathname;
  }

  if (
    pathname.startsWith("/s/") ||
    isApexCheckoutPath(pathname) ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname === "/f" ||
    pathname.startsWith("/f/")
  ) {
    return null;
  }

  if (pathname === "/") return shopPrefix;
  return `${shopPrefix}${pathname}`;
}

function shouldRedirectTenantToApex(pathname: string): boolean {
  return (
    pathname.startsWith("/s/") ||
    isApexCheckoutPath(pathname) ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup")
  );
}

async function applyTenantRewrite(
  request: NextRequest,
  slug: string,
  pathname: string,
) {
  const farmstand = await resolveFarmstandOnSellerHost(slug, pathname, request.nextUrl);
  if (farmstand?.kind === "redirect-apex") {
    const dest = new URL(
      `${apexOrigin(request)}${farmstand.path}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(dest, 307);
  }
  if (shouldRedirectTenantToApex(pathname) && !farmstand) {
    const dest = new URL(
      `${apexOrigin(request)}${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(dest, 307);
  }

  const rewritten = farmstand?.path ?? tenantRewritePath(slug, pathname);
  if (rewritten && rewritten !== pathname) {
    const url = request.nextUrl.clone();
    url.pathname = rewritten;
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-vendl-tenant-slug", slug);
    requestHeaders.set("x-stallside-pathname", rewritten);
    requestHeaders.set("x-stallside-search", request.nextUrl.search);
    return NextResponse.rewrite(url, {
      request: { headers: requestHeaders },
    });
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-vendl-tenant-slug", slug);
  requestHeaders.set("x-stallside-pathname", pathname);
  requestHeaders.set("x-stallside-search", request.nextUrl.search);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export async function middleware(request: NextRequest) {
  const response = await routeRequest(request);
  if (isNoindexStagingHost(requestPublicHostname(request))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

async function routeRequest(request: NextRequest) {
  const hostHeader = requestPublicHostname(request);
  const host = hostHeader;
  const pathname = request.nextUrl.pathname;

  if (betaAppSkipsCron(pathname)) {
    return NextResponse.json({ skipped: "not run on the beta app" });
  }
  if (betaAppMainOnlyPath(pathname, request.nextUrl.search)) {
    return NextResponse.redirect(`${mainAppUrl()}${pathname}${request.nextUrl.search}`, 307);
  }

  const wwwRedirect = wwwToApexRedirect(request, host);
  if (wwwRedirect) return wwwRedirect;

  const legacyDest = legacyStorefrontRedirect(
    pathname,
    request.nextUrl.search,
  );
  if (legacyDest) {
    const dest = request.nextUrl.clone();
    const [pathPart, queryPart] = legacyDest.split("?");
    dest.pathname = pathPart || "/";
    dest.search = queryPart ? `?${queryPart}` : "";
    return NextResponse.redirect(dest, 308);
  }

  // Must reach the Node host-lookup route before custom-domain handling.
  // Otherwise middleware fetches itself, gets /not-found, and stallside → vendl.
  if (
    pathname.startsWith("/api/tenancy/host-lookup") ||
    pathname.startsWith("/api/tenancy/farmstand-lookup")
  ) {
    return NextResponse.next();
  }

  const resolution = resolveHostname(hostHeader);

  // Legacy stallside hosts skip custom-domain handling: printed QR posters (/s/...),
  // checkout and API paths must keep being served there.
  if (resolution.type === "CUSTOM_DOMAIN" && !STALLSIDE_HOSTS.has(host)) {
    const slug = await resolveCustomDomainSlug(
      resolution.hostname,
      request.nextUrl,
    );
    if (slug) {
      return applyTenantRewrite(request, slug, pathname);
    }
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  if (STALLSIDE_HOSTS.has(host) && !keepOnStallside(pathname)) {
    const dest = new URL(
      `https://${APP_DOMAIN}${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(dest, 308);
  }

  if (
    (resolution.type === "VENDL_SUBDOMAIN" ||
      resolution.type === "STAGING_SUBDOMAIN" ||
      resolution.type === "LOCAL_SUBDOMAIN") &&
    "slug" in resolution
  ) {
    return applyTenantRewrite(request, resolution.slug, pathname);
  }

  const requestHeaders = new Headers(request.headers);
  // Only applyTenantRewrite may set this; it switches seller tags on and Vendl's off.
  requestHeaders.delete("x-vendl-tenant-slug");
  requestHeaders.set("x-stallside-pathname", pathname);
  requestHeaders.set("x-stallside-search", request.nextUrl.search);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/auth")
  ) {
    await refreshSessionCookie(request, response);
  }
  return response;
}

async function refreshSessionCookie(
  request: NextRequest,
  response: NextResponse,
) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return;

  const secure = requestIsSecure(request);
  const preferredName = sessionCookieName(secure);
  const fallbackName = sessionCookieName(!secure);

  try {
    let cookieName = preferredName;
    let token = await getToken({
      req: request,
      secret,
      secureCookie: secure,
      salt: preferredName,
      cookieName: preferredName,
    });

    if (!token) {
      token = await getToken({
        req: request,
        secret,
        secureCookie: !secure,
        salt: fallbackName,
        cookieName: fallbackName,
      });
      if (!token) return;
      cookieName = fallbackName;
    }

    const { exp: _exp, iat: _iat, jti: _jti, ...payload } = token;
    const value = await encode({
      token: payload,
      secret,
      maxAge: SESSION_MAX_AGE_SEC,
      salt: cookieName,
    });

    response.cookies.set(cookieName, value, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: cookieName.startsWith("__Secure-"),
      maxAge: SESSION_MAX_AGE_SEC,
    });
  } catch {
    // Leave existing cookie alone if refresh fails
  }
}

export const config = {
  // Static assets skip middleware; .txt/.xml/.csv stay in for tenant SEO and product feeds.
  matcher: [
    "/((?!_next/static|_next/image|.*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|css|js|map|mp4|webm)$).*)",
  ],
};
