'use client';

import React from 'react';
import styles from '@/app/df-admin77/admin.module.css';
import { REGION_LABELS, SPECIFIC_REGIONS, SpecificRegion } from '@/lib/regions';
import { REGION_COUNTRY_FIELDS } from '@/lib/countryUrls';

interface AdminRegionUrlsProps {
  regions: string[];
  offerUrl: string;
  countryUrls: Record<string, string>;
  onToggleGlobal: () => void;
  onToggleRegion: (region: string) => void;
  onOfferUrlChange: (url: string) => void;
  onCountryUrlChange: (countryCode: string, url: string) => void;
  onPrimaryUrlBlur?: (url: string) => void;
  showViewLink?: boolean;
}

export default function AdminRegionUrls({
  regions,
  offerUrl,
  countryUrls,
  onToggleGlobal,
  onToggleRegion,
  onOfferUrlChange,
  onCountryUrlChange,
  onPrimaryUrlBlur,
  showViewLink = false,
}: AdminRegionUrlsProps) {
  const isGlobal = SPECIFIC_REGIONS.every((r) => regions.includes(r));
  const selectedSpecificRegions = SPECIFIC_REGIONS.filter((r) =>
    regions.includes(r)
  );

  return (
    <>
      {/* Region Selector */}
      <div className={`${styles.formGroup} ${styles.formGridFull}`}>
        <label className={styles.formLabel}>Regions *</label>
        <div className={styles.regionCheckboxes}>
          <label
            className={styles.regionCheckbox}
            style={{ fontWeight: 700, color: 'var(--color-primary)' }}
          >
            <input
              type="checkbox"
              checked={isGlobal}
              onChange={onToggleGlobal}
            />
            <span>Global (All)</span>
          </label>
          {SPECIFIC_REGIONS.map((region) => (
            <label key={region} className={styles.regionCheckbox}>
              <input
                type="checkbox"
                checked={regions.includes(region)}
                onChange={() => onToggleRegion(region)}
              />
              <span>{REGION_LABELS[region] || region}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Dynamic Freebie URL(s) based on selected Region */}
      {isGlobal ? (
        <div className={`${styles.formGroup} ${styles.formGridFull}`}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <label className={styles.formLabel}>Freebie URL (Global) *</label>
            {showViewLink && offerUrl && (
              <a
                href={offerUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#0066ff',
                  textDecoration: 'none',
                }}
              >
                View Link ↗
              </a>
            )}
          </div>
          <input
            type="url"
            className={styles.formInput}
            value={offerUrl}
            onChange={(e) => onOfferUrlChange(e.target.value)}
            onBlur={() => {
              if (onPrimaryUrlBlur && offerUrl.trim()) {
                onPrimaryUrlBlur(offerUrl.trim());
              }
            }}
            placeholder="https://..."
            required
          />
        </div>
      ) : selectedSpecificRegions.length === 0 ? (
        <div
          className={`${styles.formGroup} ${styles.formGridFull}`}
          style={{
            padding: '12px 14px',
            borderRadius: '8px',
            background: '#fef3c7',
            border: '1px solid #f59e0b',
            fontSize: '13px',
            color: '#92400e',
            fontWeight: 500,
          }}
        >
          Select <strong>Global (All)</strong> or at least one region above to enter Freebie URL(s).
        </div>
      ) : (
        <div
          className={`${styles.formGroup} ${styles.formGridFull}`}
          style={{
            background: 'rgba(106, 11, 158, 0.03)',
            border: '1px solid rgba(106, 11, 158, 0.16)',
            borderRadius: '10px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
            }}
          >
            <span
              style={{
                fontSize: '13.5px',
                fontWeight: 700,
                color: 'var(--color-primary)',
              }}
            >
              Regional Freebie URLs (Auto-routed by visitor IP)
            </span>
            <span style={{ fontSize: '12px', color: 'var(--color-gray-600)' }}>
              Visitors automatically open their country link based on IP. Any other IP opens the Default (first) link.
            </span>
          </div>

          {selectedSpecificRegions.map((region: SpecificRegion, regionIdx) => {
            const fields = REGION_COUNTRY_FIELDS[region];
            const defaultField = fields.find((f) => f.isDefault) || fields[0];
            const regionTitle = REGION_LABELS[region] || region;

            return (
              <div
                key={region}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  paddingTop: regionIdx > 0 ? '12px' : 0,
                  borderTop:
                    regionIdx > 0 ? '1px solid rgba(106, 11, 158, 0.12)' : 'none',
                }}
              >
                {selectedSpecificRegions.length > 1 && (
                  <div
                    style={{
                      fontSize: '12.5px',
                      fontWeight: 700,
                      color: 'var(--color-gray-800)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                    }}
                  >
                    {regionTitle}
                  </div>
                )}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      fields.length === 1
                        ? '1fr'
                        : 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {fields.map((field) => {
                    const value = countryUrls[field.code] || '';
                    const isSingleField = fields.length === 1;
                    const labelText = isSingleField
                      ? `${field.label} Freebie URL *`
                      : field.isDefault
                      ? `${field.label} URL (Default) *`
                      : `${field.label} URL`;

                    const placeholder = isSingleField
                      ? 'https://...'
                      : field.isDefault
                      ? `https://... (Default link for ${regionTitle})`
                      : `https://... (Optional — defaults to ${defaultField.label} if blank)`;

                    return (
                      <div key={field.code} className={styles.formGroup} style={{ margin: 0 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <label className={styles.formLabel}>
                            {labelText}
                          </label>
                          {showViewLink && value && (
                            <a
                              href={value}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                fontSize: '11.5px',
                                fontWeight: 600,
                                color: '#0066ff',
                                textDecoration: 'none',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              View ↗
                            </a>
                          )}
                        </div>
                        <input
                          type="url"
                          className={styles.formInput}
                          value={value}
                          onChange={(e) =>
                            onCountryUrlChange(field.code, e.target.value)
                          }
                          onBlur={() => {
                            if (
                              regionIdx === 0 &&
                              field.isDefault &&
                              onPrimaryUrlBlur &&
                              value.trim()
                            ) {
                              onPrimaryUrlBlur(value.trim());
                            }
                          }}
                          placeholder={placeholder}
                          required={field.isDefault}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
