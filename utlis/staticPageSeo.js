import { headers } from "next/headers";

const DEFAULT_ORIGIN = "https://ae.ahmedalmaghribi.com";

function getRequestOrigin() {
  const fallback = (process.env.NEXT_PUBLIC_DEFAULT_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, "");
  try {
    const h = headers();
    const rawHost =
      h.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      h.get("host")?.trim() ||
      "";
    const cleanHost = rawHost.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (!cleanHost || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanHost)) {
      return fallback;
    }
    const protocol = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    return `${protocol}://${cleanHost}`;
  } catch {
    return fallback;
  }
}

function parseMetaValue(metaValue) {
  if (!metaValue) return {};
  if (typeof metaValue === "string") {
    const trimmed = metaValue.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed[0] || {} : parsed || {};
    } catch {
      return {};
    }
  }
  if (Array.isArray(metaValue)) {
    return metaValue[0] || {};
  }
  return typeof metaValue === "object" ? metaValue : {};
}

/**
 * Fetch admin-managed SEO meta for a static page.
 * Merges top-level fields with `meta_value` JSON (where `seo_title_ar` and
 * `seo_description_ar` are stored), or returns null on failure.
 */
export async function getStaticPageSEO(pageKey) {
  if (!pageKey || !process.env.NEXT_PUBLIC_API_URL) return null;

  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}api/staticPageSEO`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: getRequestOrigin(),
      },
      body: JSON.stringify({ page: pageKey }),
      next: { revalidate: 60, tags: ["staticPageSEO", `staticPageSEO-${pageKey}`] },
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (!data || data.status === false) return null;

    const meta = parseMetaValue(data.meta_value);
    return {
      ...data,
      seo_title: data.seo_title || meta.seo_title || null,
      seo_description: data.seo_description || meta.seo_description || null,
      seo_title_ar: data.seo_title_ar || meta.seo_title_ar || null,
      seo_description_ar: data.seo_description_ar || meta.seo_description_ar || null,
      seo_image: data.seo_image || meta.seo_image || null,
      index: data.index || meta.index || "index",
    };
  } catch {
    return null;
  }
}
