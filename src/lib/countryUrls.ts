import {
  RegionOption,
  SPECIFIC_REGIONS,
  SpecificRegion,
  isOfferGlobal,
  parseOfferRegions,
} from './regions';

export interface CountryUrlField {
  code: string;
  label: string;
  isDefault: boolean;
  matchCountries?: readonly string[];
}

export const REGION_COUNTRY_FIELDS: Record<SpecificRegion, readonly CountryUrlField[]> = {
  'North America': [
    { code: 'US', label: 'United States', isDefault: true },
    { code: 'CA', label: 'Canada', isDefault: false },
  ],
  Europe: [
    { code: 'DE', label: 'Germany', isDefault: true },
    { code: 'IT', label: 'Italy', isDefault: false },
    { code: 'FR', label: 'France', isDefault: false },
    { code: 'ES', label: 'Spain', isDefault: false },
  ],
  'Latin America': [
    { code: 'BR', label: 'Brazil', isDefault: true },
    { code: 'CO', label: 'Colombia', isDefault: false },
    { code: 'AR', label: 'Argentina', isDefault: false },
    { code: 'PE', label: 'Peru', isDefault: false },
    { code: 'MX', label: 'Mexico', isDefault: false },
  ],
  UK: [
    { code: 'GB', label: 'England', isDefault: true },
    { code: 'IE', label: 'Ireland', isDefault: false },
  ],
  'Pacific Asia': [
    { code: 'JP', label: 'Japan', isDefault: true },
    { code: 'IN', label: 'India', isDefault: false },
    { code: 'RU', label: 'Russia', isDefault: false },
    { code: 'KR', label: 'South Korea', isDefault: false },
    { code: 'AU', label: 'Australia', isDefault: false },
    { code: 'ID', label: 'Indonesia', isDefault: false },
    {
      code: 'IR_PK_AF',
      label: 'Iran / Pakistan / Afghanistan',
      isDefault: false,
      matchCountries: ['IR', 'PK', 'AF'],
    },
    { code: 'AE', label: 'UAE', isDefault: false },
    { code: 'SA', label: 'Saudi Arabia', isDefault: false },
    { code: 'TR', label: 'Turkey', isDefault: false },
  ],
};

export const VALID_COUNTRY_URL_CODES = new Set<string>(
  Object.values(REGION_COUNTRY_FIELDS).flatMap((fields) => fields.map((f) => f.code))
);

// Maps ISO 3166-1 alpha-2 country codes to their parent SpecificRegion
// (used when multiple regions are enabled on one offer and a visitor IP is from another country in one of those regions)
const COUNTRY_TO_REGION: Record<string, SpecificRegion> = {
  // North America
  US: 'North America',
  CA: 'North America',

  // UK (England / UK & Ireland)
  GB: 'UK',
  UK: 'UK',
  IE: 'UK',
  IM: 'UK',
  JE: 'UK',
  GG: 'UK',

  // Latin America (South America + Mexico + Central America/Caribbean)
  BR: 'Latin America',
  CO: 'Latin America',
  AR: 'Latin America',
  PE: 'Latin America',
  MX: 'Latin America',
  CL: 'Latin America',
  EC: 'Latin America',
  VE: 'Latin America',
  UY: 'Latin America',
  PY: 'Latin America',
  BO: 'Latin America',
  GY: 'Latin America',
  SR: 'Latin America',
  CR: 'Latin America',
  PA: 'Latin America',
  GT: 'Latin America',
  HN: 'Latin America',
  SV: 'Latin America',
  NI: 'Latin America',
  DO: 'Latin America',
  PR: 'Latin America',
  CU: 'Latin America',

  // Europe
  DE: 'Europe',
  IT: 'Europe',
  FR: 'Europe',
  ES: 'Europe',
  PT: 'Europe',
  NL: 'Europe',
  BE: 'Europe',
  LU: 'Europe',
  AT: 'Europe',
  CH: 'Europe',
  PL: 'Europe',
  CZ: 'Europe',
  SK: 'Europe',
  HU: 'Europe',
  RO: 'Europe',
  BG: 'Europe',
  GR: 'Europe',
  HR: 'Europe',
  SI: 'Europe',
  RS: 'Europe',
  BA: 'Europe',
  ME: 'Europe',
  MK: 'Europe',
  AL: 'Europe',
  XK: 'Europe',
  SE: 'Europe',
  NO: 'Europe',
  DK: 'Europe',
  FI: 'Europe',
  IS: 'Europe',
  EE: 'Europe',
  LV: 'Europe',
  LT: 'Europe',
  UA: 'Europe',
  MD: 'Europe',
  CY: 'Europe',
  MT: 'Europe',
  LI: 'Europe',
  MC: 'Europe',
  SM: 'Europe',
  AD: 'Europe',
  BY: 'Europe',

  // Pacific Asia & Middle East
  JP: 'Pacific Asia',
  IN: 'Pacific Asia',
  RU: 'Pacific Asia',
  KR: 'Pacific Asia',
  AU: 'Pacific Asia',
  ID: 'Pacific Asia',
  IR: 'Pacific Asia',
  PK: 'Pacific Asia',
  AF: 'Pacific Asia',
  AE: 'Pacific Asia',
  SA: 'Pacific Asia',
  TR: 'Pacific Asia',
  CN: 'Pacific Asia',
  TW: 'Pacific Asia',
  HK: 'Pacific Asia',
  MO: 'Pacific Asia',
  SG: 'Pacific Asia',
  MY: 'Pacific Asia',
  TH: 'Pacific Asia',
  VN: 'Pacific Asia',
  PH: 'Pacific Asia',
  BD: 'Pacific Asia',
  LK: 'Pacific Asia',
  NP: 'Pacific Asia',
  NZ: 'Pacific Asia',
  KH: 'Pacific Asia',
  LA: 'Pacific Asia',
  MM: 'Pacific Asia',
  BN: 'Pacific Asia',
  MN: 'Pacific Asia',
  KZ: 'Pacific Asia',
  UZ: 'Pacific Asia',
  QA: 'Pacific Asia',
  KW: 'Pacific Asia',
  BH: 'Pacific Asia',
  OM: 'Pacific Asia',
  JO: 'Pacific Asia',
  IQ: 'Pacific Asia',
  LB: 'Pacific Asia',
  IL: 'Pacific Asia',
  AM: 'Pacific Asia',
  AZ: 'Pacific Asia',
  GE: 'Pacific Asia',
};

// Within Europe, only these countries are auto-assigned to the 'Europe' region; all others default to 'Global'.
const AUTO_EUROPE_REGION_COUNTRIES = new Set(['DE', 'AT', 'FR', 'ES']);

/**
 * Maps a 2-letter ISO country code (from visitor IP GeoIP) to the matching site RegionOption.
 * Falls back to 'Global' if the country is unknown, outside the 5 defined regions,
 * or is a European country outside DE/AT/FR/ES.
 */
export function getRegionForCountryCode(countryCode?: string | null): RegionOption {
  if (!countryCode) return 'Global';
  const normalized = countryCode.trim().toUpperCase();
  const code = normalized === 'UK' ? 'GB' : normalized;
  const mappedRegion = COUNTRY_TO_REGION[code];
  if (!mappedRegion) return 'Global';
  if (mappedRegion === 'Europe' && !AUTO_EUROPE_REGION_COUNTRIES.has(code)) {
    return 'Global';
  }
  return mappedRegion;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Safely parses `countryUrls` (JSON string or plain object) into a sanitized { [code]: url } map.
 */
export function parseCountryUrls(
  raw?: string | Record<string, unknown> | null
): Record<string, string> {
  let obj: unknown = raw;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    const rawKey = key.trim().toUpperCase();
    let normalizedKey = rawKey;
    if (rawKey === 'UK') normalizedKey = 'GB';
    else if (rawKey === 'ASIA') normalizedKey = 'JP';
    else if (rawKey === 'UAE' || rawKey === 'UEA') normalizedKey = 'AE';
    else if (rawKey === 'IR' || rawKey === 'PK' || rawKey === 'AF') normalizedKey = 'IR_PK_AF';

    if (!VALID_COUNTRY_URL_CODES.has(normalizedKey)) continue;
    if (typeof val !== 'string') continue;
    const url = val.trim();
    if (url && isValidHttpUrl(url)) {
      // Do not overwrite explicit canonical keys with legacy/shorthand aliases
      if (rawKey === 'ASIA' && result.JP) continue;
      if ((rawKey === 'IR' || rawKey === 'PK' || rawKey === 'AF') && result.IR_PK_AF) continue;
      if ((rawKey === 'UAE' || rawKey === 'UEA') && result.AE) continue;
      result[normalizedKey] = url;
    }
  }
  return result;
}

/**
 * Returns the ordered country URL field definitions for the selected specific regions.
 * Returns [] if Global (all 5 regions) is selected.
 */
export function getCountryFieldsForRegions(
  regions: string[]
): { region: SpecificRegion; fields: readonly CountryUrlField[] }[] {
  const normalized = parseOfferRegions(regions);
  if (isOfferGlobal(normalized)) return [];

  return SPECIFIC_REGIONS.filter((r) => normalized.includes(r)).map((region) => ({
    region,
    fields: REGION_COUNTRY_FIELDS[region],
  }));
}

/**
 * Keeps only valid country URLs that belong to the offer's selected specific regions.
 * Returns {} when Global is selected (Global uses a single `offerUrl`).
 */
export function sanitizeCountryUrlsForRegions(
  rawCountryUrls: string | Record<string, unknown> | null | undefined,
  rawRegions: string | string[] | null | undefined
): Record<string, string> {
  const regions = parseOfferRegions(rawRegions);
  if (isOfferGlobal(regions)) return {};

  const parsed = parseCountryUrls(rawCountryUrls);
  const allowedCodes = new Set<string>();
  for (const r of regions) {
    const fields = REGION_COUNTRY_FIELDS[r as SpecificRegion];
    if (fields) {
      for (const f of fields) allowedCodes.add(f.code);
    }
  }

  const sanitized: Record<string, string> = {};
  for (const code of allowedCodes) {
    if (parsed[code]) {
      sanitized[code] = parsed[code];
    }
  }
  return sanitized;
}

/**
 * Computes the canonical primary `offerUrl` to store on `Offer.offerUrl`.
 * For Global offers, uses the single `offerUrl`.
 * For region-specific offers, prefers the default URL of the first enabled region.
 */
export function getPrimaryOfferUrl(
  offerUrl: string | null | undefined,
  countryUrls: Record<string, string>,
  rawRegions: string | string[] | null | undefined
): string {
  const regions = parseOfferRegions(rawRegions);
  const cleanFallback = (offerUrl || '').trim();

  if (isOfferGlobal(regions)) {
    return cleanFallback;
  }

  for (const r of regions) {
    const fields = REGION_COUNTRY_FIELDS[r as SpecificRegion];
    if (!fields) continue;
    const defaultField = fields.find((f) => f.isDefault) || fields[0];
    if (defaultField && countryUrls[defaultField.code]) {
      return countryUrls[defaultField.code];
    }
  }

  for (const r of regions) {
    const fields = REGION_COUNTRY_FIELDS[r as SpecificRegion];
    if (!fields) continue;
    for (const f of fields) {
      if (countryUrls[f.code]) return countryUrls[f.code];
    }
  }

  return cleanFallback;
}

/**
 * Resolves the exact destination URL for a visitor based on their IP's ISO country code.
 *
 * Rules:
 * - Global offer (or no countryUrls): returns `offer.offerUrl`.
 * - Specific region(s):
 *   1. Exact match for visitor's country (e.g. FR -> France, CA -> Canada, IE -> Ireland, MX -> Mexico).
 *   2. Default URL of the visitor's parent region if that region is enabled on the offer
 *      (e.g. NL visitor on Europe+US offer -> Europe's default Germany).
 *   3. Default URL of the first enabled region on the offer
 *      (e.g. US -> United States, Europe -> Germany, S. America -> Brazil, UK -> England, Asia -> Asia).
 *   4. Fallback to `offer.offerUrl`.
 */
export function resolveOfferUrlForCountry(
  offer: {
    offerUrl: string;
    countryUrls?: string | Record<string, unknown> | null;
    regions?: string | string[] | null;
  },
  visitorCountryCode?: string | null
): string {
  const regions = parseOfferRegions(offer.regions);
  if (isOfferGlobal(regions)) {
    return offer.offerUrl;
  }

  const urls = sanitizeCountryUrlsForRegions(offer.countryUrls, regions);
  if (Object.keys(urls).length === 0) {
    return offer.offerUrl;
  }

  const rawCode = (visitorCountryCode || '').trim().toUpperCase();
  const normalizedCode = rawCode === 'UK' ? 'GB' : rawCode;

  // 1. Exact country match (including grouped fields like IR_PK_AF matching IR, PK, or AF)
  if (normalizedCode) {
    for (const r of regions) {
      const fields = REGION_COUNTRY_FIELDS[r as SpecificRegion];
      if (!fields) continue;
      for (const field of fields) {
        const matches =
          field.code === normalizedCode ||
          (field.matchCountries ? field.matchCountries.includes(normalizedCode) : false);
        if (matches && urls[field.code]) {
          return urls[field.code];
        }
      }
    }
  }

  // 2. Visitor's parent region default match (if that region is enabled on the offer)
  if (normalizedCode) {
    const visitorRegion = COUNTRY_TO_REGION[normalizedCode];
    if (visitorRegion && regions.includes(visitorRegion)) {
      const fields = REGION_COUNTRY_FIELDS[visitorRegion];
      const defaultField = fields.find((f) => f.isDefault) || fields[0];
      if (defaultField && urls[defaultField.code]) {
        return urls[defaultField.code];
      }
      for (const f of fields) {
        if (urls[f.code]) return urls[f.code];
      }
    }
  }

  // 3. First enabled region's default URL (e.g. US -> United States, Europe -> Germany, UK -> England, S. America -> Brazil, Asia -> Asia)
  for (const r of regions) {
    const fields = REGION_COUNTRY_FIELDS[r as SpecificRegion];
    if (!fields) continue;
    const defaultField = fields.find((f) => f.isDefault) || fields[0];
    if (defaultField && urls[defaultField.code]) {
      return urls[defaultField.code];
    }
    for (const f of fields) {
      if (urls[f.code]) return urls[f.code];
    }
  }

  // 4. Final fallback
  return offer.offerUrl;
}
