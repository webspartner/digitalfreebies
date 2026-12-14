'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AdminNav from '@/components/AdminNav/AdminNav';
import { useDialog } from '@/components/ConfirmDialog/ConfirmDialog';
import adminStyles from '../admin.module.css';
import styles from './featuredTrending.module.css';
import {
  ALL_REGIONS,
  REGION_LABELS,
  isOfferGlobal,
  offerMatchesRegion,
  parseOfferRegions,
} from '@/lib/regions';
import { isOfferExpired } from '@/lib/utils';

type PlacementSection = 'featured' | 'weeklyBest' | 'trending';

interface PlacementOffer {
  id: number;
  title: string;
  slug: string;
  brand: string;
  logoUrl: string | null;
  imageUrl: string | null;
  category: string;
  specialCategory: string | null;
  regions: string;
  isActive: boolean;
  expiresAt: string | null;
  isFeatured: boolean;
  featuredOrder: number;
  isTrending: boolean;
  trendingOrder: number;
  isWeeklyBest: boolean;
  weeklyBestOrder: number;
  sortOrder: number;
}

interface SectionDefinition {
  key: PlacementSection;
  title: string;
  description: string;
  maxRecommended?: number;
  flagField: 'isFeatured' | 'isWeeklyBest' | 'isTrending';
  orderField: 'featuredOrder' | 'weeklyBestOrder' | 'trendingOrder';
  emptyMessage: string;
}

const SECTIONS: SectionDefinition[] = [
  {
    key: 'featured',
    title: 'Featured Freebies (Top Slider)',
    description: 'Shown in the large hero banner slider at the top of the homepage.',
    flagField: 'isFeatured',
    orderField: 'featuredOrder',
    emptyMessage: 'No Featured offers selected for this region yet.',
  },
  {
    key: 'weeklyBest',
    title: '4 Best Weekly Freebies',
    description: 'Shown in the 2×2 Best Weekly Freebies banner right below Featured.',
    maxRecommended: 4,
    flagField: 'isWeeklyBest',
    orderField: 'weeklyBestOrder',
    emptyMessage:
      'No Weekly Best offers selected for this region yet — showing automatic fallback on the homepage until you pick offers here.',
  },
  {
    key: 'trending',
    title: 'Trending Freebies',
    description: 'Shown in the Trending Freebies grid (up to 12 on desktop, 9 on mobile).',
    maxRecommended: 12,
    flagField: 'isTrending',
    orderField: 'trendingOrder',
    emptyMessage: 'No Trending offers selected for this region yet.',
  },
];

function getRegionBadgeText(regionsJson: string): string {
  if (isOfferGlobal(regionsJson)) return 'Global';
  const list = parseOfferRegions(regionsJson);
  return list.map((r) => REGION_LABELS[r] || r).join(', ');
}

export default function FeaturedTrendingAdminPage() {
  const { alert } = useDialog();
  const router = useRouter();

  const [offers, setOffers] = useState<PlacementOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRegion, setSelectedRegion] = useState<string>('Global');
  const [searchBySection, setSearchBySection] = useState<Record<PlacementSection, string>>({
    featured: '',
    weeklyBest: '',
    trending: '',
  });
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState('');

  const loadOffers = useCallback(async () => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      router.push('/df-admin77/login');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/placements', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        router.push('/df-admin77/login');
        return;
      }
      if (!res.ok) {
        throw new Error('Failed to load freebies');
      }
      const data = await res.json();
      setOffers(Array.isArray(data.offers) ? data.offers : []);
    } catch (err) {
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to load freebies');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const regionOffers = useMemo(
    () => offers.filter((o) => offerMatchesRegion(o.regions, selectedRegion)),
    [offers, selectedRegion]
  );

  const persistSectionUpdate = async (
    sectionKey: PlacementSection,
    orderedIds: number[],
    removedIds: number[],
    previousOffers: PlacementOffer[]
  ) => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      router.push('/df-admin77/login');
      return;
    }

    setSaveState('saving');
    setSaveError('');

    try {
      const res = await fetch('/api/admin/placements', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          section: sectionKey,
          orderedIds,
          removedIds,
        }),
      });

      if (res.status === 401) {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        await alert('Your session has expired. Please log in again.');
        router.push('/df-admin77/login');
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to save changes');
      }

      setSaveState('saved');
    } catch (err) {
      setOffers(previousOffers);
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : 'Failed to save changes');
    }
  };

  const applyOrderedIds = (
    section: SectionDefinition,
    orderedIds: number[],
    removedIds: number[] = []
  ) => {
    const previousOffers = offers;
    const orderIndex = new Map<number, number>();
    orderedIds.forEach((id, idx) => orderIndex.set(id, idx + 1));
    const removedSet = new Set(removedIds);

    setOffers((prev) =>
      prev.map((o) => {
        if (orderIndex.has(o.id)) {
          return {
            ...o,
            [section.flagField]: true,
            [section.orderField]: orderIndex.get(o.id)!,
          };
        }
        if (removedSet.has(o.id)) {
          return {
            ...o,
            [section.flagField]: false,
          };
        }
        return o;
      })
    );

    void persistSectionUpdate(section.key, orderedIds, removedIds, previousOffers);
  };

  const getSectionSelected = (section: SectionDefinition) =>
    regionOffers
      .filter((o) => o[section.flagField])
      .sort((a, b) => a[section.orderField] - b[section.orderField] || a.id - b.id);

  const handleAdd = (section: SectionDefinition, offerId: number) => {
    const current = getSectionSelected(section).map((o) => o.id);
    if (current.includes(offerId)) return;
    applyOrderedIds(section, [...current, offerId]);
  };

  const handleRemove = (section: SectionDefinition, offerId: number) => {
    const current = getSectionSelected(section)
      .map((o) => o.id)
      .filter((id) => id !== offerId);
    applyOrderedIds(section, current, [offerId]);
  };

  const handleMove = (
    section: SectionDefinition,
    index: number,
    direction: 'up' | 'down'
  ) => {
    const ids = getSectionSelected(section).map((o) => o.id);
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= ids.length) return;
    const nextIds = [...ids];
    [nextIds[index], nextIds[targetIdx]] = [nextIds[targetIdx], nextIds[index]];
    applyOrderedIds(section, nextIds);
  };

  return (
    <div className={adminStyles.adminLayout}>
      <AdminNav />

      <main className={adminStyles.adminMain}>
        <div className={styles.headerBar}>
          <div>
            <h1 className={adminStyles.pageTitle}>Trending / Featured</h1>
            <p className={adminStyles.pageSubtitle} style={{ marginBottom: 0 }}>
              Manage Featured Freebies, 4 Best Weekly Freebies, and Trending Freebies by region. Changes sync automatically with each freebie&apos;s edit page.
            </p>
          </div>

          <div
            className={`${styles.saveStatus} ${
              saveState === 'saving'
                ? styles.saveStatusSaving
                : saveState === 'saved'
                ? styles.saveStatusSaved
                : saveState === 'error'
                ? styles.saveStatusError
                : ''
            }`}
          >
            {saveState === 'saving' && 'Saving changes...'}
            {saveState === 'saved' && '✓ Synced & saved'}
            {saveState === 'error' && `⚠ ${saveError || 'Error saving'}`}
            {saveState === 'idle' && 'All changes auto-save'}
          </div>
        </div>

        {/* Region Selector */}
        <section className={styles.regionCard} aria-label="Region filter">
          <div className={styles.regionCardTop}>
            <span className={styles.regionLabel}>Select Homepage Region</span>
            <span className={styles.regionHint}>
              {selectedRegion === 'Global'
                ? 'Showing strictly Global freebies (available in all regions).'
                : `Showing freebies available in ${REGION_LABELS[selectedRegion] || selectedRegion} (including Global freebies).`}
            </span>
          </div>

          <div className={styles.regionTabs}>
            {ALL_REGIONS.map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => setSelectedRegion(region)}
                className={`${styles.regionTab} ${
                  selectedRegion === region ? styles.regionTabActive : ''
                }`}
              >
                {REGION_LABELS[region] || region}
              </button>
            ))}
          </div>
        </section>

        {loading ? (
          <div className={styles.emptyNotice}>Loading freebies...</div>
        ) : (
          <div className={styles.sectionsStack}>
            {SECTIONS.map((section) => {
              const selectedOffers = getSectionSelected(section);
              const selectedIds = new Set(selectedOffers.map((o) => o.id));
              const searchQuery = searchBySection[section.key].trim().toLowerCase();

              const availableOffers = regionOffers.filter((o) => {
                if (selectedIds.has(o.id)) return false;
                if (!o.isActive || isOfferExpired(o.expiresAt)) return false;
                if (!searchQuery) return true;
                return (
                  o.title.toLowerCase().includes(searchQuery) ||
                  o.brand.toLowerCase().includes(searchQuery) ||
                  o.category.toLowerCase().includes(searchQuery)
                );
              });

              const countText = section.maxRecommended
                ? `${selectedOffers.length} / ${section.maxRecommended}`
                : `${selectedOffers.length}`;
              const isAtRecommended =
                section.maxRecommended !== undefined &&
                selectedOffers.length === section.maxRecommended;

              return (
                <section key={section.key} className={styles.sectionCard}>
                  <div className={styles.sectionHeader}>
                    <div className={styles.sectionTitleGroup}>
                      <div className={styles.sectionTitleRow}>
                        <h2 className={styles.sectionTitle}>{section.title}</h2>
                        <span
                          className={`${styles.countBadge} ${
                            isAtRecommended ? styles.countBadgeFull : ''
                          }`}
                        >
                          {countText}
                        </span>
                      </div>
                      <p className={styles.sectionDesc}>{section.description}</p>
                    </div>
                  </div>

                  <div className={styles.sectionBody}>
                    {/* Selected & Ordered Column */}
                    <div className={styles.selectedColumn}>
                      <div className={styles.columnHeading}>
                        Selected for {REGION_LABELS[selectedRegion] || selectedRegion}
                      </div>

                      {selectedOffers.length === 0 ? (
                        <div className={styles.emptyNotice}>{section.emptyMessage}</div>
                      ) : (
                        <div className={styles.offerList}>
                          {selectedOffers.map((offer, idx) => {
                            const expired = isOfferExpired(offer.expiresAt);
                            const inactiveOrExpired = !offer.isActive || expired;

                            return (
                              <div
                                key={offer.id}
                                className={`${styles.offerRow} ${
                                  inactiveOrExpired ? styles.offerRowWarn : ''
                                }`}
                              >
                                <span className={styles.orderNum}>#{idx + 1}</span>

                                {offer.logoUrl || offer.imageUrl ? (
                                  <img
                                    src={(offer.logoUrl || offer.imageUrl)!}
                                    alt={offer.brand}
                                    className={styles.thumb}
                                  />
                                ) : (
                                  <div className={styles.thumbFallback}>
                                    {offer.brand.charAt(0)}
                                  </div>
                                )}

                                <div className={styles.offerInfo}>
                                  <div className={styles.offerTitle} title={offer.title}>
                                    {offer.title}
                                  </div>
                                  <div className={styles.offerMeta}>
                                    <span>{offer.brand}</span>
                                    <span className={styles.tagBadge}>
                                      {getRegionBadgeText(offer.regions)}
                                    </span>
                                    {!offer.isActive && (
                                      <span className={`${styles.tagBadge} ${styles.tagWarn}`}>
                                        Inactive
                                      </span>
                                    )}
                                    {expired && (
                                      <span className={`${styles.tagBadge} ${styles.tagWarn}`}>
                                        Expired
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className={styles.rowActions}>
                                  <button
                                    type="button"
                                    className={styles.iconBtn}
                                    onClick={() => handleMove(section, idx, 'up')}
                                    disabled={idx === 0}
                                    title="Move up"
                                    aria-label={`Move ${offer.title} up`}
                                  >
                                    ▲
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.iconBtn}
                                    onClick={() => handleMove(section, idx, 'down')}
                                    disabled={idx === selectedOffers.length - 1}
                                    title="Move down"
                                    aria-label={`Move ${offer.title} down`}
                                  >
                                    ▼
                                  </button>
                                  <Link
                                    href={`/df-admin77/offers/${offer.id}/edit`}
                                    className={styles.editLink}
                                  >
                                    Edit
                                  </Link>
                                  <button
                                    type="button"
                                    className={styles.removeBtn}
                                    onClick={() => handleRemove(section, offer.id)}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Add Freebie Picker Column */}
                    <div className={styles.pickerColumn}>
                      <div className={styles.columnHeading}>
                        Add Freebie ({availableOffers.length} available)
                      </div>

                      <div className={styles.pickerBox}>
                        <input
                          type="text"
                          className={styles.searchInput}
                          placeholder="Search by title, brand, or category..."
                          value={searchBySection[section.key]}
                          onChange={(e) =>
                            setSearchBySection((prev) => ({
                              ...prev,
                              [section.key]: e.target.value,
                            }))
                          }
                        />

                        {availableOffers.length === 0 ? (
                          <div className={styles.emptyNotice}>
                            {searchQuery
                              ? 'No matching active freebies found.'
                              : 'All active freebies in this region are already selected.'}
                          </div>
                        ) : (
                          <div className={styles.pickerList}>
                            {availableOffers.map((offer) => (
                              <div key={offer.id} className={styles.pickerRow}>
                                {offer.logoUrl || offer.imageUrl ? (
                                  <img
                                    src={(offer.logoUrl || offer.imageUrl)!}
                                    alt={offer.brand}
                                    className={styles.thumb}
                                    style={{ width: 28, height: 28 }}
                                  />
                                ) : (
                                  <div
                                    className={styles.thumbFallback}
                                    style={{ width: 28, height: 28, fontSize: 12 }}
                                  >
                                    {offer.brand.charAt(0)}
                                  </div>
                                )}

                                <div className={styles.offerInfo}>
                                  <div
                                    className={styles.offerTitle}
                                    style={{ fontSize: '12.5px' }}
                                    title={offer.title}
                                  >
                                    {offer.title}
                                  </div>
                                  <div className={styles.offerMeta}>
                                    <span>{offer.brand}</span>
                                    <span className={styles.tagBadge}>
                                      {getRegionBadgeText(offer.regions)}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  className={styles.addItemBtn}
                                  onClick={() => handleAdd(section, offer.id)}
                                >
                                  + Add
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
