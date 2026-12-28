import dns from 'dns/promises';
import net from 'net';

/**
 * Escapes HTML special characters to prevent HTML/XSS injection in email templates.
 */
export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates that a URL is a well-formed http:// or https:// URL.
 * Rejects javascript:, data:, vbscript:, file:, etc.
 */
export function validateHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates all non-empty URLs inside a countryUrls map.
 */
export function validateCountryUrlsMap(
  countryUrls: Record<string, string>
): { valid: boolean; error?: string; sanitized: Record<string, string> } {
  const sanitized: Record<string, string> = {};
  for (const [code, rawUrl] of Object.entries(countryUrls || {})) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) continue;
    const valid = validateHttpUrl(rawUrl);
    if (!valid) {
      return {
        valid: false,
        error: `Invalid URL for country "${code}": must start with http:// or https://`,
        sanitized: {},
      };
    }
    sanitized[code] = valid;
  }
  return { valid: true, sanitized };
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = ((num << 8) | n) >>> 0;
  }
  return num;
}

function isPrivateIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return true;
  const first = (n >>> 24) & 0xff;
  const second = (n >>> 16) & 0xff;
  const third = (n >>> 8) & 0xff;

  if (first === 0) return true; // 0.0.0.0/8 (this network)
  if (first === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (first === 127) return true; // 127.0.0.0/8 (loopback)
  if (first === 100 && second >= 64 && second <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (first === 169 && second === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (first === 172 && second >= 16 && second <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (first === 192 && second === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (first === 192 && second === 0 && (third === 0 || third === 2)) return true; // IETF / TEST-NET-1
  if (first === 198 && (second === 18 || second === 19)) return true; // Benchmark
  if (first === 198 && second === 51 && third === 100) return true; // TEST-NET-2
  if (first === 203 && second === 0 && third === 113) return true; // TEST-NET-3
  if (first >= 224) return true; // Multicast & Reserved / Broadcast
  return false;
}

function expandIpv6(ip: string): number[] | null {
  const withoutZone = ip.split('%')[0].toLowerCase();
  // Handle IPv4-embedded suffix like ::ffff:127.0.0.1
  const lastColon = withoutZone.lastIndexOf(':');
  let working = withoutZone;
  if (lastColon !== -1 && withoutZone.slice(lastColon + 1).includes('.')) {
    const v4 = ipv4ToInt(withoutZone.slice(lastColon + 1));
    if (v4 === null) return null;
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    working = `${withoutZone.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = working.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;

  const groups = [...left, ...Array(missing).fill('0'), ...right];
  if (groups.length !== 8) return null;
  const nums: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    nums.push(parseInt(g, 16));
  }
  return nums;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().replace(/^\[|\]$/g, '');
  const version = net.isIP(cleaned);
  if (version === 4) {
    return isPrivateIpv4(cleaned);
  }
  if (version === 6) {
    const groups = expandIpv6(cleaned);
    if (!groups) return true;
    // :: (unspecified) or ::1 (loopback)
    const isAllZeroPrefix = groups.slice(0, 7).every((g) => g === 0);
    if (isAllZeroPrefix && (groups[7] === 0 || groups[7] === 1)) return true;
    // IPv4-mapped ::ffff:a.b.c.d or IPv4-compatible ::a.b.c.d
    const isV4Mapped =
      groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
    if (isV4Mapped) {
      const a = (groups[6] >>> 8) & 0xff;
      const b = groups[6] & 0xff;
      const c = (groups[7] >>> 8) & 0xff;
      const d = groups[7] & 0xff;
      return isPrivateIpv4(`${a}.${b}.${c}.${d}`);
    }
    // 64:ff9b::/96 (NAT64)
    if (groups[0] === 0x0064 && groups[1] === 0xff9b) return true;
    // fc00::/7 (Unique Local Address)
    if ((groups[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (Link-local)
    if ((groups[0] & 0xffc0) === 0xfe80) return true;
    // fec0::/10 (Deprecated site-local)
    if ((groups[0] & 0xffc0) === 0xfec0) return true;
    // ff00::/8 (Multicast)
    if ((groups[0] & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

/**
 * Validates an external URL against SSRF attacks by blocking non-HTTP(S) schemes,
 * embedded credentials, localhost/internal hostnames, and resolving DNS to verify
 * every IP is publicly routable.
 */
export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const validStr = validateHttpUrl(rawUrl);
  if (!validStr) {
    throw new Error('URL must be a valid http:// or https:// address');
  }
  const parsed = new URL(validStr);
  if (parsed.username || parsed.password) {
    throw new Error('URL credentials are not allowed');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.arpa')
  ) {
    throw new Error('Blocked internal hostname');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Blocked private or loopback IP address');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Failed to resolve hostname');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Blocked external URL resolving to private/internal IP');
    }
  }
  return parsed;
}

/**
 * SSRF-safe server-side fetch that validates every URL and every redirect hop
 * against private/loopback/metadata IP ranges and enforces a timeout.
 */
export async function safeFetchExternal(
  rawUrl: string,
  options: {
    timeoutMs?: number;
    maxRedirects?: number;
    headers?: Record<string, string>;
  } = {}
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 10000;
  const maxRedirects = options.maxRedirects ?? 3;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: options.headers,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === maxRedirects) {
          throw new Error('Too many redirects or missing Location header');
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Too many redirects');
}

/**
 * Inspects binary magic bytes of an uploaded buffer and returns the verified
 * image format (extension & MIME) or null if the bytes do not match an allowed raster image.
 */
export function detectImageMagicBytes(
  buf: Buffer
): { ext: string; mime: string } | null {
  if (!buf || buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }

  // GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { ext: '.gif', mime: 'image/gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }

  // AVIF / HEIF ISO BMFF: ....ftyp(avif|avis|mif1)
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return { ext: '.avif', mime: 'image/avif' };
    }
  }

  // ICO: 00 00 01 00
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) {
    return { ext: '.ico', mime: 'image/x-icon' };
  }

  return null;
}
