import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { consumeRateLimit, getClientIp } from '@/lib/auth';
import { recordPageView } from '@/lib/trafficStats';

const MAX_TRACK_PER_MINUTE = 60;
const TRACK_WINDOW_MS = 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rate = consumeRateLimit(`analytics_track:${ip}`, MAX_TRACK_PER_MINUTE, TRACK_WINDOW_MS);
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawPathname = typeof body?.pathname === 'string' ? body.pathname.trim() : '/';
    if (!rawPathname.startsWith('/') || rawPathname.length > 300) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    // Do not count admin portal views as public site traffic
    if (rawPathname.startsWith('/df-admin77')) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const ua = (request.headers.get('user-agent') || 'unknown').slice(0, 200);
    const visitorHash = crypto
      .createHash('sha256')
      .update(`${ip}|${ua}`)
      .digest('hex')
      .slice(0, 16);

    const isNewVisit = Boolean(body?.isNewSession);
    await recordPageView(visitorHash, isNewVisit);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error recording traffic:', error);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
