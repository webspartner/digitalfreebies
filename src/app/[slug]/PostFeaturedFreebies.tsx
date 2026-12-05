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

const BRAND_COLORS: Record<string, string> = {
  'YouTube': 'linear-gradient(135deg, #FF0000 0%, #cc0000 100%)',
  'NordVPN': 'linear-gradient(135deg, #4687FF 0%, #305cc5 100%)',
  'Spotify': 'linear-gradient(135deg, #1DB954 0%, #158f3f 100%)',
  'Coursera': 'linear-gradient(135deg, #0056D2 0%, #003d94 100%)',
  'Epic Games': 'linear-gradient(135deg, #2a2a2a 0%, #1a1a1a 100%)',
  'Xbox': 'linear-gradient(135deg, #107C10 0%, #0b5e0b 100%)',
  'Canva': 'linear-gradient(135deg, #00C4CC 0%, #7B2FF7 100%)',
  'Amazon': 'linear-gradient(135deg, #FF9900 0%, #cc7a00 100%)',
  'Duolingo': 'linear-gradient(135deg, #58CC02 0%, #46a302 100%)',
  'Disney+': 'linear-gradient(135deg, #113CCF 0%, #0c2b94 100%)',
  'GitHub': 'linear-gradient(135deg, #24292e 0%, #1a1e22 100%)',
  'Adobe': 'linear-gradient(135deg, #FF0000 0%, #cc0000 100%)',
  'Microsoft': 'linear-gradient(135deg, #0078D4 0%, #005a9e 100%)',
  'Notion': 'linear-gradient(135deg, #191919 0%, #2d2d2d 100%)',
  'Google': 'linear-gradient(135deg, #4285F4 0%, #34a853 50%, #fbbc05 75%, #ea4335 100%)',
  'CuriosityStream': 'linear-gradient(135deg, #1a3a5c 0%, #0e2236 100%)',
  'Twitch': 'linear-gradient(135deg, #9146FF 0%, #6441a5 100%)',
  'Apple TV+': 'linear-gradient(135deg, #1d1d1f 0%, #000000 100%)',
  'Audible': 'linear-gradient(135deg, #F8991D 0%, #d47a00 100%)',
  'ExpressVPN': 'linear-gradient(135deg, #DA3940 0%, #a81c22 100%)',
  'Grammarly': 'linear-gradient(135deg, #15C39A 0%, #0d9676 100%)',
  'Skillshare': 'linear-gradient(135deg, #002333 0%, #00FF84 100%)',
  'Paramount+': 'linear-gradient(135deg, #0064FF 0%, #003799 100%)',
  'LinkedIn Learning': 'linear-gradient(135deg, #0A66C2 0%, #004182 100%)',
  'Surfshark': 'linear-gradient(135deg, #178BF1 0%, #0b5fb0 100%)',
  'Dropbox': 'linear-gradient(135deg, #0061FF 0%, #0043b8 100%)',
  'Figma': 'linear-gradient(135deg, #F24E1E 0%, #A259FF 50%, #1ABCFE 100%)',
};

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
        .slice(0, 3),
    [offers, selectedRegion]
  );

  if (visibleOffers.length === 0) return null;

  return (
    <section
      className={styles.postFeaturedSection}
      aria-labelledby="post-featured-freebies-heading"
    >
      <div className={styles.postFeaturedHeader}>
        <h2
          id="post-featured-freebies-heading"
          className={styles.postFeaturedTitle}
        >
          Featured Freebies
        </h2>
      </div>

      <div className={styles.postFeaturedGrid}>
        {visibleOffers.map((offer) => {
          const bgGradient =
            BRAND_COLORS[offer.brand] ||
            'linear-gradient(135deg, #667eea, #764ba2)';

          return (
            <Link
              key={offer.id}
              href={`/${offer.slug}`}
              prefetch={false}
              className={styles.postFeaturedCard}
            >
              <div className={styles.postFeaturedImgWrap}>
                <div
                  className={styles.postFeaturedImgBg}
                  style={{ background: bgGradient }}
                >
                  {offer.imageUrl && (
                    <img
                      src={offer.imageUrl}
                      alt={offer.title}
                      className={styles.postFeaturedImg}
                    />
                  )}
                </div>

                {(offer.logoUrl || !offer.imageUrl) && (
                  <div className={styles.postFeaturedLogoCircle}>
                    {offer.logoUrl ? (
                      <img
                        src={offer.logoUrl}
                        alt={offer.brand}
                        className={styles.postFeaturedLogoImg}
                      />
                    ) : (
                      <span className={styles.postFeaturedLogoLetter}>
                        {offer.brand.charAt(0)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.postFeaturedContent}>
                <span className={styles.postFeaturedKicker}>
                  {offer.specialCategory || 'General Freebies'}
                </span>
                <h3 className={styles.postFeaturedCardTitle}>{offer.title}</h3>
                <p className={styles.postFeaturedCardDesc}>
                  {offer.shortDescription}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
