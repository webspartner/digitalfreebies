import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { consumeRateLimit, getClientIp, getUserFromRequest } from '@/lib/auth';

interface RouteContext {
  params: Promise<{ slug: string }>;
}

const UPVOTE_DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours per post per voter
const UPVOTE_GLOBAL_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const UPVOTE_GLOBAL_MAX = 20;

// POST /api/forum/[slug]/upvote - Rate-limited & deduplicated upvote on approved forum posts
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const ip = getClientIp(request);
    const authUser = getUserFromRequest(request);

    const globalLimit = consumeRateLimit(
      `forum_upvote_global:${ip}`,
      UPVOTE_GLOBAL_MAX,
      UPVOTE_GLOBAL_WINDOW_MS
    );
    if (!globalLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many upvote requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(globalLimit.retryAfterSeconds) } }
      );
    }

    const { slug } = await params;
    const post = await prisma.forumPost.findUnique({
      where: { slug },
      select: { id: true, status: true, upvotes: true },
    });

    if (!post || post.status !== 'approved') {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    // Enforce 1 upvote per post per IP (and per logged-in user) per 24h
    const voterIdentity = authUser?.id ? `user:${authUser.id}` : `ip:${ip}`;
    const postLimit = consumeRateLimit(
      `forum_upvote_post:${post.id}:${voterIdentity}`,
      1,
      UPVOTE_DEDUP_WINDOW_MS
    );
    if (!postLimit.allowed) {
      return NextResponse.json(
        { id: post.id, upvotes: post.upvotes, alreadyVoted: true },
        { status: 200 }
      );
    }

    const updated = await prisma.forumPost.update({
      where: { id: post.id },
      data: {
        upvotes: { increment: 1 },
      },
      select: {
        id: true,
        upvotes: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error upvoting forum post:', error);
    return NextResponse.json({ error: 'Failed to upvote' }, { status: 500 });
  }
}
