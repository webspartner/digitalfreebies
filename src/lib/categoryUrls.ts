export const TOP_LEVEL_CATEGORY_ROUTES: Record<string, string> = {
  'student-freebies': '/students',
};

export const RESERVED_ROOT_SLUGS = new Set([
  'api',
  'brand',
  'category',
  'df-admin77',
  'disclaimer',
  'forum',
  'freebies',
  'legal',
  'privacy-policy',
  'robots.txt',
  'search',
  'sitemap',
  'sitemap.xml',
  'students',
  'terms-of-service',
]);

/**
 * Returns the canonical public href for a category slug.
 */
export function getCategoryHref(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  return TOP_LEVEL_CATEGORY_ROUTES[normalized] || `/category/${normalized}`;
}

/**
 * Returns the canonical public href for a Special Category display name (e.g. "Student Freebies" -> "/students").
 */
export function getSpecialCategoryHref(name: string): string {
  const slug = name.trim().toLowerCase().replace(/\s+/g, '-');
  return getCategoryHref(slug);
}

/**
 * Checks whether the current pathname corresponds to the given category slug.
 */
export function isCategoryRouteActive(pathname: string | null, slug: string): boolean {
  if (!pathname) return false;
  const href = getCategoryHref(slug);
  return pathname === href || pathname.startsWith(`${href}/`);
}
