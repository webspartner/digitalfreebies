'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import OfferCard from '../OfferCard/OfferCard';
import { useRegion } from '@/context/RegionContext';
import { offerMatchesRegion, REGION_LABELS } from '@/lib/regions';
import { isOfferExpired } from '@/lib/utils';
import styles from './OfferGrid.module.css';

interface Offer {
  id: number;
  title: string;
  slug: string;
  brand: string;
  shortDescription: string;
  imageUrl: string | null;
  logoUrl: string | null;
  label: string | null;
  category: string;
  specialCategory?: string | null;
  regions?: string | null;
  expiresAt?: Date | string | null;
  createdAt?: Date | string | null;
  isTrending?: boolean;
  isFeatured?: boolean;
}

interface CategoryFacetItem {
  slug: string;
  name: string;
}

interface OfferGridProps {
  offers: Offer[];
  title?: string;
  subtitle?: string;
  initialCount?: number;
  variant?: 'default' | 'compact';
  showFilters?: boolean;
  filterContext?: 'standard' | 'special' | 'all';
  allStandardCategories?: CategoryFacetItem[];
  allSpecialCategories?: CategoryFacetItem[];
}

type SortByOption = 'newest' | 'popular' | 'ending_soon';

function formatCategoryLabel(slug: string): string {
  if (!slug) return 'Other';
  const lower = slug.toLowerCase();
  if (lower === 'vpns' || lower === 'vpn-security') return 'VPN & Security';
  if (lower === 'hosting-coding' || lower === 'hosting-web') return 'Hosting & Coding';
  if (lower === 'cloud-storage' || lower === 'storage') return 'Cloud Storage';
  if (lower === 'ai-tools') return 'AI Tools';
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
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

export default function OfferGrid({
  offers: rawOffers,
  title = 'Latest Freebies',
  subtitle,
  initialCount,
  variant = 'default',
  showFilters = false,
  filterContext = 'all',
  allStandardCategories = [],
  allSpecialCategories = [],
}: OfferGridProps) {
  const { selectedRegion, setSelectedRegion } = useRegion();
  const regionLabel = REGION_LABELS[selectedRegion] || selectedRegion;
  const isRegional = selectedRegion && selectedRegion !== 'Global';

  // Sidebar filter states (only active when showFilters is true)
  const [selectedStandardCats, setSelectedStandardCats] = useState<string[]>([]);
  const [selectedSpecialCats, setSelectedSpecialCats] = useState<string[]>([]);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortByOption>('newest');
  const [brandSearch, setBrandSearch] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [openSections, setOpenSections] = useState({
    special: true,
    standard: true,
    brands: true,
    sort: true,
  });

  const regionOffers = useMemo(
    () =>
      rawOffers.filter((offer) =>
        offerMatchesRegion(offer.regions, selectedRegion)
      ),
    [rawOffers, selectedRegion]
  );

  // Build dynamic filter facets with counts from region-matched offers,
  // always including all categories from the database for cross-filtering.
  const standardCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of regionOffers) {
      if (!o.category) continue;
      counts.set(o.category, (counts.get(o.category) || 0) + 1);
    }

    const seen = new Set<string>();
    const list: { slug: string; label: string; count: number }[] = [];

    for (const cat of allStandardCategories) {
      seen.add(cat.slug);
      list.push({
        slug: cat.slug,
        label: cat.name,
        count: counts.get(cat.slug) || 0,
      });
    }

    for (const [slug, count] of counts.entries()) {
      if (!seen.has(slug)) {
        list.push({ slug, label: formatCategoryLabel(slug), count });
      }
    }

    return list;
  }, [regionOffers, allStandardCategories]);

  const specialCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of regionOffers) {
      const sc = o.specialCategory || 'General Freebies';
      counts.set(sc, (counts.get(sc) || 0) + 1);
    }

    const seen = new Set<string>();
    const list: { name: string; count: number }[] = [];

    for (const cat of allSpecialCategories) {
      seen.add(cat.name);
      list.push({
        name: cat.name,
        count: counts.get(cat.name) || 0,
      });
    }

    for (const [name, count] of counts.entries()) {
      if (!seen.has(name)) {
        list.push({ name, count });
      }
    }

    return list;
  }, [regionOffers, allSpecialCategories]);

  const brandOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of regionOffers) {
      if (!o.brand) continue;
      const b = o.brand.trim();
      if (!b) continue;
      counts.set(b, (counts.get(b) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [regionOffers]);

  const filteredBrandsForSearch = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brandOptions;
    return brandOptions.filter((b) => b.name.toLowerCase().includes(q));
  }, [brandOptions, brandSearch]);

  const offers = useMemo(() => {
    if (!showFilters) return regionOffers;

    const filtered = regionOffers.filter((offer) => {
      if (
        selectedStandardCats.length > 0 &&
        !selectedStandardCats.includes(offer.category)
      ) {
        return false;
      }
      if (
        selectedSpecialCats.length > 0 &&
        !selectedSpecialCats.includes(offer.specialCategory || 'General Freebies')
      ) {
        return false;
      }
      if (
        selectedBrands.length > 0 &&
        !selectedBrands.includes(offer.brand.trim())
      ) {
        return false;
      }
      return true;
    });

    // Always keep active offers before expired offers
    const active: Offer[] = [];
    const expired: Offer[] = [];
    for (const o of filtered) {
      if (isOfferExpired(o.expiresAt)) expired.push(o);
      else active.push(o);
    }

    const sortGroup = (list: Offer[]) => {
      const copy = [...list];
      if (sortBy === 'popular') {
        copy.sort((a, b) => {
          const scoreA = (a.isTrending ? 2 : 0) + (a.isFeatured ? 1 : 0);
          const scoreB = (b.isTrending ? 2 : 0) + (b.isFeatured ? 1 : 0);
          if (scoreB !== scoreA) return scoreB - scoreA;
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : a.id;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : b.id;
          return timeB - timeA;
        });
      } else if (sortBy === 'ending_soon') {
        copy.sort((a, b) => {
          const expA = a.expiresAt ? new Date(a.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
          const expB = b.expiresAt ? new Date(b.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
          if (expA !== expB) return expA - expB;
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : a.id;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : b.id;
          return timeB - timeA;
        });
      } else {
        // 'newest'
        copy.sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : a.id;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : b.id;
          return timeB - timeA;
        });
      }
      return copy;
    };

    return [...sortGroup(active), ...sortGroup(expired)];
  }, [
    showFilters,
    regionOffers,
    selectedStandardCats,
    selectedSpecialCats,
    selectedBrands,
    sortBy,
  ]);

  const toggleItem = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  const hasActiveFilters =
    selectedStandardCats.length > 0 ||
    selectedSpecialCats.length > 0 ||
    selectedBrands.length > 0 ||
    sortBy !== 'newest';

  const clearAllFilters = () => {
    setSelectedStandardCats([]);
    setSelectedSpecialCats([]);
    setSelectedBrands([]);
    setSortBy('newest');
    setBrandSearch('');
  };

  const defaultCount = initialCount ?? (variant === 'compact' ? 12 : 12);
  const [visibleCount, setVisibleCount] = useState(defaultCount);

  useEffect(() => {
    setVisibleCount(defaultCount);
  }, [selectedRegion, defaultCount, selectedStandardCats, selectedSpecialCats, selectedBrands, sortBy]);

  const visibleOffers = offers.slice(0, visibleCount);
  const hasMore = visibleCount < offers.length;

  const loadMore = () => {
    setVisibleCount((prev) => Math.min(prev + 12, offers.length));
  };

  if (!regionOffers.length) {
    return (
      <section className={styles.gridSection}>
        <div className="container">
          <div className={styles.emptyCard}>
            <h2 className={styles.emptyTitle}>
              {title && title !== 'Latest Freebies'
                ? `No Active Freebies in ${title.replace(/\s+(Offers|Freebies)$/i, '')}${
                    isRegional ? ` (${regionLabel})` : ''
                  }`
                : isRegional
                ? `No Freebies Found in ${regionLabel}`
                : 'No Freebies Found'}
            </h2>
            <p className={styles.emptyDesc}>
              {isRegional
                ? `There are currently no active freebies available in ${regionLabel} for this section. Switch to Global to view all available freebies.`
                : 'There are currently no active freebies in this section. Check back soon or browse all available freebies.'}
            </p>
            <div className={styles.emptyActions} style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
              {isRegional && (
                <button
                  type="button"
                  onClick={() => setSelectedRegion('Global')}
                  className={styles.primaryActionBtn}
                  style={{ cursor: 'pointer', border: 'none' }}
                >
                  Show Global Freebies
                </button>
              )}
              <Link href="/freebies" className={styles.primaryActionBtn}>
                Browse All Freebies <span>→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (variant === 'compact') {
    return (
      <section className={styles.gridSection} id="latest-freebies">
        <div className="container">
          <div className={styles.gridHeader}>
            <h2 className={styles.gridTitle}>{title}</h2>
            <p className={styles.gridSubtext}>
              {subtitle ||
                (isRegional
                  ? `Newly added freebies available in ${regionLabel}, updated daily.`
                  : 'Newly added freebies, updated daily.')}
            </p>
          </div>

          <div className={styles.horizontalGrid}>
            {visibleOffers.map((offer) => {
              const bgGradient =
                BRAND_COLORS[offer.brand] || 'linear-gradient(135deg, #667eea, #764ba2)';

              return (
                <Link
                  key={offer.id}
                  href={`/${offer.slug}`}
                  prefetch={false}
                  className={styles.horizontalCard}
                >
                  {/* Image area with uploaded image or brand gradient + logo circle (Featured desktop style) */}
                  <div className={styles.horizontalImageWrapper}>
                    <div
                      className={styles.horizontalImageBg}
                      style={{ background: bgGradient }}
                    >
                      {offer.imageUrl && (
                        <img
                          src={offer.imageUrl}
                          alt={offer.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      )}
                    </div>
                    {(offer.logoUrl || !offer.imageUrl) && (
                      <div className={styles.horizontalLogoCircle}>
                        {offer.logoUrl ? (
                          <img
                            src={offer.logoUrl}
                            alt={offer.brand}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
                          />
                        ) : (
                          <span className={styles.horizontalLogoLetter}>
                            {offer.brand.charAt(0)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Content area matching Featured desktop style */}
                  <div className={styles.horizontalContent}>
                    <span className={styles.horizontalBrand}>
                      {offer.specialCategory || 'General Freebies'}
                    </span>
                    <h3 className={styles.horizontalTitle}>{offer.title}</h3>
                    <p className={styles.horizontalDescription}>
                      {offer.shortDescription}
                    </p>
                    <span className={styles.horizontalButton} aria-hidden="true">&nbsp;</span>
                  </div>
                </Link>
              );
            })}
          </div>

          {hasMore && (
            <div className={styles.discoverMore}>
              <button
                className={styles.discoverBtn}
                onClick={loadMore}
                id="discover-more-btn"
              >
                Discover More <span className={styles.discoverArrow}>→</span>
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  const showSpecialFilter =
    (filterContext === 'standard' || filterContext === 'all') &&
    specialCategoryOptions.length > 0;
  const showStandardFilter =
    (filterContext === 'special' || filterContext === 'all') &&
    standardCategoryOptions.length > 0;
  const showBrandFilter = brandOptions.length > 0;

  const activeFilterCount =
    selectedStandardCats.length +
    selectedSpecialCats.length +
    selectedBrands.length +
    (sortBy !== 'newest' ? 1 : 0);

  if (showFilters) {
    return (
      <section className={styles.gridSection}>
        <div className="container">
          <div className={styles.filterHeaderRow}>
            <div className={styles.filterHeaderTitleWrap}>
              <h2 className={styles.gridTitle}>{title}</h2>
              {subtitle && <p className={styles.gridSubtitle}>{subtitle}</p>}
            </div>
            <button
              type="button"
              className={styles.mobileFilterToggle}
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
            >
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`${styles.mobileFilterArrow} ${
                  mobileFiltersOpen ? styles.mobileFilterArrowOpen : ''
                }`}
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>

          <div className={styles.filterLayout}>
            {/* Left Filter Sidebar */}
            <aside
              className={`${styles.filterSidebar} ${
                mobileFiltersOpen ? styles.filterSidebarOpen : ''
              }`}
              aria-label="Filter freebies"
            >
              {/* Offer Type (Special Categories — shown on Standard Category & All pages) */}
              {showSpecialFilter && (
                <div className={styles.filterGroup}>
                  <button
                    type="button"
                    className={styles.filterGroupHeader}
                    onClick={() =>
                      setOpenSections((prev) => ({ ...prev, special: !prev.special }))
                    }
                  >
                    <span>Offer type</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`${styles.filterChevron} ${
                        !openSections.special ? styles.filterChevronClosed : ''
                      }`}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  {openSections.special && (
                    <div className={styles.filterCheckboxList}>
                      {specialCategoryOptions.map((opt) => (
                        <label key={opt.name} className={styles.filterCheckboxLabel}>
                          <input
                            type="checkbox"
                            className={styles.filterCheckbox}
                            checked={selectedSpecialCats.includes(opt.name)}
                            onChange={() =>
                              toggleItem(opt.name, setSelectedSpecialCats)
                            }
                          />
                          <span>
                            {opt.name}
                            <span className={styles.filterCount}> ({opt.count})</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Category (Standard Categories — shown on Special Category & All pages) */}
              {showStandardFilter && (
                <div className={styles.filterGroup}>
                  <button
                    type="button"
                    className={styles.filterGroupHeader}
                    onClick={() =>
                      setOpenSections((prev) => ({ ...prev, standard: !prev.standard }))
                    }
                  >
                    <span>Category</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`${styles.filterChevron} ${
                        !openSections.standard ? styles.filterChevronClosed : ''
                      }`}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  {openSections.standard && (
                    <div className={styles.filterCheckboxList}>
                      {standardCategoryOptions.map((opt) => (
                        <label key={opt.slug} className={styles.filterCheckboxLabel}>
                          <input
                            type="checkbox"
                            className={styles.filterCheckbox}
                            checked={selectedStandardCats.includes(opt.slug)}
                            onChange={() =>
                              toggleItem(opt.slug, setSelectedStandardCats)
                            }
                          />
                          <span>
                            {opt.label}
                            <span className={styles.filterCount}> ({opt.count})</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Brands */}
              {showBrandFilter && (
                <div className={styles.filterGroup}>
                  <button
                    type="button"
                    className={styles.filterGroupHeader}
                    onClick={() =>
                      setOpenSections((prev) => ({ ...prev, brands: !prev.brands }))
                    }
                  >
                    <span>Brands</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`${styles.filterChevron} ${
                        !openSections.brands ? styles.filterChevronClosed : ''
                      }`}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  {openSections.brands && (
                    <>
                      {brandOptions.length > 8 && (
                        <input
                          type="text"
                          value={brandSearch}
                          onChange={(e) => setBrandSearch(e.target.value)}
                          placeholder="Search brands..."
                          className={styles.filterBrandSearch}
                        />
                      )}
                      <div
                        className={`${styles.filterCheckboxList} ${styles.filterCheckboxScroll}`}
                      >
                        {filteredBrandsForSearch.map((b) => (
                          <label key={b.name} className={styles.filterCheckboxLabel}>
                            <input
                              type="checkbox"
                              className={styles.filterCheckbox}
                              checked={selectedBrands.includes(b.name)}
                              onChange={() => toggleItem(b.name, setSelectedBrands)}
                            />
                            <span>
                              {b.name}
                              <span className={styles.filterCount}> ({b.count})</span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Sort by */}
              <div className={styles.filterGroup}>
                <button
                  type="button"
                  className={styles.filterGroupHeader}
                  onClick={() =>
                    setOpenSections((prev) => ({ ...prev, sort: !prev.sort }))
                  }
                >
                  <span>Sort by</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`${styles.filterChevron} ${
                      !openSections.sort ? styles.filterChevronClosed : ''
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                {openSections.sort && (
                  <div className={styles.filterCheckboxList}>
                    {(
                      [
                        { id: 'newest', label: 'Newest' },
                        { id: 'popular', label: 'Most popular' },
                        { id: 'ending_soon', label: 'Ending Soon' },
                      ] as const
                    ).map((opt) => (
                      <label key={opt.id} className={styles.filterCheckboxLabel}>
                        <input
                          type="checkbox"
                          className={styles.filterCheckbox}
                          checked={sortBy === opt.id}
                          onChange={() => setSortBy(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className={styles.clearFiltersBtn}
                >
                  Clear all filters
                </button>
              )}
            </aside>

            {/* Right Freebies Grid */}
            <div>
              {visibleOffers.length === 0 ? (
                <div className={styles.filterEmptyState}>
                  <p style={{ marginBottom: '12px', fontWeight: 600 }}>
                    No freebies match your selected filters.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className={styles.clearFiltersBtn}
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <>
                  <div className={styles.gridWithSidebar}>
                    {visibleOffers.map((offer) => (
                      <OfferCard key={offer.id} {...offer} />
                    ))}
                  </div>

                  {hasMore && (
                    <div className={styles.discoverMore}>
                      <button
                        className={styles.discoverBtn}
                        onClick={loadMore}
                        id="discover-more-btn"
                      >
                        Discover More <span className={styles.discoverArrow}>→</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.gridSection}>
      <div className="container">
        <div className={styles.gridHeader}>
          <h2 className={styles.gridTitle}>{title}</h2>
          {subtitle && <p className={styles.gridSubtitle}>{subtitle}</p>}
        </div>

        <div className={styles.grid}>
          {visibleOffers.map((offer) => (
            <OfferCard key={offer.id} {...offer} />
          ))}
        </div>

        {hasMore && (
          <div className={styles.discoverMore}>
            <button
              className={styles.discoverBtn}
              onClick={loadMore}
              id="discover-more-btn"
            >
              Discover More <span className={styles.discoverArrow}>→</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
