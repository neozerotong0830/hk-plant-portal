import type {
  CompanyFilter,
  CustomSiteMarker,
  Eg01gConfig,
  GeofenceEventLog,
  SiteLocation,
  TrackerTelemetry,
} from '../types/domain';

const DB_NAME = 'hk-plant-portal-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export const LS_PREFS_KEY = 'hk_plant_portal_prefs_v1';
export const LS_EG01G_KEY = 'hk_plant_portal_eg01g_v1';
export const LS_MAP_META_KEY = 'hk_plant_portal_map_v1';

export type PersistedSliceKey =
  | 'sites'
  | 'machineTypes'
  | 'machines'
  | 'engines'
  | 'auxiliaryAssets'
  | 'certificates'
  | 'drawings'
  | 'maintenanceRecords'
  | 'meterLogs'
  | 'staff'
  | 'bulletins'
  | 'trackers'
  | 'geofenceLogs'
  | 'customPins';

export interface StoredPreferences {
  theme: 'light' | 'dark';
  gridOn: boolean;
  railPinned: boolean;
  companyFilter: CompanyFilter;
  currentOperatorId: string;
}

export const DEFAULT_EG01G_CONFIG: Eg01gConfig = {
  mode: 'simulation',
  flespiToken: '',
  flespiSelector: '868728061234567',
  jt808WsUrl: 'ws://localhost:6689',
  boundMachineCode: 'CC01',
  tcpHost: '193.193.165.165',
  tcpPort: '20332',
  apn: 'cmhk',
  pollIntervalSec: 10,
};

/**
 * Null & corruption-proof array guard required across all persisted collections.
 */
export function safeArray<T>(val: readonly T[] | null | undefined, fallback?: T[]): T[];
export function safeArray<T>(val: unknown, fallback?: T[]): T[];
export function safeArray<T>(val: unknown, fallback: T[] = []): T[] {
  if (!Array.isArray(val)) return fallback;
  return val.filter((item): item is T => item !== null && item !== undefined);
}

export function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}

export function loadPreferences(): Partial<StoredPreferences> {
  if (typeof window === 'undefined') return {};
  try {
    return safeParseJson<Partial<StoredPreferences>>(window.localStorage.getItem(LS_PREFS_KEY), {});
  } catch {
    return {};
  }
}

export function savePreferences(prefs: StoredPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota / privacy mode
  }
}

export function loadEg01gConfig(): Eg01gConfig {
  if (typeof window === 'undefined') return DEFAULT_EG01G_CONFIG;
  try {
    const parsed = safeParseJson<Partial<Eg01gConfig>>(window.localStorage.getItem(LS_EG01G_KEY), {});
    return {
      ...DEFAULT_EG01G_CONFIG,
      ...parsed,
      mode: parsed.mode === 'flespi' || parsed.mode === 'jt808' || parsed.mode === 'simulation' ? parsed.mode : 'simulation',
    };
  } catch {
    return DEFAULT_EG01G_CONFIG;
  }
}

export function saveEg01gConfig(cfg: Eg01gConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_EG01G_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGet<T>(key: PersistedSliceKey): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result === undefined ? null : (req.result as T));
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSet<T>(key: PersistedSliceKey, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbGetAllSlices(): Promise<Partial<Record<PersistedSliceKey, unknown>>> {
  const db = await openDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const out: Partial<Record<PersistedSliceKey, unknown>> = {};
      const keys: PersistedSliceKey[] = [
        'sites',
        'machineTypes',
        'machines',
        'engines',
        'auxiliaryAssets',
        'certificates',
        'drawings',
        'maintenanceRecords',
        'meterLogs',
        'staff',
        'bulletins',
        'trackers',
        'geofenceLogs',
        'customPins',
      ];
      let pending = keys.length;
      keys.forEach((k) => {
        const req = store.get(k);
        req.onsuccess = () => {
          if (req.result !== undefined) out[k] = req.result;
          pending -= 1;
          if (pending === 0) resolve(out);
        };
        req.onerror = () => {
          pending -= 1;
          if (pending === 0) resolve(out);
        };
      });
    } catch {
      resolve({});
    }
  });
}

export async function clearAllPortalStorage(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LS_PREFS_KEY);
      window.localStorage.removeItem(LS_EG01G_KEY);
      window.localStorage.removeItem(LS_MAP_META_KEY);
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined') {
    await new Promise<void>((resolve) => {
      try {
        const req = window.indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export interface MapBackupPayload {
  version: number;
  exportedAt: string;
  sites: SiteLocation[];
  customPins: CustomSiteMarker[];
  geofenceLogs: GeofenceEventLog[];
  trackers: TrackerTelemetry[];
  eg01gConfig?: Eg01gConfig;
}

export function serializeMapBackup(payload: Omit<MapBackupPayload, 'version' | 'exportedAt'>): string {
  const doc: MapBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    sites: safeArray(payload.sites),
    customPins: safeArray(payload.customPins),
    geofenceLogs: safeArray(payload.geofenceLogs),
    trackers: safeArray(payload.trackers),
    eg01gConfig: payload.eg01gConfig,
  };
  return JSON.stringify(doc, null, 2);
}

export function parseMapBackup(rawJson: string): MapBackupPayload | null {
  const parsed = safeParseJson<Partial<MapBackupPayload> | null>(rawJson, null);
  if (!parsed || typeof parsed !== 'object') return null;
  const sites = safeArray<SiteLocation>(parsed.sites).filter(
    (s) => typeof s.id === 'string' && typeof s.code === 'string' && Array.isArray(s.polygon)
  );
  const customPins = safeArray<CustomSiteMarker>(parsed.customPins).filter(
    (p) => typeof p.id === 'string' && typeof p.lat === 'number' && typeof p.lng === 'number'
  );
  const geofenceLogs = safeArray<GeofenceEventLog>(parsed.geofenceLogs).filter(
    (g) => typeof g.id === 'string' && typeof g.event === 'string'
  );
  const trackers = safeArray<TrackerTelemetry>(parsed.trackers).filter(
    (t) => typeof t.deviceId === 'string' && typeof t.lat === 'number'
  );
  if (sites.length === 0 && customPins.length === 0 && trackers.length === 0 && geofenceLogs.length === 0) {
    return null;
  }
  return {
    version: Number(parsed.version) || 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    sites,
    customPins,
    geofenceLogs,
    trackers,
    eg01gConfig: parsed.eg01gConfig ? { ...DEFAULT_EG01G_CONFIG, ...parsed.eg01gConfig } : undefined,
  };
}

/**
 * Compress an uploaded image File into a crisp JPEG DataURL (max 1280px wide)
 * for smooth IndexedDB persistence across hundreds of field inspection photos.
 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('讀取檔案失敗'));
    reader.readAsDataURL(file);
  });
}

export async function compressImageFileToDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || typeof document === 'undefined') {
    return rawUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < rawUrl.length ? compressed : rawUrl);
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}
