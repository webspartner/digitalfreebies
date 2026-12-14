'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import styles from '../../admin.module.css';
import AdminNav from '@/components/AdminNav/AdminNav';
import AdminImageUpload from '@/components/AdminImageUpload/AdminImageUpload';
import AdminRegionUrls from '@/components/AdminRegionUrls/AdminRegionUrls';
import { useDialog } from '@/components/ConfirmDialog/ConfirmDialog';
import {
  getPrimaryOfferUrl,
  REGION_COUNTRY_FIELDS,
  sanitizeCountryUrlsForRegions,
} from '@/lib/countryUrls';
import { SpecificRegion } from '@/lib/regions';

const CATEGORIES = [
  { slug: 'ai-tools', name: 'AI Tools' },
  { slug: 'streaming', name: 'Streaming' },
  { slug: 'subscription', name: 'Subscription' },
  { slug: 'gaming', name: 'Gaming' },
  { slug: 'vpn-security', name: 'VPN & Security' },
  { slug: 'hosting-coding', name: 'Hosting & Coding' },
  { slug: 'learning', name: 'Learning' },
  { slug: 'cloud-storage', name: 'Cloud Storage' },
  { slug: 'events', name: 'Events' },
  { slug: 'software', name: 'Software' },
  { slug: 'hardware', name: 'Hardware' },
];
const SPECIAL_CATEGORIES = [
  'General Freebies',
  'Student Freebies',
  'Startup Freebies',
  'Purchase Freebies',
  'Signups Freebies',
  'Trials Freebies',
  'Referrals Freebies',
  'Giveaways',
];
const REGIONS = ['North America', 'Latin America', 'UK', 'Europe', 'Pacific Asia'];

export default function NewOfferPage() {
  const { alert } = useDialog();
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>(CATEGORIES);
  const [specialCategories, setSpecialCategories] = useState<string[]>(SPECIAL_CATEGORIES);
  const [form, setForm] = useState({
    title: '',
    brand: '',
    shortDescription: '',
    fullDescription: '',
    metaTitle: '',
    metaDescription: '',
    offerUrl: '',
    countryUrls: {} as Record<string, string>,
    termsUrl: '',
    category: 'streaming',
    specialCategory: 'General Freebies',
    regions: [...REGIONS],
    label: '',
    isFeatured: false,
    featuredOrder: 1,
    isTrending: false,
    trendingOrder: 1,
    isWeeklyBest: false,
    weeklyBestOrder: 1,
    isOnHomepage: true,
    sortOrder: 0,
    imageUrl: '',
    logoUrl: '',
    expiresAt: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Gemini AI Auto-Fill states
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiAutoFillEnabled] = useState(true);
  const [suggestedTitle, setSuggestedTitle] = useState('');
  const [aiStatusMessage, setAiStatusMessage] = useState('');

  const lastAutoFilledRef = useRef<string>('');
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) {
      router.push('/df-admin77/login');
      return;
    }

    fetch('/api/categories')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const std = data
            .filter((c: { type: string }) => c.type !== 'special')
            .map((c: { slug: string; name: string }) => ({ slug: c.slug, name: c.name }));
          const spc = data.filter((c: { type: string }) => c.type === 'special').map((c: { name: string }) => c.name);
          if (std.length > 0) setCategories(std);
          if (spc.length > 0) setSpecialCategories(spc);
        }
      })
      .catch(() => {});
  }, [router]);

  const runGeminiAutoFill = useCallback(
    async (titleVal: string, urlVal: string, manualTrigger = false) => {
      const cleanTitle = titleVal.trim();
      const cleanUrl = urlVal.trim();

      if (!cleanTitle && !cleanUrl) {
        if (manualTrigger) {
          setError('Please enter a Title or Freebie URL first to generate with Gemini AI.');
        }
        return;
      }

      // Require minimum length for automatic debounce trigger
      if (!manualTrigger && cleanTitle.length < 4 && cleanUrl.length < 8) {
        return;
      }

      const signature = `${cleanTitle.toLowerCase()}|||${cleanUrl.toLowerCase()}`;
      if (!manualTrigger && lastAutoFilledRef.current === signature) {
        return;
      }
      lastAutoFilledRef.current = signature;

      const token = localStorage.getItem('admin_token');
      if (!token) return;

      setAiGenerating(true);
      setAiStatusMessage('Generating Brand, Descriptions and SEO with Gemini AI...');
      try {
        const res = await fetch('/api/admin/gemini-freebie', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: cleanTitle,
            offerUrl: cleanUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (manualTrigger) {
            setError(data.error || 'Failed to generate with Gemini AI');
          }
          setAiStatusMessage('');
          return;
        }

        // Automatically populate Brand, Short Description, Full Description, Meta Title & Meta Description
        // Do NOT overwrite form.title or form.offerUrl!
        setForm((prev) => ({
          ...prev,
          brand: data.brand || prev.brand,
          shortDescription: data.shortDescription || prev.shortDescription,
          fullDescription: data.fullDescription || prev.fullDescription,
          metaTitle: data.metaTitle || prev.metaTitle,
          metaDescription: data.metaDescription || prev.metaDescription,
        }));

        if (
          data.suggestedTitle &&
          data.suggestedTitle.trim() &&
          data.suggestedTitle.trim().toLowerCase() !== cleanTitle.toLowerCase()
        ) {
          setSuggestedTitle(data.suggestedTitle.trim());
        }

        setAiStatusMessage(
          data.source === 'gemini'
            ? 'Auto-filled Brand, Short & Full Description, Meta Title, and Meta Description via Gemini AI.'
            : 'Auto-filled Brand, Descriptions and SEO Meta.'
        );
      } catch {
        setAiStatusMessage('');
      } finally {
        setAiGenerating(false);
      }
    },
    []
  );

  const isGlobal = REGIONS.every((r) => form.regions.includes(r));
  const primaryOfferUrl = getPrimaryOfferUrl(
    form.offerUrl,
    form.countryUrls,
    form.regions
  );

  // Automatic debounce trigger when Title or Freebie URL changes
  useEffect(() => {
    if (!aiAutoFillEnabled) return;
    const cleanTitle = form.title.trim();
    const cleanUrl = primaryOfferUrl.trim();
    if (cleanTitle.length < 4 && cleanUrl.length < 8) return;

    const timer = setTimeout(() => {
      runGeminiAutoFill(form.title, primaryOfferUrl, false);
    }, 1100);

    return () => clearTimeout(timer);
  }, [form.title, primaryOfferUrl, aiAutoFillEnabled, runGeminiAutoFill]);

  const handleAcceptSuggestedTitle = () => {
    if (!suggestedTitle) return;
    const newSignature = `${suggestedTitle.toLowerCase()}|||${primaryOfferUrl.trim().toLowerCase()}`;
    lastAutoFilledRef.current = newSignature;
    setForm((prev) => ({ ...prev, title: suggestedTitle }));
    setSuggestedTitle('');
  };

  const handleRejectSuggestedTitle = () => {
    setSuggestedTitle('');
  };

  const handleRegionToggle = (region: string) => {
    setForm((prev) => ({
      ...prev,
      regions: prev.regions.includes(region)
        ? prev.regions.filter((r) => r !== region)
        : [...prev.regions, region],
    }));
  };

  const handleGlobalToggle = () => {
    setForm((prev) => ({
      ...prev,
      regions: isGlobal ? [] : [...REGIONS],
    }));
  };

  const handleCountryUrlChange = (code: string, url: string) => {
    setForm((prev) => ({
      ...prev,
      countryUrls: {
        ...prev.countryUrls,
        [code]: url,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.regions.length === 0) {
      setError('Please select at least one region.');
      return;
    }

    const sanitizedCountryUrls = isGlobal
      ? {}
      : sanitizeCountryUrlsForRegions(form.countryUrls, form.regions);

    if (isGlobal) {
      if (!form.offerUrl.trim()) {
        setError('Please enter the Freebie URL.');
        return;
      }
    } else {
      for (const r of form.regions) {
        const fields = REGION_COUNTRY_FIELDS[r as SpecificRegion];
        const defaultField = fields?.find((f) => f.isDefault) || fields?.[0];
        if (defaultField && !sanitizedCountryUrls[defaultField.code]) {
          setError(`Please enter a valid ${defaultField.label} URL (Default).`);
          return;
        }
      }
    }

    const finalOfferUrl = getPrimaryOfferUrl(
      form.offerUrl,
      sanitizedCountryUrls,
      form.regions
    );

    if (!finalOfferUrl) {
      setError('Please enter a valid Freebie URL.');
      return;
    }

    setLoading(true);

    const token = localStorage.getItem('admin_token');
    try {
      const res = await fetch('/api/offers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          offerUrl: finalOfferUrl,
          countryUrls: sanitizedCountryUrls,
          label: form.label || null,
        }),
      });

      if (!res.ok) {
        if (res.status === 401) {
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_user');
          await alert('Your session has expired. Please log in again.');
          router.push('/df-admin77/login');
          return;
        }
        const data = await res.json();
        setError(data.error || 'Failed to create freebie');
        return;
      }

      router.push('/df-admin77/offers');
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.adminLayout}>
      <AdminNav />

      <main className={styles.adminMain}>
        <Link href="/df-admin77/offers" className={styles.backLink}>
          ← Back to Freebies
        </Link>

        <h1 className={styles.pageTitle}>Add New Freebie</h1>
        <p className={styles.pageSubtitle}>Create a new digital freebie to display on the platform.</p>

        <div className={styles.formCard}>
          {error && <div className={styles.errorMsg}>{error}</div>}

          {/* Gemini AI Auto-Fill Button */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '18px',
            }}
          >
            <button
              type="button"
              onClick={() => runGeminiAutoFill(form.title, primaryOfferUrl, true)}
              disabled={aiGenerating}
              className={styles.formSubmitBtn}
              style={{ padding: '9px 16px', fontSize: '13px' }}
            >
              {aiGenerating ? 'Generating...' : 'Generate with Gemini AI'}
            </button>

            {aiStatusMessage && (
              <div style={{ fontSize: '12.5px', color: 'var(--color-primary)', fontWeight: 600 }}>
                {aiStatusMessage}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit}>
            <div className={styles.formGrid}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Title *</label>
                <input
                  type="text"
                  className={styles.formInput}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  onBlur={() => {
                    if (aiAutoFillEnabled && form.title.trim()) {
                      runGeminiAutoFill(form.title, primaryOfferUrl, false);
                    }
                  }}
                  placeholder="e.g., YouTube Premium — 1 Month Free Trial"
                  required
                />

                {/* Suggested Better Title below Title input with Accept / Reject */}
                {suggestedTitle && (
                  <div
                    style={{
                      marginTop: '8px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(106, 11, 158, 0.06)',
                      border: '1px solid rgba(106, 11, 158, 0.25)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--color-primary)' }}>
                      Suggested Better Title:
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--color-gray-900)' }}>
                      {suggestedTitle}
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={handleAcceptSuggestedTitle}
                        className={`${styles.actionBtn} ${styles.editBtn}`}
                        style={{
                          padding: '5px 12px',
                          fontSize: '12px',
                          fontWeight: 700,
                          background: '#16a34a',
                          color: '#ffffff',
                          border: 'none',
                        }}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={handleRejectSuggestedTitle}
                        className={`${styles.actionBtn} ${styles.deleteBtn}`}
                        style={{ padding: '5px 12px', fontSize: '12px', fontWeight: 700 }}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Brand *</label>
                <input
                  type="text"
                  className={styles.formInput}
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="e.g., YouTube"
                  required
                />
              </div>

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <label className={styles.formLabel}>Short Description *</label>
                <input
                  type="text"
                  className={styles.formInput}
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  placeholder="Brief description shown on the card"
                  required
                />
              </div>

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <label className={styles.formLabel}>Full Description</label>
                <textarea
                  className={`${styles.formInput} ${styles.formTextarea}`}
                  value={form.fullDescription}
                  onChange={(e) => setForm({ ...form, fullDescription: e.target.value })}
                  placeholder="Detailed description shown on the freebie page. Use ** for bold headings and - for bullet points."
                />
              </div>

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className={styles.formLabel}>Meta Title (SEO)</label>
                  <span style={{ fontSize: '11px', color: 'var(--color-gray-500)' }}>
                    {form.metaTitle.length} / 60 chars
                  </span>
                </div>
                <input
                  type="text"
                  className={styles.formInput}
                  value={form.metaTitle}
                  onChange={(e) => setForm({ ...form, metaTitle: e.target.value })}
                  placeholder="Custom SEO meta title for search engines (defaults to Freebie Title if left blank)"
                />
              </div>

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className={styles.formLabel}>Meta Description (SEO)</label>
                  <span style={{ fontSize: '11px', color: 'var(--color-gray-500)' }}>
                    {form.metaDescription.length} / 160 chars
                  </span>
                </div>
                <textarea
                  className={styles.formInput}
                  rows={2}
                  value={form.metaDescription}
                  onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                  placeholder="Custom SEO meta description for search engines (defaults to Short Description if left blank)"
                />
              </div>

              <AdminRegionUrls
                regions={form.regions}
                offerUrl={form.offerUrl}
                countryUrls={form.countryUrls}
                onToggleGlobal={handleGlobalToggle}
                onToggleRegion={handleRegionToggle}
                onOfferUrlChange={(url) => setForm((prev) => ({ ...prev, offerUrl: url }))}
                onCountryUrlChange={handleCountryUrlChange}
                onPrimaryUrlBlur={(url) => {
                  if (aiAutoFillEnabled && url) {
                    runGeminiAutoFill(form.title, url, false);
                  }
                }}
              />

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <label className={styles.formLabel}>Terms for using with Freebie Link (Optional)</label>
                <input
                  type="url"
                  className={styles.formInput}
                  value={form.termsUrl}
                  onChange={(e) => setForm({ ...form, termsUrl: e.target.value })}
                  placeholder="https://... (Leave blank to hide terms link)"
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Category *</label>
                <select
                  className={styles.formSelect}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {categories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Special Category *</label>
                <select
                  className={styles.formSelect}
                  value={form.specialCategory}
                  onChange={(e) => setForm({ ...form, specialCategory: e.target.value })}
                >
                  {specialCategories.map((sc) => (
                    <option key={sc} value={sc}>{sc}</option>
                  ))}
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Expires At</label>
                <input
                  type="date"
                  className={styles.formInput}
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                />
              </div>

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <AdminImageUpload
                  label="Image URL"
                  value={form.imageUrl}
                  onChange={(url) => setForm({ ...form, imageUrl: url })}
                  folder="offers"
                  placeholder="/images/offers/..."
                />
              </div>

              <div className={`${styles.formGroup} ${styles.formGridFull}`}>
                <AdminImageUpload
                  label="Logo URL"
                  value={form.logoUrl}
                  onChange={(url) => setForm({ ...form, logoUrl: url })}
                  folder="brands"
                  placeholder="/images/brands/..."
                />
              </div>

              {/* Trending Offers Section Placement */}
              <div
                className={`${styles.formGroup} ${styles.formGridFull}`}
                style={{
                  background: 'rgba(106, 11, 158, 0.04)',
                  border: '1px solid rgba(106, 11, 158, 0.18)',
                  borderRadius: '10px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div className={styles.checkboxGroup}>
                  <input
                    type="checkbox"
                    id="isTrending"
                    checked={form.isTrending}
                    onChange={(e) => setForm({ ...form, isTrending: e.target.checked })}
                  />
                  <label htmlFor="isTrending" className={styles.checkboxLabel} style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    Show in Trending Freebies (Homepage section above Latest Freebies — up to 12 freebies)
                  </label>
                </div>

                {form.isTrending && (
                  <div style={{ maxWidth: '280px' }}>
                    <label className={styles.formLabel}>
                      Trending Order Number (1 = First, 2 = Second, up to 12)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.trendingOrder}
                      onChange={(e) =>
                        setForm({ ...form, trendingOrder: Math.max(1, parseInt(e.target.value) || 1) })
                      }
                      className={styles.formInput}
                    />
                  </div>
                )}
              </div>

              {/* 4 Best Weekly Freebies Placement */}
              <div
                className={`${styles.formGroup} ${styles.formGridFull}`}
                style={{
                  background: 'rgba(106, 11, 158, 0.04)',
                  border: '1px solid rgba(106, 11, 158, 0.18)',
                  borderRadius: '10px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div className={styles.checkboxGroup}>
                  <input
                    type="checkbox"
                    id="isWeeklyBest"
                    checked={form.isWeeklyBest}
                    onChange={(e) => setForm({ ...form, isWeeklyBest: e.target.checked })}
                  />
                  <label htmlFor="isWeeklyBest" className={styles.checkboxLabel} style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    Show in 4 Best Weekly Freebies (Homepage section below Featured — up to 4 per region)
                  </label>
                </div>

                {form.isWeeklyBest && (
                  <div style={{ maxWidth: '280px' }}>
                    <label className={styles.formLabel}>
                      Weekly Best Order Number (1 = First, up to 4)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.weeklyBestOrder}
                      onChange={(e) =>
                        setForm({ ...form, weeklyBestOrder: Math.max(1, parseInt(e.target.value) || 1) })
                      }
                      className={styles.formInput}
                    />
                  </div>
                )}
              </div>

              {/* Featured Top Slider Placement */}
              <div
                className={`${styles.formGroup} ${styles.formGridFull}`}
                style={{
                  background: 'rgba(106, 11, 158, 0.04)',
                  border: '1px solid rgba(106, 11, 158, 0.18)',
                  borderRadius: '10px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div className={styles.checkboxGroup}>
                  <input
                    type="checkbox"
                    id="isFeatured"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  />
                  <label htmlFor="isFeatured" className={styles.checkboxLabel} style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    Featured (show in top banner slider)
                  </label>
                </div>

                {form.isFeatured && (
                  <div style={{ maxWidth: '280px' }}>
                    <label className={styles.formLabel}>
                      Featured Slider Order Number (1 = First)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.featuredOrder}
                      onChange={(e) =>
                        setForm({ ...form, featuredOrder: Math.max(1, parseInt(e.target.value) || 1) })
                      }
                      className={styles.formInput}
                    />
                  </div>
                )}
              </div>

              <div className={styles.checkboxGroup}>
                <input
                  type="checkbox"
                  id="isOnHomepage"
                  checked={form.isOnHomepage}
                  onChange={(e) => setForm({ ...form, isOnHomepage: e.target.checked })}
                />
                <label htmlFor="isOnHomepage" className={styles.checkboxLabel}>
                  Show on Homepage (Latest Freebies)
                </label>
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>Sort Order (Latest Freebies)</label>
                <input
                  type="number"
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: parseInt(e.target.value) || 0 })}
                  className={styles.formInput}
                />
              </div>
            </div>

            <div className={styles.formActions}>
              <button type="submit" className={styles.formSubmitBtn} disabled={loading}>
                {loading ? 'Creating...' : 'Create Freebie'}
              </button>
              <Link href="/df-admin77/offers" className={styles.formCancelBtn}>Cancel</Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
