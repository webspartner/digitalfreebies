export interface PostOfferForMatching {
  id: number;
  title: string;
  brand: string;
  shortDescription: string;
  fullDescription: string | null;
  category: string;
  specialCategory: string | null;
  tags: string | null;
}

export interface FeaturedCandidateOffer {
  id: number;
  slug: string;
  title: string;
  brand: string;
  shortDescription: string;
  imageUrl: string | null;
  logoUrl: string | null;
  category: string;
  specialCategory: string | null;
  regions: string | null;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: Date | string;
}

const GENERIC_ALIAS_STOPWORDS = new Set([
  'free',
  'pro',
  'plus',
  'prime',
  'cloud',
  'music',
  'video',
  'games',
  'gaming',
  'learn',
  'learning',
  'studio',
  'store',
  'pass',
  'mail',
  'chat',
  'code',
  'data',
  'tech',
  'web',
  'app',
  'one',
  'all',
  'new',
  'epic',
  'open',
  'live',
  'real',
  'fast',
  'safe',
  'easy',
  'pure',
  'smart',
  'best',
  'super',
  'ultra',
  'mega',
  'high',
  'good',
  'auto',
  'link',
  'core',
  'next',
  'more',
  'apple',
  'student',
  'office',
  'creative',
]);

const STRIPPABLE_SUFFIXES = [
  'creative cloud',
  '365',
  'vpn',
  'cloud',
  'prime',
  'premium',
  'pro',
  'plus',
  'office',
  'education',
  'student',
  'learning',
  'store',
  'pass',
  'music',
  'studio',
  'ai',
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalize a brand name to its core base name for grouping / same-brand comparison.
 * E.g. "Microsoft 365" -> "microsoft", "Adobe Creative Cloud" -> "adobe", "Disney+" -> "disney"
 */
export function getBrandBase(brand: string): string {
  let base = brand.trim().toLowerCase().replace(/\s+/g, ' ');
  if (base.endsWith('+')) {
    const withoutPlus = base.slice(0, -1).trim();
    if (withoutPlus.length >= 4 && !GENERIC_ALIAS_STOPWORDS.has(withoutPlus)) {
      base = withoutPlus;
    }
  }
  for (const suffix of STRIPPABLE_SUFFIXES) {
    const ending = ` ${suffix}`;
    if (base.endsWith(ending)) {
      const stripped = base.slice(0, -ending.length).trim();
      if (stripped.length >= 4 && !GENERIC_ALIAS_STOPWORDS.has(stripped)) {
        base = stripped;
        break;
      }
    }
  }
  return base;
}

/**
 * Returns whether two brand strings refer to the same brand.
 */
export function isSameBrand(brandA: string, brandB: string): boolean {
  const a = brandA.trim().toLowerCase();
  const b = brandB.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const baseA = getBrandBase(a);
  const baseB = getBrandBase(b);
  return baseA.length >= 4 && baseA === baseB;
}

/**
 * Build high-precision search terms for a candidate brand name.
 * Always includes the full brand name, plus safe variants for "+" and product suffixes
 * (e.g. "Disney+" -> ["Disney+", "Disney Plus", "Disney"], "Microsoft 365" -> ["Microsoft 365", "Microsoft"]).
 */
function getBrandMatchTerms(brand: string): string[] {
  const trimmed = brand.trim();
  if (trimmed.length < 2) return [];

  const terms = new Set<string>([trimmed]);

  if (trimmed.includes('+')) {
    terms.add(trimmed.replace(/\+/g, ' Plus').replace(/\s+/g, ' ').trim());
    const withoutPlus = trimmed.replace(/\+/g, '').trim();
    if (withoutPlus.length >= 4 && !GENERIC_ALIAS_STOPWORDS.has(withoutPlus.toLowerCase())) {
      terms.add(withoutPlus);
    }
  }

  const lower = trimmed.toLowerCase();
  for (const suffix of STRIPPABLE_SUFFIXES) {
    const ending = ` ${suffix}`;
    if (lower.endsWith(ending)) {
      const stripped = trimmed.slice(0, -ending.length).trim();
      if (stripped.length >= 4 && !GENERIC_ALIAS_STOPWORDS.has(stripped.toLowerCase())) {
        terms.add(stripped);
      }
    }
  }

  return Array.from(terms);
}

/**
 * Find the first whole-word match index of `term` inside `text`, or -1 if absent.
 * Uses alphanumeric lookaround so brands containing "+" or "." (like "Disney+") match accurately.
 */
function findWholeWordIndex(text: string, term: string): number {
  if (!text || !term) return -1;
  const escaped = escapeRegExp(term).replace(/\s+/g, '\\s+');
  const flags = term.length <= 2 ? '' : 'i';
  const regex = new RegExp(`(?<![a-zA-Z0-9])${escaped}(?![a-zA-Z0-9])`, flags);
  const match = regex.exec(text);
  return match ? match.index : -1;
}

function parseTagsText(rawTags: string | null): string {
  if (!rawTags) return '';
  try {
    const parsed = JSON.parse(rawTags);
    if (Array.isArray(parsed)) {
      return parsed.filter((t): t is string => typeof t === 'string').join(' | ');
    }
  } catch {
    return rawTags;
  }
  return '';
}

function compareOffers(a: FeaturedCandidateOffer, b: FeaturedCandidateOffer): number {
  if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  const timeA = new Date(a.createdAt).getTime();
  const timeB = new Date(b.createdAt).getTime();
  if (timeA !== timeB) return timeB - timeA;
  return b.id - a.id;
}

/**
 * Automatically ranks featured freebies for a post detail page:
 * 1. Offers from OTHER brands explicitly mentioned in the post (title, shortDescription, tags, fullDescription).
 *    Multiple mentioned brands are interleaved round-robin ordered by mention strength/position.
 * 2. Other offers from the SAME brand as the current post (e.g., other Adobe offers on an Adobe post).
 * 3. Offers from the SAME category (preferring same specialCategory & featured).
 * 4. Site-wide featured / newest active offers as final fallback.
 */
export function rankPostFeaturedOffers(
  currentOffer: PostOfferForMatching,
  candidates: FeaturedCandidateOffer[],
  maxReturn = 18
): FeaturedCandidateOffer[] {
  const pool = candidates.filter((c) => c.id !== currentOffer.id);
  if (pool.length === 0) return [];

  const titleText = currentOffer.title || '';
  const shortDescText = currentOffer.shortDescription || '';
  const fullDescText = currentOffer.fullDescription || '';
  const tagsText = parseTagsText(currentOffer.tags);

  // Group non-same-brand candidates by normalized brand key
  const brandGroups = new Map<
    string,
    { terms: Set<string>; offers: FeaturedCandidateOffer[] }
  >();
  const sameBrandOffers: FeaturedCandidateOffer[] = [];

  for (const cand of pool) {
    if (isSameBrand(cand.brand, currentOffer.brand)) {
      sameBrandOffers.push(cand);
      continue;
    }

    const key = getBrandBase(cand.brand) || cand.brand.trim().toLowerCase();
    if (!key) continue;

    let group = brandGroups.get(key);
    if (!group) {
      group = { terms: new Set<string>(), offers: [] };
      brandGroups.set(key, group);
    }
    for (const term of getBrandMatchTerms(cand.brand)) {
      group.terms.add(term);
    }
    group.offers.push(cand);
  }

  // Tier 1: Score mentioned brands across title, shortDescription, tags, fullDescription
  const mentionedGroups: { score: number; offers: FeaturedCandidateOffer[] }[] = [];

  for (const group of brandGroups.values()) {
    let bestTitleIdx = -1;
    let bestShortIdx = -1;
    let bestTagsIdx = -1;
    let bestFullIdx = -1;

    for (const term of group.terms) {
      const tIdx = findWholeWordIndex(titleText, term);
      if (tIdx !== -1 && (bestTitleIdx === -1 || tIdx < bestTitleIdx)) bestTitleIdx = tIdx;

      const sIdx = findWholeWordIndex(shortDescText, term);
      if (sIdx !== -1 && (bestShortIdx === -1 || sIdx < bestShortIdx)) bestShortIdx = sIdx;

      const tgIdx = findWholeWordIndex(tagsText, term);
      if (tgIdx !== -1 && (bestTagsIdx === -1 || tgIdx < bestTagsIdx)) bestTagsIdx = tgIdx;

      const fIdx = findWholeWordIndex(fullDescText, term);
      if (fIdx !== -1 && (bestFullIdx === -1 || fIdx < bestFullIdx)) bestFullIdx = fIdx;
    }

    let score = 0;
    if (bestTitleIdx !== -1) score += 100 + 1 / (1 + bestTitleIdx);
    if (bestShortIdx !== -1) score += 40 + 1 / (1 + bestShortIdx);
    if (bestTagsIdx !== -1) score += 30 + 1 / (1 + bestTagsIdx);
    if (bestFullIdx !== -1) score += 10 + 1 / (1 + bestFullIdx);

    if (score > 0) {
      group.offers.sort(compareOffers);
      mentionedGroups.push({ score, offers: group.offers });
    }
  }

  mentionedGroups.sort((a, b) => b.score - a.score);

  const ranked: FeaturedCandidateOffer[] = [];
  const seen = new Set<number>();

  const pushUnique = (offer: FeaturedCandidateOffer) => {
    if (!seen.has(offer.id)) {
      seen.add(offer.id);
      ranked.push(offer);
    }
  };

  // Interleave Tier 1 mentioned brands round-robin so every mentioned brand is represented
  if (mentionedGroups.length > 0) {
    const maxLen = Math.max(...mentionedGroups.map((g) => g.offers.length));
    for (let i = 0; i < maxLen; i++) {
      for (const g of mentionedGroups) {
        if (i < g.offers.length) {
          pushUnique(g.offers[i]);
        }
      }
    }
  }

  // Tier 2: Other offers from the same brand as the current post
  sameBrandOffers.sort(compareOffers);
  for (const offer of sameBrandOffers) {
    pushUnique(offer);
  }

  // Tier 3: Same category fallback (boosting same specialCategory)
  const currentCat = (currentOffer.category || '').trim().toLowerCase();
  const currentSpecial = (currentOffer.specialCategory || '').trim().toLowerCase();
  const sameCategoryOffers = pool
    .filter(
      (c) => !seen.has(c.id) && (c.category || '').trim().toLowerCase() === currentCat
    )
    .sort((a, b) => {
      const aSpec = (a.specialCategory || '').trim().toLowerCase() === currentSpecial;
      const bSpec = (b.specialCategory || '').trim().toLowerCase() === currentSpecial;
      if (aSpec !== bSpec) return aSpec ? -1 : 1;
      return compareOffers(a, b);
    });

  for (const offer of sameCategoryOffers) {
    pushUnique(offer);
  }

  // Tier 4: Site-wide featured / newest fallback
  const fallbackOffers = pool.filter((c) => !seen.has(c.id)).sort(compareOffers);
  for (const offer of fallbackOffers) {
    pushUnique(offer);
  }

  return ranked.slice(0, maxReturn);
}
