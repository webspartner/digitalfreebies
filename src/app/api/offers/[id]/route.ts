import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAdminFromRequest } from '@/lib/auth';
import { logActivity } from '@/lib/audit';
import { normalizeRegionsForSave } from '@/lib/regions';
import { getPrimaryOfferUrl, sanitizeCountryUrlsForRegions } from '@/lib/countryUrls';
import { validateCountryUrlsMap, validateHttpUrl } from '@/lib/urlSafety';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// GET /api/offers/[id]
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const offer = await prisma.offer.findUnique({
      where: { id: parseInt(id) },
    });

    if (!offer) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    return NextResponse.json(offer);
  } catch (error) {
    console.error('Error fetching offer:', error);
    return NextResponse.json({ error: 'Failed to fetch offer' }, { status: 500 });
  }
}

// PUT /api/offers/[id]
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const admin = getAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const offerId = parseInt(id);
    const body = await request.json();

    let computedRegionsJson: string | undefined;
    let computedCountryUrlsJson: string | undefined;
    let computedOfferUrl: string | undefined =
      body.offerUrl !== undefined ? String(body.offerUrl).trim() : undefined;

    if (body.regions !== undefined || body.countryUrls !== undefined) {
      const existing = await prisma.offer.findUnique({
        where: { id: offerId },
        select: { regions: true, countryUrls: true, offerUrl: true },
      });

      const effectiveRegions = normalizeRegionsForSave(
        body.regions !== undefined ? body.regions : existing?.regions
      );
      const rawCountryUrls = sanitizeCountryUrlsForRegions(
        body.countryUrls !== undefined ? body.countryUrls : existing?.countryUrls,
        effectiveRegions
      );
      const countryValidation = validateCountryUrlsMap(rawCountryUrls);
      if (!countryValidation.valid) {
        return NextResponse.json({ error: countryValidation.error }, { status: 400 });
      }
      const effectiveCountryUrls = countryValidation.sanitized;

      if (body.regions !== undefined) {
        computedRegionsJson = JSON.stringify(effectiveRegions);
      }
      computedCountryUrlsJson = JSON.stringify(effectiveCountryUrls);

      const primaryUrl = getPrimaryOfferUrl(
        computedOfferUrl ?? existing?.offerUrl,
        effectiveCountryUrls,
        effectiveRegions
      );
      if (primaryUrl) {
        computedOfferUrl = primaryUrl;
      }
    }

    if (computedOfferUrl !== undefined) {
      const validOfferUrl = validateHttpUrl(computedOfferUrl);
      if (!validOfferUrl) {
        return NextResponse.json(
          { error: 'Offer URL must be a valid http:// or https:// address' },
          { status: 400 }
        );
      }
      computedOfferUrl = validOfferUrl;
    }

    let validTermsUrl: string | null | undefined = undefined;
    if (body.termsUrl !== undefined) {
      const rawTerms = typeof body.termsUrl === 'string' ? body.termsUrl.trim() : '';
      if (rawTerms) {
        const parsedTerms = validateHttpUrl(rawTerms);
        if (!parsedTerms) {
          return NextResponse.json(
            { error: 'Terms URL must be a valid http:// or https:// address' },
            { status: 400 }
          );
        }
        validTermsUrl = parsedTerms;
      } else {
        validTermsUrl = null;
      }
    }

    const offer = await prisma.offer.update({
      where: { id: offerId },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.slug !== undefined && { slug: body.slug }),
        ...(body.brand !== undefined && { brand: body.brand }),
        ...(body.shortDescription !== undefined && { shortDescription: body.shortDescription }),
        ...(body.fullDescription !== undefined && { fullDescription: body.fullDescription }),
        ...(body.metaTitle !== undefined && { metaTitle: body.metaTitle || null }),
        ...(body.metaDescription !== undefined && { metaDescription: body.metaDescription || null }),
        ...(body.imageUrl !== undefined && { imageUrl: body.imageUrl }),
        ...(body.logoUrl !== undefined && { logoUrl: body.logoUrl }),
        ...(computedOfferUrl !== undefined && { offerUrl: computedOfferUrl }),
        ...(computedCountryUrlsJson !== undefined && { countryUrls: computedCountryUrlsJson }),
        ...(validTermsUrl !== undefined && { termsUrl: validTermsUrl }),
        ...(body.category !== undefined && { category: body.category }),
        ...(body.specialCategory !== undefined && { specialCategory: body.specialCategory }),
        ...(computedRegionsJson !== undefined && { regions: computedRegionsJson }),
        ...(body.label !== undefined && { label: body.label || null }),
        ...(body.isFeatured !== undefined && { isFeatured: Boolean(body.isFeatured) }),
        ...(body.featuredOrder !== undefined && {
          featuredOrder: Math.max(1, Number(body.featuredOrder) || 1),
        }),
        ...(body.isTrending !== undefined && { isTrending: Boolean(body.isTrending) }),
        ...(body.trendingOrder !== undefined && {
          trendingOrder: Math.max(1, Number(body.trendingOrder) || 1),
        }),
        ...(body.isWeeklyBest !== undefined && { isWeeklyBest: Boolean(body.isWeeklyBest) }),
        ...(body.weeklyBestOrder !== undefined && {
          weeklyBestOrder: Math.max(1, Number(body.weeklyBestOrder) || 1),
        }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.isOnHomepage !== undefined && { isOnHomepage: body.isOnHomepage }),
        ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
        ...(body.expiresAt !== undefined && { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null }),
      },
    });

    const isToggleOnly = Object.keys(body).length === 1 && body.isActive !== undefined;
    await logActivity({
      actor: admin.username,
      actorRole: 'admin',
      action: isToggleOnly
        ? offer.isActive
          ? 'OFFER_ACTIVATED'
          : 'OFFER_DEACTIVATED'
        : 'OFFER_UPDATED',
      category: 'offers',
      summary: isToggleOnly
        ? `Admin "${admin.username}" ${offer.isActive ? 'activated' : 'deactivated'} offer "${offer.title}"`
        : `Admin "${admin.username}" edited offer "${offer.title}"`,
      request,
    });

    return NextResponse.json(offer);
  } catch (error) {
    console.error('Error updating offer:', error);
    return NextResponse.json({ error: 'Failed to update offer' }, { status: 500 });
  }
}

// DELETE /api/offers/[id]
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const admin = getAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const offerId = parseInt(id);
    const existing = await prisma.offer.findUnique({ where: { id: offerId } });

    await prisma.offer.delete({
      where: { id: offerId },
    });

    await logActivity({
      actor: admin.username,
      actorRole: 'admin',
      action: 'OFFER_DELETED',
      category: 'offers',
      summary: `Admin "${admin.username}" deleted offer "${existing?.title || `#${offerId}`}"`,
      request,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting offer:', error);
    return NextResponse.json({ error: 'Failed to delete offer' }, { status: 500 });
  }
}
