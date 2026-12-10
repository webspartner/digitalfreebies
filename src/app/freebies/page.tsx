import type { Metadata } from 'next';
import Header from '@/components/Header/Header';
import OfferGrid from '@/components/OfferGrid/OfferGrid';
import Footer from '@/components/Footer/Footer';
import prisma from '@/lib/prisma';
import { sortExpiredLast } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'All Freebies, Free Trials & Digital Offers — DigitalFreebies.io',
  description:
    'Browse all verified free digital offers, trials, student deals, and promotions across streaming, VPNs, software, gaming, and education.',
  alternates: {
    canonical: '/freebies',
  },
  openGraph: {
    title: 'All Freebies, Free Trials & Digital Offers — DigitalFreebies.io',
    description:
      'Browse all verified free digital offers, trials, student deals, and promotions across streaming, VPNs, software, gaming, and education.',
    url: '/freebies',
  },
};

export default async function AllFreebiesPage() {
  const [offers, allDbCategories] = await Promise.all([
    prisma.offer.findMany({
      where: { isActive: true },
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
      orderBy: [
        { sortOrder: 'asc' },
        { createdAt: 'desc' },
      ],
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
        title="All Freebies"
        subtitle="Browse all our verified digital freebies, trials, and promotions."
        initialCount={16}
        showFilters
        filterContext="all"
        allStandardCategories={allStandardCategories}
        allSpecialCategories={allSpecialCategories}
      />
      <Footer />
    </>
  );
}
