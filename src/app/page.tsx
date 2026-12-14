import type { Metadata } from 'next';
import Header from '@/components/Header/Header';
import FeaturedFreebies from '@/components/FeaturedFreebies/FeaturedFreebies';
import WeeklyFreebies from '@/components/WeeklyFreebies/WeeklyFreebies';
import Newsletter from '@/components/Newsletter/Newsletter';
import TrendingOffers from '@/components/TrendingOffers/TrendingOffers';
import OfferGrid from '@/components/OfferGrid/OfferGrid';
import PopularBrands from '@/components/PopularBrands/PopularBrands';
import FAQ from '@/components/FAQ/FAQ';
import ForumCTA from '@/components/ForumCTA/ForumCTA';
import Footer from '@/components/Footer/Footer';
import prisma from '@/lib/prisma';
import { getPopularBrands } from '@/lib/brands';
import { getNotExpiredWhere } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
  openGraph: {
    url: '/',
  },
};

const CARD_OFFER_SELECT = {
  id: true,
  title: true,
  slug: true,
  brand: true,
  shortDescription: true,
  imageUrl: true,
  logoUrl: true,
  label: true,
  category: true,
  specialCategory: true,
  featuredOrder: true,
  trendingOrder: true,
  isWeeklyBest: true,
  weeklyBestOrder: true,
  regions: true,
} as const;

export default async function HomePage() {
  const notExpiredWhere = getNotExpiredWhere();

  const [featuredOffers, trendingOffers, weeklyBestOffers, allOffers, faqItems, popularBrands] = await Promise.all([
    // Fetch featured offers for the slider (never show expired on homepage)
    prisma.offer.findMany({
      where: { isActive: true, isFeatured: true, ...notExpiredWhere },
      select: CARD_OFFER_SELECT,
      orderBy: [
        { featuredOrder: 'asc' },
        { sortOrder: 'asc' },
        { createdAt: 'desc' },
      ],
    }),
    // Fetch trending offers (ordered by trendingOrder 1..12, never show expired on homepage)
    prisma.offer.findMany({
      where: { isActive: true, isTrending: true, ...notExpiredWhere },
      select: CARD_OFFER_SELECT,
      orderBy: [
        { trendingOrder: 'asc' },
        { updatedAt: 'desc' },
      ],
    }),
    // Fetch manually curated 4 Best Weekly Freebies (ordered by weeklyBestOrder 1..4)
    prisma.offer.findMany({
      where: { isActive: true, isWeeklyBest: true, ...notExpiredWhere },
      select: CARD_OFFER_SELECT,
      orderBy: [
        { weeklyBestOrder: 'asc' },
        { updatedAt: 'desc' },
      ],
    }),
    // Fetch all active offers for the grid (never show expired on homepage)
    prisma.offer.findMany({
      where: { isActive: true, isOnHomepage: true, ...notExpiredWhere },
      select: CARD_OFFER_SELECT,
      orderBy: [
        { sortOrder: 'asc' },
        { createdAt: 'desc' },
      ],
    }),
    // Fetch FAQ items
    prisma.faqItem.findMany({
      orderBy: { sortOrder: 'asc' },
    }),
    // Fetch top 30 brands ordered by most active offers first
    getPopularBrands(30),
  ]);

  const fallbackWeeklyOffers = [...trendingOffers, ...featuredOffers, ...allOffers].filter(
    (offer, idx, arr) => arr.findIndex((o) => o.id === offer.id) === idx
  );

  return (
    <>
      <Header />

      {/* Ad slot: below header */}
      <div className="ad-slot ad-slot--leaderboard" id="ad-below-header" />

      {/* Featured Freebies Slider */}
      {featuredOffers.length > 0 && (
        <FeaturedFreebies offers={featuredOffers} />
      )}

      {/* 4 Best Weekly Freebies (below Featured) */}
      {(weeklyBestOffers.length > 0 || fallbackWeeklyOffers.length > 0) && (
        <WeeklyFreebies offers={weeklyBestOffers} fallbackOffers={fallbackWeeklyOffers} />
      )}

      {/* Trending Offers Section */}
      {trendingOffers.length > 0 && (
        <TrendingOffers offers={trendingOffers} />
      )}

      {/* Community Forum Callout (above Newsletter) */}
      <ForumCTA />

      {/* Newsletter signup container */}
      <Newsletter />

      {/* Main offer grid (Latest Free Offers) */}
      <OfferGrid offers={allOffers} variant="compact" />

      {/* Ad slot: before FAQ */}
      <div className="ad-slot ad-slot--leaderboard" id="ad-before-faq" />

      {/* Popular Brands Tag Cloud (Top 30 by post count, above FAQ) */}
      <PopularBrands brands={popularBrands} />

      {/* FAQ Section */}
      <FAQ items={faqItems} />

      {/* Footer */}
      <Footer hideNewsletter />
    </>
  );
}
