import { headers } from "next/headers";

function getRequestOrigin() {
  try {
    const h = headers();
    const host = h.get("host") || process.env.NEXT_PUBLIC_DEFAULT_ORIGIN;
    const protocol = h.get("x-forwarded-proto") || "https";
    return `${protocol}://${host}`;
  } catch {
    return process.env.NEXT_PUBLIC_DEFAULT_ORIGIN || "";
  }
}

/**
 * Fetch admin-managed SEO meta for a static page.
 * Returns the API payload, or null on any failure (callers fall back to defaults).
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
    return data && data.status !== false ? data : null;
  } catch {
    return null;
  }
}
