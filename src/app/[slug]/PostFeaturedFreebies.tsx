'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useRegion } from '@/context/RegionContext';
import { offerMatchesRegion } from '@/lib/regions';
import styles from './offerDetail.module.css';

export interface PostFeaturedOfferItem {
  id: number;
  slug: string;
  title: string;
  brand: string;
  shortDescription: string;
  imageUrl: string | null;
  logoUrl: string | null;
  category: string;
  specialCategory?: string | null;
  regions?: string | null;
}

export default function PostFeaturedFreebies({
  offers,
}: {
  offers: PostFeaturedOfferItem[];
}) {
  const { selectedRegion } = useRegion();

  const visibleOffers = useMemo(
    () =>
      offers
        .filter((offer) => offerMatchesRegion(offer.regions, selectedRegion))
        .slice(0, 4),
    [offers, selectedRegion]
  );

  if (visibleOffers.length === 0) return null;

  return (
    <section
      className={`${styles.sidebarSection} ${styles.featuredFullWidth}`}
      aria-labelledby="post-featured-freebies-heading"
    >
      <div className={styles.sidebarHeader}>
        <h2
          id="post-featured-freebies-heading"
          className={styles.sidebarTitle}
        >
          Featured Freebies
        </h2>
      </div>
      <div className={styles.sidebarList}>
        {visibleOffers.map((offer) => (
          <Link
            key={offer.id}
            href={`/${offer.slug}`}
            prefetch={false}
            className={styles.sidebarItem}
          >
            <div className={styles.sidebarItemIcon} style={{ overflow: 'hidden' }}>
              {offer.logoUrl ? (
                <img
                  src={offer.logoUrl}
                  alt={offer.brand}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                offer.brand.charAt(0)
              )}
            </div>
            <div className={styles.sidebarItemContent}>
              <span className={styles.sidebarItemTitle}>{offer.title}</span>
              <span className={styles.sidebarItemBrand}>{offer.brand}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
