'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  ALL_REGIONS,
  REGION_COOKIE_NAME,
  REGION_LABELS,
  REGION_MANUAL_COOKIE_NAME,
  isValidRegion,
} from '@/lib/regions';

interface RegionContextValue {
  selectedRegion: string;
  setSelectedRegion: (region: string) => void;
  regionLabel: string;
  regions: readonly string[];
}

const RegionContext = createContext<RegionContextValue>({
  selectedRegion: 'Global',
  setSelectedRegion: () => {},
  regionLabel: 'Global',
  regions: ALL_REGIONS,
});

function readManualRegion(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const cookieMatch = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${REGION_MANUAL_COOKIE_NAME}=`));
    if (cookieMatch) {
      const val = decodeURIComponent(cookieMatch.split('=')[1] || '');
      if (isValidRegion(val)) return val;
    }
  } catch {
    // ignore cookie errors
  }
  return null;
}

function clearLegacyAutoRegionStorage() {
  if (typeof window === 'undefined') return;
  try {
    document.cookie = `${REGION_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
    localStorage.removeItem(REGION_COOKIE_NAME);
  } catch {
    // ignore storage/cookie errors
  }
}

function persistManualRegion(region: string) {
  if (typeof window === 'undefined') return;
  try {
    document.cookie = `${REGION_MANUAL_COOKIE_NAME}=${encodeURIComponent(
      region
    )}; path=/; max-age=2592000; SameSite=Lax`;
    clearLegacyAutoRegionStorage();
  } catch {
    // ignore cookie errors
  }
}

export function RegionProvider({
  children,
  initialRegion = 'Global',
}: {
  children: React.ReactNode;
  initialRegion?: string;
}) {
  const validInitial = isValidRegion(initialRegion) ? initialRegion : 'Global';
  const [selectedRegion, setSelectedRegionState] = useState<string>(validInitial);

  // Clean up legacy auto-persisted region and sync with manual override or current server GeoIP region
  useEffect(() => {
    clearLegacyAutoRegionStorage();
    const manual = readManualRegion();
    if (manual) {
      if (manual !== selectedRegion) {
        setSelectedRegionState(manual);
      }
    } else if (validInitial !== selectedRegion) {
      setSelectedRegionState(validInitial);
    }
  }, [validInitial]);

  const setSelectedRegion = useCallback((region: string) => {
    const nextRegion = isValidRegion(region) ? region : 'Global';
    setSelectedRegionState(nextRegion);
    persistManualRegion(nextRegion);
  }, []);

  const regionLabel = REGION_LABELS[selectedRegion] || selectedRegion;

  return (
    <RegionContext.Provider
      value={{
        selectedRegion,
        setSelectedRegion,
        regionLabel,
        regions: ALL_REGIONS,
      }}
    >
      {children}
    </RegionContext.Provider>
  );
}

export function useRegion() {
  return useContext(RegionContext);
}
