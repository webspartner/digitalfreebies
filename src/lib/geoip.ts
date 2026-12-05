import geoip from 'geoip-country';

function normalizeIp(rawIp: string): string {
  let ip = rawIp.trim();
  // Strip IPv4-mapped IPv6 prefix (e.g. "::ffff:1.2.3.4")
  if (ip.toLowerCase().startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  // Strip brackets and port if present (e.g. "1.2.3.4:54321" or "[::1]:54321")
  if (ip.startsWith('[')) {
    const endBracket = ip.indexOf(']');
    if (endBracket !== -1) ip = ip.slice(1, endBracket);
  } else if (ip.includes('.') && ip.includes(':')) {
    ip = ip.split(':')[0];
  }
  return ip.trim();
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (/^(fc|fd|fe80)/i.test(ip)) return true;
  return false;
}

/**
 * Extracts the best client IP address from incoming HTTP headers (Nginx / Cloudflare / proxies).
 */
export function extractVisitorIpFromHeaders(headersList: Headers): string | null {
  const candidates: string[] = [];

  const cfConnectingIp = headersList.get('cf-connecting-ip');
  if (cfConnectingIp) candidates.push(cfConnectingIp);

  const forwardedFor = headersList.get('x-forwarded-for');
  if (forwardedFor) {
    for (const part of forwardedFor.split(',')) {
      candidates.push(part);
    }
  }

  const realIp = headersList.get('x-real-ip');
  if (realIp) candidates.push(realIp);

  for (const raw of candidates) {
    const ip = normalizeIp(raw);
    if (ip && !isPrivateOrLoopbackIp(ip)) {
      return ip;
    }
  }

  return null;
}

/**
 * Resolves the visitor's 2-letter ISO country code from CDN headers or local GeoIP database.
 * Never throws; returns null if country cannot be determined.
 */
export function getVisitorCountryCodeFromHeaders(headersList: Headers): string | null {
  try {
    // 1. Prefer trusted CDN country headers when present
    const headerCountry =
      headersList.get('cf-ipcountry') ||
      headersList.get('x-vercel-ip-country') ||
      headersList.get('x-country-code');

    if (headerCountry) {
      const clean = headerCountry.trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(clean) && clean !== 'XX' && clean !== 'T1') {
        return clean === 'UK' ? 'GB' : clean;
      }
    }

    // 2. Local GeoIP lookup from client IP
    const ip = extractVisitorIpFromHeaders(headersList);
    if (!ip) return null;

    const match = geoip.lookup(ip);
    if (match && typeof match.country === 'string' && /^[A-Z]{2}$/i.test(match.country)) {
      const code = match.country.toUpperCase();
      return code === 'UK' ? 'GB' : code;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Direct IP lookup helper (useful for testing/diagnostics).
 */
export function lookupCountryCodeByIp(ip: string): string | null {
  try {
    const clean = normalizeIp(ip);
    if (!clean || isPrivateOrLoopbackIp(clean)) return null;
    const match = geoip.lookup(clean);
    if (match && typeof match.country === 'string' && /^[A-Z]{2}$/i.test(match.country)) {
      const code = match.country.toUpperCase();
      return code === 'UK' ? 'GB' : code;
    }
    return null;
  } catch {
    return null;
  }
}
