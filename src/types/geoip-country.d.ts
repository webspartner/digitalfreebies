declare module 'geoip-country' {
  export interface Lookup {
    range: [number, number];
    country: string;
    name?: string;
    eu?: '0' | '1';
  }

  export function lookup(ip: string): Lookup | null;
  export function pretty(ip: string | number): string;
  export function startWatchingDataUpdate(cb?: (err?: Error) => void): void;
  export function stopWatchingDataUpdate(): void;
  export function reloadData(cb?: () => void): void;
  export function reloadDataSync(): void;

  const geoip: {
    lookup: typeof lookup;
    pretty: typeof pretty;
    startWatchingDataUpdate: typeof startWatchingDataUpdate;
    stopWatchingDataUpdate: typeof stopWatchingDataUpdate;
    reloadData: typeof reloadData;
    reloadDataSync: typeof reloadDataSync;
  };
  export default geoip;
}
