const PRODUCTION_SITE_URL = "https://shop.neumopractice.com";
const DEVELOPMENT_SITE_URL = "http://localhost:3000";

export function getCanonicalSiteUrl(requestOrigin?: string | null) {
  const configuredSiteUrl = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

  if (process.env.VERCEL_ENV === "production") {
    return configuredSiteUrl ?? PRODUCTION_SITE_URL;
  }

  return configuredSiteUrl ?? normalizeSiteUrl(requestOrigin) ?? DEVELOPMENT_SITE_URL;
}

export function safeInternalAdminPath(value?: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("://")) {
    return "/admin";
  }

  try {
    const parsed = new URL(value, PRODUCTION_SITE_URL);
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    return path.startsWith("/admin") ? path : "/admin";
  } catch {
    return "/admin";
  }
}

function normalizeSiteUrl(value?: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);
    return url.origin;
  } catch {
    return null;
  }
}
