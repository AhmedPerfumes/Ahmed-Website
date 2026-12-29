import { getStaticPageSEO } from "./staticPageSeo";

const DEFAULT_ORIGIN = "https://ae.ahmedalmaghribi.com";

/** Decode common HTML entities and strip tags / extra whitespace. */
export function sanitizeText(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function absoluteImage(image, baseUrl) {
  if (!image) return null;
  if (/^https?:\/\//i.test(image)) return image;
  if (String(image).startsWith("/")) return `${baseUrl}${image}`;
  const storage = process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "")}/storage/`
    : `${baseUrl}/`;
  return `${storage}${String(image).replace(/^\/+/, "")}`;
}

/** Build a Next.js metadata object from resolved values. */
export function buildPageMetadata({
  title,
  description,
  image,
  locale = "en",
  path = "/",
  index = true,
}) {
  const baseUrl = (process.env.NEXT_PUBLIC_DEFAULT_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, "");
  const cleanPath = path === "/" ? "" : `/${String(path).replace(/^\/+|\/+$/g, "")}`;
  const canonical = `${baseUrl}/${locale}${cleanPath}`;
  const images = image ? [{ url: absoluteImage(image, baseUrl) }] : undefined;

  return {
    metadataBase: new URL(baseUrl),
    title,
    description,
    icons: { icon: "/assets/images/ahmed-favicon.png" },
    robots: index
      ? { index: true, follow: true }
      : { index: false, follow: false },
    alternates: {
      canonical,
      languages: {
        "ar-AE": `${baseUrl}/ar${cleanPath}`,
        en: `${baseUrl}/en${cleanPath}`,
        "x-default": `${baseUrl}/en${cleanPath}`,
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: "Ahmed Al Maghribi Perfumes",
      locale: locale === "ar" ? "ar_AE" : "en_AE",
      type: "website",
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title,
      description,
      ...(images ? { images: images.map((i) => i.url) } : {}),
    },
  };
}

/**
 * Metadata for a static page: admin-managed SEO (Static Page SEO plugin)
 * with the supplied defaults as fallback.
 */
export async function buildStaticPageMetadata({
  pageKey,
  locale = "en",
  path,
  defaultTitle,
  defaultDesc,
  defaultImage,
}) {
  const seo = await getStaticPageSEO(pageKey);
  const isArabic = locale === "ar";

  const title =
    sanitizeText(isArabic ? seo?.seo_title_ar : seo?.seo_title) || defaultTitle;
  const description =
    sanitizeText(isArabic ? seo?.seo_description_ar : seo?.seo_description) || defaultDesc;

  return buildPageMetadata({
    title,
    description,
    image: seo?.seo_image || defaultImage,
    locale,
    path: path ?? (pageKey === "home" ? "/" : `/${pageKey}`),
    index: seo?.index !== "noindex",
  });
}

/**
 * Wrap a page's existing generateMetadata so its title/description/image become the
 * fallbacks for buildStaticPageMetadata. Other keys (keywords, etc.) are preserved.
 */
export function withStaticPageSeo({ pageKey, path }, legacyGenerateMetadata) {
  return async function generateMetadata(props) {
    const resolvedParams = await props?.params;
    const locale = resolvedParams?.locale || "en";
    const base = (await legacyGenerateMetadata({ ...props, params: { ...resolvedParams, locale } })) || {};

    const seo = await buildStaticPageMetadata({
      pageKey,
      locale,
      path,
      defaultTitle: base.title,
      defaultDesc: base.description,
      defaultImage: base.openGraph?.images?.[0]?.url,
    });

    const baseImages = base.openGraph?.images;
    return {
      ...base,
      ...seo,
      openGraph: {
        ...base.openGraph,
        ...seo.openGraph,
        images: seo.openGraph.images ?? baseImages,
      },
    };
  };
}
