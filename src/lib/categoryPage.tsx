import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Header from '@/components/Header/Header';
import OfferGrid from '@/components/OfferGrid/OfferGrid';
import Footer from '@/components/Footer/Footer';
import prisma from '@/lib/prisma';
import { sortExpiredLast } from '@/lib/utils';
import { getCategoryHref } from '@/lib/categoryUrls';

const getCategoryBySlug = cache(async (slug: string) => {
  return prisma.category.findUnique({ where: { slug } });
});

export const SPECIAL_CATEGORY_MAP: Record<string, string> = {
  'general-freebies': 'General Freebies',
  'student-freebies': 'Student Freebies',
  'startup-freebies': 'Startup Freebies',
  'purchase-freebies': 'Purchase Freebies',
  'signups-freebies': 'Signups Freebies',
  'trials-freebies': 'Trials Freebies',
  'referrals-freebies': 'Referrals Freebies',
  giveaways: 'Giveaways',
};

export const STANDARD_CATEGORY_MAP: Record<string, string> = {
  'ai-tools': 'AI Tools',
  streaming: 'Streaming',
  subscription: 'Subscription',
  'vpn-security': 'VPN & Security',
  vpns: 'VPN & Security',
  'hosting-coding': 'Hosting & Coding',
  'hosting-web': 'Hosting & Coding',
  gaming: 'Gaming',
  learning: 'Learning',
  education: 'Learning',
  'cloud-storage': 'Cloud Storage',
  software: 'Software',
  hardware: 'Hardware',
  events: 'Events',
};

export async function getCategoryMetadata(
  slug: string,
  canonicalOverride?: string
): Promise<Metadata> {
  const dbCat = await getCategoryBySlug(slug);
  const canonical = canonicalOverride || getCategoryHref(slug);

  if (dbCat) {
    const title = dbCat.metaTitle || `${dbCat.name} Offers & Deals — DigitalFreebies.io`;
    const description =
      dbCat.metaDescription ||
      `Discover the best ${dbCat.name.toLowerCase()} offers, trials, and promotions. All verified and updated daily.`;
    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title,
        description,
        url: canonical,
      },
    };
  }

  const name = SPECIAL_CATEGORY_MAP[slug] || STANDARD_CATEGORY_MAP[slug] || slug;
  const title = `${name} Offers & Deals — DigitalFreebies.io`;
  const description = `Discover the best ${name.toLowerCase()} offers, trials, and promotions. All verified and updated daily.`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
    },
  };
}

export async function renderCategoryPage(slug: string) {
  const dbCat = await getCategoryBySlug(slug);

  const categoryName =
    dbCat?.name || SPECIAL_CATEGORY_MAP[slug] || STANDARD_CATEGORY_MAP[slug];
  const isSpecial = dbCat
    ? dbCat.type === 'special'
    : Boolean(SPECIAL_CATEGORY_MAP[slug]);

  if (!categoryName) notFound();

  const [offers, allDbCategories] = await Promise.all([
    prisma.offer.findMany({
      where: isSpecial
        ? { specialCategory: categoryName, isActive: true }
        : { category: slug, isActive: true },
      select: {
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
        regions: true,
        expiresAt: true,
        createdAt: true,
        isTrending: true,
        isFeatured: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { slug: true, name: true, type: true },
    }),
  ]);

  const allStandardCategories = allDbCategories
    .filter((c) => c.type !== 'special')
    .map(({ slug: s, name }) => ({ slug: s, name }));
  const allSpecialCategories = allDbCategories
    .filter((c) => c.type === 'special')
    .map(({ slug: s, name }) => ({ slug: s, name }));

  const sortedOffers = sortExpiredLast(offers);

  return (
    <>
      <Header />
      <OfferGrid
        offers={sortedOffers}
        title={`${categoryName} Offers`}
        initialCount={12}
        showFilters
        filterContext={isSpecial ? 'special' : 'standard'}
        allStandardCategories={allStandardCategories}
        allSpecialCategories={allSpecialCategories}
      />
      <Footer />
    </>
  );
}
