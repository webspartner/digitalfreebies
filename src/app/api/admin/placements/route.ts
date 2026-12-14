import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyToken } from '@/lib/auth';
import { logActivity } from '@/lib/audit';

type PlacementSection = 'featured' | 'trending' | 'weeklyBest';

const SECTION_CONFIG: Record<
  PlacementSection,
  { flagField: 'isFeatured' | 'isTrending' | 'isWeeklyBest'; orderField: 'featuredOrder' | 'trendingOrder' | 'weeklyBestOrder'; label: string }
> = {
  featured: {
    flagField: 'isFeatured',
    orderField: 'featuredOrder',
    label: 'Featured Freebies',
  },
  trending: {
    flagField: 'isTrending',
    orderField: 'trendingOrder',
    label: 'Trending Freebies',
  },
  weeklyBest: {
    flagField: 'isWeeklyBest',
    orderField: 'weeklyBestOrder',
    label: '4 Best Weekly Freebies',
  },
};

function authenticateAdmin(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  return token ? verifyToken(token) : null;
}

// GET /api/admin/placements — Fetch all offers with placement & region data
export async function GET(request: NextRequest) {
  const admin = authenticateAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const offers = await prisma.offer.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        slug: true,
        brand: true,
        logoUrl: true,
        imageUrl: true,
        category: true,
        specialCategory: true,
        regions: true,
        isActive: true,
        expiresAt: true,
        isFeatured: true,
        featuredOrder: true,
        isTrending: true,
        trendingOrder: true,
        isWeeklyBest: true,
        weeklyBestOrder: true,
        sortOrder: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ offers });
  } catch (error) {
    console.error('Error fetching placements:', error);
    return NextResponse.json({ error: 'Failed to load placements' }, { status: 500 });
  }
}

// PUT /api/admin/placements — Update ordered & removed placements for a section (region-safe)
export async function PUT(request: NextRequest) {
  const admin = authenticateAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const section = body?.section as PlacementSection;
    const rawOrderedIds = body?.orderedIds;
    const rawRemovedIds = body?.removedIds ?? [];

    if (!section || !(section in SECTION_CONFIG)) {
      return NextResponse.json({ error: 'Invalid placement section' }, { status: 400 });
    }

    if (!Array.isArray(rawOrderedIds) || !Array.isArray(rawRemovedIds)) {
      return NextResponse.json({ error: 'orderedIds and removedIds must be arrays' }, { status: 400 });
    }

    const orderedIds = rawOrderedIds
      .map((id) => Number(id))
      .filter((id, idx, arr) => Number.isInteger(id) && id > 0 && arr.indexOf(id) === idx);

    const orderedSet = new Set(orderedIds);
    const removedIds = rawRemovedIds
      .map((id) => Number(id))
      .filter((id, idx, arr) => Number.isInteger(id) && id > 0 && !orderedSet.has(id) && arr.indexOf(id) === idx);

    const { flagField, orderField, label } = SECTION_CONFIG[section];

    await prisma.$transaction(async (tx) => {
      for (const id of removedIds) {
        await tx.offer.updateMany({
          where: { id },
          data: { [flagField]: false },
        });
      }

      for (let idx = 0; idx < orderedIds.length; idx++) {
        await tx.offer.updateMany({
          where: { id: orderedIds[idx] },
          data: {
            [flagField]: true,
            [orderField]: idx + 1,
          },
        });
      }
    });

    await logActivity({
      actor: admin.username,
      actorRole: admin.role || 'admin',
      action: 'OFFER_PLACEMENTS_UPDATED',
      category: 'offers',
      summary: `Updated ${label} placements (${orderedIds.length} active, ${removedIds.length} removed)`,
      request,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating placements:', error);
    return NextResponse.json({ error: 'Failed to update placements' }, { status: 500 });
  }
}
