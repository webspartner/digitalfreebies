import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAdminFromRequest, isFullAdmin, verifyPassword } from '@/lib/auth';
import {
  getTechnicalSettings,
  saveTechnicalSettings,
  type CustomApiEntry,
  type TechnicalSettingsData,
} from '@/lib/technicalSettings';
import { logActivity } from '@/lib/audit';

function maskSecret(secret?: string): string {
  const s = (secret || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••••';
  return `••••••••${s.slice(-4)}`;
}

function isMaskedPlaceholder(val: unknown): boolean {
  return typeof val === 'string' && val.trim().startsWith('••••');
}

function redactSettingsForClient(settings: TechnicalSettingsData) {
  return {
    ...settings,
    cloudflare: {
      ...settings.cloudflare,
      tunnelToken: '',
      hasTunnelToken: Boolean(settings.cloudflare.tunnelToken?.trim()),
      maskedTunnelToken: maskSecret(settings.cloudflare.tunnelToken),
      turnstileSecretKey: '',
      hasTurnstileSecretKey: Boolean(settings.cloudflare.turnstileSecretKey?.trim()),
      maskedTurnstileSecretKey: maskSecret(settings.cloudflare.turnstileSecretKey),
    },
    google: {
      ...settings.google,
      geminiApiKey: '',
      hasGeminiApiKey: Boolean(settings.google.geminiApiKey?.trim()),
      maskedGeminiApiKey: maskSecret(settings.google.geminiApiKey),
    },
    customApis: (settings.customApis || []).map((entry) => ({
      ...entry,
      value: maskSecret(entry.value),
      hasValue: Boolean(entry.value?.trim()),
    })),
  };
}

export async function GET(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isFullAdmin(admin)) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const settings = await getTechnicalSettings();
    return NextResponse.json(redactSettingsForClient(settings), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Error loading technical settings:', error);
    return NextResponse.json({ error: 'Failed to load technical settings' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isFullAdmin(admin)) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const { adminPassword } = body;

    if (!adminPassword || typeof adminPassword !== 'string') {
      return NextResponse.json(
        { error: 'Your current admin password is required to confirm changes to settings' },
        { status: 400 }
      );
    }

    const actingAdmin = await prisma.admin.findUnique({ where: { id: admin.id } });
    if (!actingAdmin || !verifyPassword(adminPassword, actingAdmin.passwordHash)) {
      return NextResponse.json(
        { error: 'Incorrect admin password confirmation' },
        { status: 401 }
      );
    }

    const current = await getTechnicalSettings();

    // Preserve stored secrets unless the admin explicitly sends a new non-masked value or clear flag
    let nextCloudflare = body.cloudflare;
    if (nextCloudflare && typeof nextCloudflare === 'object') {
      const incomingTunnel = typeof nextCloudflare.tunnelToken === 'string' ? nextCloudflare.tunnelToken.trim() : '';
      const incomingTurnstile =
        typeof nextCloudflare.turnstileSecretKey === 'string'
          ? nextCloudflare.turnstileSecretKey.trim()
          : '';

      nextCloudflare = {
        ...nextCloudflare,
        tunnelToken: nextCloudflare.clearTunnelToken
          ? ''
          : incomingTunnel && !isMaskedPlaceholder(incomingTunnel)
          ? incomingTunnel
          : current.cloudflare.tunnelToken,
        turnstileSecretKey: nextCloudflare.clearTurnstileSecretKey
          ? ''
          : incomingTurnstile && !isMaskedPlaceholder(incomingTurnstile)
          ? incomingTurnstile
          : current.cloudflare.turnstileSecretKey || '',
      };
      delete nextCloudflare.clearTunnelToken;
      delete nextCloudflare.clearTurnstileSecretKey;
      delete nextCloudflare.hasTunnelToken;
      delete nextCloudflare.maskedTunnelToken;
      delete nextCloudflare.hasTurnstileSecretKey;
      delete nextCloudflare.maskedTurnstileSecretKey;
    }

    let nextGoogle = body.google;
    if (nextGoogle && typeof nextGoogle === 'object') {
      const incomingGemini = typeof nextGoogle.geminiApiKey === 'string' ? nextGoogle.geminiApiKey.trim() : '';
      nextGoogle = {
        ...nextGoogle,
        geminiApiKey: nextGoogle.clearGeminiApiKey
          ? ''
          : incomingGemini && !isMaskedPlaceholder(incomingGemini)
          ? incomingGemini
          : current.google.geminiApiKey || '',
      };
      delete nextGoogle.clearGeminiApiKey;
      delete nextGoogle.hasGeminiApiKey;
      delete nextGoogle.maskedGeminiApiKey;
    }

    let nextCustomApis: CustomApiEntry[] | undefined = undefined;
    if (Array.isArray(body.customApis)) {
      const existingById = new Map(current.customApis.map((e) => [e.id, e]));
      nextCustomApis = body.customApis.map((entry: CustomApiEntry) => {
        const existing = existingById.get(entry.id);
        const incomingVal = typeof entry.value === 'string' ? entry.value.trim() : '';
        return {
          id: String(entry.id || Date.now()),
          name: String(entry.name || '').trim(),
          envKey: String(entry.envKey || '').trim(),
          value:
            incomingVal && !isMaskedPlaceholder(incomingVal)
              ? incomingVal
              : existing?.value || '',
          description: String(entry.description || '').trim(),
          updatedAt: entry.updatedAt || new Date().toISOString(),
        };
      });
    }

    const updated = await saveTechnicalSettings({
      seo: body.seo,
      serverFiles: body.serverFiles,
      cloudflare: nextCloudflare,
      google: nextGoogle,
      customApis: nextCustomApis,
    });

    await logActivity({
      actor: admin.username,
      actorRole: 'admin',
      action: 'TECHNICAL_SETTINGS_UPDATED',
      category: 'security',
      summary: `Admin "${admin.username}" updated technical settings & API integrations`,
      request,
    });

    return NextResponse.json(
      {
        message: 'Technical settings saved successfully.',
        settings: redactSettingsForClient(updated),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Error saving technical settings:', error);
    return NextResponse.json({ error: 'Failed to save technical settings' }, { status: 500 });
  }
}
