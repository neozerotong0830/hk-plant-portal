import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MACHINE_CATALOG, normalizeMachineBrandModel } from '../data/machineCatalog';
import { generateFullSeedDataset } from '../data/seedGenerator';
import { fetchHkoLiveWeather } from '../services/hkoWeather';
import {
  clearAllPortalStorage,
  DEFAULT_EG01G_CONFIG,
  idbGetAllSlices,
  idbSet,
  loadEg01gConfig,
  loadPreferences,
  parseMapBackup,
  safeArray,
  saveEg01gConfig,
  savePreferences,
  serializeMapBackup,
  type PersistedSliceKey,
} from '../services/storage';
import type {
  AssetPhoto,
  AuxiliaryAsset,
  CertificateRecord,
  CompanyFilter,
  CompanyName,
  ComplianceLevel,
  CustomSiteMarker,
  Eg01gConfig,
  EngineAsset,
  EngineStatus,
  GeofenceEventLog,
  HkoWeatherState,
  MachineAsset,
  MachineStatus,
  MachineTypeDef,
  MaintenanceRecord,
  MaintenanceSession,
  MaintenanceTargetType,
  MeterReadingLog,
  NavRoute,
  NewsBulletin,
  ReplacedPart,
  SiteLocation,
  StaffMember,
  TechnicalDrawing,
  TrackerTelemetry,
} from '../types/domain';
import { findContainingSite } from '../utils/geo';
import { applyEngineMeterSync, calculateMeterUpdate } from '../utils/meterCalc';
import { sumWorkSessions } from '../utils/workHours';

export interface ToastItem {
  id: string;
  message: string;
  type: 'signal' | 'protocol' | 'danger';
}

export interface MeterSubmissionItem {
  machineId: string;
  newGauge: number;
  oldGaugeFinalResidual?: number;
  date?: string;
  note?: string;
}

export interface NewBulletinInput {
  category: '部門公告' | '安全警惕';
  priority: '一般' | '重要' | '緊急';
  title: string;
  content: string;
  companies: CompanyName[];
}

export interface CrossModuleIntent {
  fleetMachineId?: string;
  mapMachineId?: string;
  maintenanceTab?: 'records' | 'meter';
  newWorkOrderTarget?: { targetType: MaintenanceTargetType; targetCode: string };
  meterTargetMachineId?: string;
}

function todayIsoDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function nowDisplayTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function computeComplianceFromCerts(assetCode: string, certs: CertificateRecord[]): ComplianceLevel {
  const related = certs.filter((c) => c.assetCode === assetCode);
  if (related.length === 0) return '合規';
  const todayMs = new Date(todayIsoDate()).getTime();
  let hasExpiring = false;
  for (const c of related) {
    const days = Math.ceil((new Date(c.expiryDate).getTime() - todayMs) / 86400000);
    if (days < 0) return '已過期';
    if (days <= 30) hasExpiring = true;
  }
  return hasExpiring ? '即將到期' : '合規';
}

interface PlatformContextValue {
  route: NavRoute;
  setRoute: (r: NavRoute) => void;
  companyFilter: CompanyFilter;
  setCompanyFilter: (c: CompanyFilter) => void;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  gridOn: boolean;
  setGridOn: React.Dispatch<React.SetStateAction<boolean>>;
  railPinned: boolean;
  setRailPinned: React.Dispatch<React.SetStateAction<boolean>>;
  currentOperator: StaffMember;
  setCurrentOperatorId: (id: string) => void;
  hydrated: boolean;
  // Data slices
  sites: SiteLocation[];
  machineTypes: MachineTypeDef[];
  machineTypeMap: Record<string, MachineTypeDef>;
  machines: MachineAsset[];
  engines: EngineAsset[];
  auxiliaryAssets: AuxiliaryAsset[];
  certificates: CertificateRecord[];
  drawings: TechnicalDrawing[];
  maintenanceRecords: MaintenanceRecord[];
  meterLogs: MeterReadingLog[];
  staff: StaffMember[];
  bulletins: NewsBulletin[];
  weather: HkoWeatherState;
  weatherLoading: boolean;
  trackers: TrackerTelemetry[];
  geofenceLogs: GeofenceEventLog[];
  customPins: CustomSiteMarker[];
  eg01gConfig: Eg01gConfig;
  // Cross-module intents
  intent: CrossModuleIntent;
  clearIntent: (key?: keyof CrossModuleIntent) => void;
  navigateToMachineDetail: (machineId: string) => void;
  navigateToMapMachine: (machineId: string) => void;
  navigateToNewWorkOrder: (targetType: MaintenanceTargetType, targetCode: string) => void;
  navigateToMeterPunch: (machineId?: string) => void;
  // Module 01: News & Weather
  refreshWeather: (silent?: boolean) => Promise<void>;
  addBulletin: (input: NewBulletinInput) => NewsBulletin;
  deleteBulletin: (id: string) => void;
  // Module 02: Fleet, Machine Types & Photos
  addMachineType: (typeDef: Omit<MachineTypeDef, 'id'> & { id?: string }) => MachineTypeDef | null;
  updateMachineType: (typeId: string, patch: Partial<MachineTypeDef>) => void;
  deleteMachineType: (typeId: string) => boolean;
  addMachine: (machine: Omit<MachineAsset, 'id'> & { id?: string }) => MachineAsset | null;
  updateMachine: (machineId: string, patch: Partial<MachineAsset>) => void;
  deleteMachine: (machineId: string) => void;
  addMachinePhotos: (machineId: string, photos: AssetPhoto[]) => void;
  deleteMachinePhoto: (machineId: string, photoId: string) => void;
  setMachineCoverPhoto: (machineId: string, photoId: string) => void;
  toggleMachineRepairStatus: (machineId: string) => MachineStatus | null;
  // Module 02-A: Engines
  mountEngine: (engineId: string, hostMachineId: string, note?: string) => boolean;
  dismountEngine: (engineId: string, note?: string) => boolean;
  updateEngine: (engineId: string, patch: Partial<EngineAsset>) => void;
  updateEngineStatus: (engineId: string, status: EngineStatus) => void;
  addEnginePhotos: (engineId: string, photos: AssetPhoto[]) => void;
  deleteEnginePhoto: (engineId: string, photoId: string) => void;
  setEngineCoverPhoto: (engineId: string, photoId: string) => void;
  // Module 05: Map, Geofences, Pins & EG01G
  addSiteGeofence: (site: SiteLocation) => void;
  updateSiteGeofence: (siteId: string, patch: Partial<SiteLocation>) => void;
  deleteSiteGeofence: (siteId: string) => void;
  addCustomPin: (pin: CustomSiteMarker) => void;
  updateCustomPin: (pinId: string, patch: Partial<CustomSiteMarker>) => void;
  deleteCustomPin: (pinId: string) => void;
  setEg01gConfig: React.Dispatch<React.SetStateAction<Eg01gConfig>>;
  updateTrackerTelemetry: (deviceId: string, patch: Partial<TrackerTelemetry>) => void;
  addGeofenceLog: (entry: Omit<GeofenceEventLog, 'id' | 'timestamp'>) => void;
  exportMapBackupJson: () => string;
  importMapBackupJson: (rawJson: string) => boolean;
  // Module 07: Maintenance & Meter
  saveMaintenanceRecord: (
    record: Omit<MaintenanceRecord, 'id' | 'ticketNo' | 'createdAt' | 'updatedAt' | 'createdBy'> & {
      id?: string;
      ticketNo?: string;
      createdAt?: string;
      createdBy?: string;
    }
  ) => MaintenanceRecord;
  resumeMaintenanceRecord: (
    recordId: string,
    newSession: MaintenanceSession,
    extraParts?: ReplacedPart[],
    appendDesc?: string,
    submitForReview?: boolean
  ) => MaintenanceRecord | null;
  reviewMaintenanceRecord: (
    recordId: string,
    decision: '已審核' | '退回補件',
    reviewNote: string,
    restoreMachineActive?: boolean
  ) => boolean;
  recordMeterReadings: (items: MeterSubmissionItem[]) => {
    recordedCount: number;
    replacedCount: number;
    syncedEngineCount: number;
  };
  // Module 08: Documents
  saveCertificate: (cert: Omit<CertificateRecord, 'id'> & { id?: string }) => CertificateRecord;
  deleteCertificate: (certId: string) => void;
  addTechnicalDrawing: (drawing: Omit<TechnicalDrawing, 'id'> & { id?: string }) => TechnicalDrawing;
  deleteTechnicalDrawing: (drawingId: string) => void;
  // Module 09: Staff & Org
  saveStaffMember: (member: Omit<StaffMember, 'id'> & { id?: string }) => StaffMember;
  toggleStaffAccountActive: (staffId: string) => void;
  // Storage reset
  resetAllData: () => Promise<void>;
  // UI Modals & Toast
  previewDrawing: TechnicalDrawing | null;
  setPreviewDrawing: (d: TechnicalDrawing | null) => void;
  pushToast: (message: string, type?: ToastItem['type']) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const seed = useMemo(() => generateFullSeedDataset(), []);
  const savedPrefs = useMemo(() => loadPreferences(), []);

  const [route, setRoute] = useState<NavRoute>('news');
  const [companyFilter, setCompanyFilter] = useState<CompanyFilter>(savedPrefs.companyFilter || '全部');
  const [theme, setTheme] = useState<'light' | 'dark'>(savedPrefs.theme === 'dark' ? 'dark' : 'light');
  const [gridOn, setGridOn] = useState<boolean>(Boolean(savedPrefs.gridOn));
  const [railPinned, setRailPinned] = useState<boolean>(() => {
    if (typeof savedPrefs.railPinned === 'boolean') return savedPrefs.railPinned;
    return typeof window !== 'undefined' ? window.innerWidth >= 1280 : true;
  });
  const [currentOperatorId, setCurrentOperatorId] = useState<string>(savedPrefs.currentOperatorId || 'st-03');
  const [hydrated, setHydrated] = useState<boolean>(false);

  // Stateful persisted collections
  const [sites, setSites] = useState<SiteLocation[]>(seed.sites);
  const [machineTypes, setMachineTypes] = useState<MachineTypeDef[]>(MACHINE_CATALOG);
  const [machines, setMachines] = useState<MachineAsset[]>(seed.machines);
  const [engines, setEngines] = useState<EngineAsset[]>(seed.engines);
  const [auxiliaryAssets, setAuxiliaryAssets] = useState<AuxiliaryAsset[]>(seed.auxiliaryAssets);
  const [certificates, setCertificates] = useState<CertificateRecord[]>(seed.certificates);
  const [drawings, setDrawings] = useState<TechnicalDrawing[]>(seed.drawings);
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>(seed.maintenanceRecords);
  const [meterLogs, setMeterLogs] = useState<MeterReadingLog[]>(seed.meterLogs);
  const [staff, setStaff] = useState<StaffMember[]>(seed.staff);
  const [bulletins, setBulletins] = useState<NewsBulletin[]>(seed.bulletins);
  const [weather, setWeather] = useState<HkoWeatherState>(seed.weather);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [trackers, setTrackers] = useState<TrackerTelemetry[]>(seed.trackers);
  const [geofenceLogs, setGeofenceLogs] = useState<GeofenceEventLog[]>(seed.geofenceLogs);
  const [customPins, setCustomPins] = useState<CustomSiteMarker[]>(seed.customPins);
  const [eg01gConfig, setEg01gConfig] = useState<Eg01gConfig>(() => loadEg01gConfig());

  const [intent, setIntent] = useState<CrossModuleIntent>({});
  const [previewDrawing, setPreviewDrawing] = useState<TechnicalDrawing | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Ref mirrors for synchronous access inside complex cross-slice actions
  const sitesRef = useRef(sites);
  sitesRef.current = sites;
  const machineTypesRef = useRef(machineTypes);
  machineTypesRef.current = machineTypes;
  const machinesRef = useRef(machines);
  machinesRef.current = machines;

  const machineTypeMap = useMemo(
    () => Object.fromEntries(machineTypes.map((t) => [t.id, t])),
    [machineTypes]
  );
  const enginesRef = useRef(engines);
  enginesRef.current = engines;
  const trackersRef = useRef(trackers);
  trackersRef.current = trackers;

  const persistSlice = useCallback(<T,>(key: PersistedSliceKey, val: T) => {
    void idbSet(key, val);
  }, []);

  const pushToast = useCallback((message: string, type: ToastItem['type'] = 'signal') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Hydrate persisted slices from IndexedDB once on mount with defensive safeArray guards
  useEffect(() => {
    let active = true;
    void (async () => {
      const stored = await idbGetAllSlices();
      if (!active) return;

      const sSites = safeArray<SiteLocation>(stored.sites);
      if (sSites.length > 0) setSites(sSites);

      const sTypes = safeArray<MachineTypeDef>(stored.machineTypes);
      if (sTypes.length > 0) setMachineTypes(sTypes);

      const sMachines = safeArray<MachineAsset>(stored.machines);
      if (sMachines.length > 0) setMachines(sMachines.map(normalizeMachineBrandModel));

      const sEngines = safeArray<EngineAsset>(stored.engines);
      if (sEngines.length > 0) setEngines(sEngines);

      const sAux = safeArray<AuxiliaryAsset>(stored.auxiliaryAssets);
      if (sAux.length > 0) setAuxiliaryAssets(sAux);

      const sCerts = safeArray<CertificateRecord>(stored.certificates);
      if (sCerts.length > 0) setCertificates(sCerts);

      const sDrawings = safeArray<TechnicalDrawing>(stored.drawings);
      if (sDrawings.length > 0) setDrawings(sDrawings);

      const sMaint = safeArray<MaintenanceRecord>(stored.maintenanceRecords);
      if (sMaint.length > 0) setMaintenanceRecords(sMaint);

      const sMeters = safeArray<MeterReadingLog>(stored.meterLogs);
      if (sMeters.length > 0) setMeterLogs(sMeters);

      const sStaff = safeArray<StaffMember>(stored.staff);
      if (sStaff.length > 0) setStaff(sStaff);

      const sBulletins = safeArray<NewsBulletin>(stored.bulletins);
      if (sBulletins.length > 0) setBulletins(sBulletins);

      const sTrackers = safeArray<TrackerTelemetry>(stored.trackers);
      if (sTrackers.length > 0) setTrackers(sTrackers);

      const sLogs = safeArray<GeofenceEventLog>(stored.geofenceLogs);
      if (sLogs.length > 0) setGeofenceLogs(sLogs);

      if (stored.customPins !== undefined) {
        setCustomPins(safeArray<CustomSiteMarker>(stored.customPins));
      }

      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist UI preferences to localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.body.classList.toggle('ef-grid-bg', gridOn);
    savePreferences({ theme, gridOn, railPinned, companyFilter, currentOperatorId });
  }, [theme, gridOn, railPinned, companyFilter, currentOperatorId]);

  useEffect(() => {
    saveEg01gConfig(eg01gConfig);
  }, [eg01gConfig]);

  const currentOperator = useMemo(
    () => staff.find((s) => s.id === currentOperatorId) || staff[2] || staff[0],
    [staff, currentOperatorId]
  );

  // =========================================================================
  // Module 01: News & Live Hong Kong Observatory Weather
  // =========================================================================
  const refreshWeather = useCallback(
    async (silent = false) => {
      setWeatherLoading(true);
      try {
        const res = await fetchHkoLiveWeather(seed.weather);
        setWeather(res.weather);
        if (!silent) {
          if (res.ok) {
            pushToast(`已更新香港天文台即時天氣（${res.weather.temperature}°C · ${res.weather.updatedAt}）`, 'protocol');
          } else {
            pushToast(`天文台連線暫時受限，已自動使用離線安全快取資料`, 'signal');
          }
        }
      } finally {
        setWeatherLoading(false);
      }
    },
    [seed.weather, pushToast]
  );

  // Auto-fetch live HKO weather once on startup (silent fallback if offline)
  useEffect(() => {
    void refreshWeather(true);
  }, [refreshWeather]);

  const addBulletin = useCallback(
    (input: NewBulletinInput): NewsBulletin => {
      const today = todayIsoDate().replace(/-/g, '/');
      const isAlert = input.category === '安全警惕';
      const item: NewsBulletin = {
        id: `news-${Date.now()}`,
        category: input.category,
        priority: input.priority,
        date: today,
        title: input.title.trim(),
        enTag: isAlert ? 'SAFETY ALERT' : 'PLANT NOTICE',
        enHead: isAlert ? 'SITE SAFETY DIRECTIVE' : 'DEPARTMENT DISPATCH',
        enSub: `${input.companies.join(' · ')} // ${today}`,
        summary: input.content.trim().slice(0, 88) + (input.content.trim().length > 88 ? '…' : ''),
        content: input.content.trim(),
        author: `${currentOperator.name}（${currentOperator.title}）`,
        companies: input.companies.length > 0 ? input.companies : ['建榮', '鑽達', '永峰'],
        accent: input.priority === '緊急' ? '#ff3b30' : isAlert ? '#fffa00' : '#00ffa2',
      };
      setBulletins((prev) => {
        const next = [item, ...prev];
        persistSlice('bulletins', next);
        return next;
      });
      pushToast(`已發佈${input.category}：${item.title}`, 'signal');
      return item;
    },
    [currentOperator, persistSlice, pushToast]
  );

  const deleteBulletin = useCallback(
    (id: string) => {
      setBulletins((prev) => {
        const next = prev.filter((b) => b.id !== id);
        persistSlice('bulletins', next);
        return next;
      });
      pushToast('已移除該則公告紀錄', 'protocol');
    },
    [persistSlice, pushToast]
  );

  // =========================================================================
  // Cross-module navigation helpers
  // =========================================================================
  const clearIntent = useCallback((key?: keyof CrossModuleIntent) => {
    if (!key) {
      setIntent({});
    } else {
      setIntent((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  }, []);

  const navigateToMachineDetail = useCallback((machineId: string) => {
    setIntent((prev) => ({ ...prev, fleetMachineId: machineId }));
    setRoute('fleet');
  }, []);

  const navigateToMapMachine = useCallback((machineId: string) => {
    setIntent((prev) => ({ ...prev, mapMachineId: machineId }));
    setRoute('map');
  }, []);

  const navigateToNewWorkOrder = useCallback((targetType: MaintenanceTargetType, targetCode: string) => {
    setIntent((prev) => ({
      ...prev,
      maintenanceTab: 'records',
      newWorkOrderTarget: { targetType, targetCode },
    }));
    setRoute('maintenance');
  }, []);

  const navigateToMeterPunch = useCallback((machineId?: string) => {
    setIntent((prev) => ({
      ...prev,
      maintenanceTab: 'meter',
      meterTargetMachineId: machineId,
    }));
    setRoute('maintenance');
  }, []);

  // =========================================================================
  // Module 02: Fleet, Machine Types & Photos
  // =========================================================================
  const addMachineType = useCallback(
    (input: Omit<MachineTypeDef, 'id'> & { id?: string }): MachineTypeDef | null => {
      const cleanCode = input.code.trim().toUpperCase();
      if (!cleanCode || !input.name.trim()) {
        pushToast('請填寫機種代碼與中文名稱', 'danger');
        return null;
      }
      const catPrefix = input.category === 'General' ? 'GEN' : input.category;
      const candidateId = input.id || `${catPrefix}-${cleanCode}`;
      if (
        machineTypesRef.current.some(
          (t) => t.id.toUpperCase() === candidateId.toUpperCase() || (t.category === input.category && t.code.toUpperCase() === cleanCode)
        )
      ) {
        pushToast(`工程類別 ${input.category} 已存在機種代碼「${cleanCode}」`, 'danger');
        return null;
      }
      const created: MachineTypeDef = {
        ...input,
        id: candidateId,
        code: cleanCode,
        displayCode: input.displayCode.trim() || cleanCode,
        name: input.name.trim(),
        defaultModels: safeArray(input.defaultModels).map((s) => s.trim()).filter(Boolean),
        specKeys: safeArray(input.specKeys).map((s) => s.trim()).filter(Boolean),
      };
      setMachineTypes((prev) => {
        const next = [...prev, created];
        persistSlice('machineTypes', next);
        return next;
      });
      pushToast(`已新增機種：${created.displayCode} ${created.name}（${created.category}）`, 'signal');
      return created;
    },
    [persistSlice, pushToast]
  );

  const updateMachineType = useCallback(
    (typeId: string, patch: Partial<MachineTypeDef>) => {
      const prevType = machineTypesRef.current.find((t) => t.id === typeId);
      if (!prevType) return;
      const updatedType: MachineTypeDef = {
        ...prevType,
        ...patch,
        code: patch.code ? patch.code.trim().toUpperCase() : prevType.code,
        displayCode: patch.displayCode !== undefined ? patch.displayCode.trim() || prevType.code : prevType.displayCode,
        name: patch.name !== undefined ? patch.name.trim() || prevType.name : prevType.name,
        defaultModels: patch.defaultModels ? safeArray(patch.defaultModels).map((s) => s.trim()).filter(Boolean) : prevType.defaultModels,
        specKeys: patch.specKeys ? safeArray(patch.specKeys).map((s) => s.trim()).filter(Boolean) : prevType.specKeys,
      };

      setMachineTypes((prev) => {
        const next = prev.map((t) => (t.id === typeId ? updatedType : t));
        persistSlice('machineTypes', next);
        return next;
      });

      // Keep existing machines of this type synced with updated metadata & new specKeys
      setMachines((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (m.typeId !== typeId) return m;
          changed = true;
          const nextSpecs = { ...m.specs };
          for (const key of updatedType.specKeys) {
            if (!(key in nextSpecs)) nextSpecs[key] = '—';
          }
          return {
            ...m,
            typeCode: updatedType.displayCode,
            typeName: updatedType.name,
            category: updatedType.category,
            supportsEngine: m.mountedEngineId ? true : updatedType.supportsEngine,
            supportsMeter: updatedType.supportsMeter,
            specs: nextSpecs,
          };
        });
        if (changed) persistSlice('machines', next);
        return changed ? next : prev;
      });

      pushToast(`已更新機種「${updatedType.displayCode} ${updatedType.name}」並同步關聯機械`, 'signal');
    },
    [persistSlice, pushToast]
  );

  const deleteMachineType = useCallback(
    (typeId: string): boolean => {
      const target = machineTypesRef.current.find((t) => t.id === typeId);
      if (!target) return false;
      const inUseCount = machinesRef.current.filter((m) => m.typeId === typeId).length;
      if (inUseCount > 0) {
        pushToast(`無法刪除「${target.displayCode} ${target.name}」：仍有 ${inUseCount} 台機械屬於此機種`, 'danger');
        return false;
      }
      setMachineTypes((prev) => {
        const next = prev.filter((t) => t.id !== typeId);
        persistSlice('machineTypes', next);
        return next;
      });
      pushToast(`已刪除機種「${target.displayCode} ${target.name}」`, 'protocol');
      return true;
    },
    [persistSlice, pushToast]
  );

  const addMachine = useCallback(
    (input: Omit<MachineAsset, 'id'> & { id?: string }): MachineAsset | null => {
      const normalizedCode = input.code.trim().toUpperCase();
      if (!normalizedCode) {
        pushToast('請輸入機械編號', 'danger');
        return null;
      }
      if (machinesRef.current.some((m) => m.code.toUpperCase() === normalizedCode)) {
        pushToast(`機械編號「${normalizedCode}」已存在，請使用其他編號`, 'danger');
        return null;
      }
      const created: MachineAsset = {
        ...input,
        id: input.id || `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        code: normalizedCode,
      };
      setMachines((prev) => {
        const next = [created, ...prev];
        persistSlice('machines', next);
        return next;
      });
      pushToast(`已新增機械 ${created.code}（${created.typeName} · ${created.company}）`, 'signal');
      return created;
    },
    [persistSlice, pushToast]
  );

  const updateMachine = useCallback(
    (machineId: string, patch: Partial<MachineAsset>) => {
      const prevTarget = machinesRef.current.find((m) => m.id === machineId);
      setMachines((prev) => {
        const next = prev.map((m) => (m.id === machineId ? { ...m, ...patch } : m));
        persistSlice('machines', next);
        return next;
      });
      // Sync mounted engine hostMachineCode & location if machine code or site changed
      if (prevTarget?.mountedEngineId && (patch.code || patch.siteName)) {
        const nextCode = patch.code || prevTarget.code;
        const nextSite = patch.siteName || prevTarget.siteName;
        setEngines((prev) => {
          const next = prev.map((e) =>
            e.id === prevTarget.mountedEngineId
              ? { ...e, hostMachineCode: nextCode, location: `${nextSite}（掛載於 ${nextCode}）` }
              : e
          );
          persistSlice('engines', next);
          return next;
        });
      }
    },
    [persistSlice]
  );

  const deleteMachine = useCallback(
    (machineId: string) => {
      const target = machinesRef.current.find((m) => m.id === machineId);
      if (!target) return;
      // Safely detach mounted engine back to standby before removing host machine
      if (target.mountedEngineId) {
        const engId = target.mountedEngineId;
        const date = todayIsoDate();
        setEngines((prev) => {
          const next = prev.map((e) =>
            e.id === engId
              ? {
                  ...e,
                  status: '庫存待命' as EngineStatus,
                  hostMachineId: null,
                  hostMachineCode: null,
                  location: '藍地總廠（YD01 機械部總倉）',
                  lastSyncDate: date,
                  history: [
                    {
                      id: `eh-${Date.now()}`,
                      date,
                      action: '拆卸回庫' as const,
                      hostMachineCode: target.code,
                      note: `因宿主機械 ${target.code} 移出名冊自動退回庫存待命`,
                      operator: currentOperator.name,
                    },
                    ...safeArray(e.history),
                  ],
                }
              : e
          );
          persistSlice('engines', next);
          return next;
        });
      }
      setMachines((prev) => {
        const next = prev.filter((m) => m.id !== machineId);
        persistSlice('machines', next);
        return next;
      });
      pushToast(`已從機械名冊移除 ${target.code}`, 'protocol');
    },
    [currentOperator.name, persistSlice, pushToast]
  );

  const addMachinePhotos = useCallback(
    (machineId: string, photos: AssetPhoto[]) => {
      if (!photos.length) return;
      setMachines((prev) => {
        const next = prev.map((m) => {
          if (m.id !== machineId) return m;
          const existing = safeArray<AssetPhoto>(m.photos);
          const hasCover = existing.some((p) => p.isCover);
          const incoming = photos.map((p, idx) => ({
            ...p,
            isCover: !hasCover && idx === 0 ? true : Boolean(p.isCover),
          }));
          return { ...m, photos: [...incoming, ...existing] };
        });
        persistSlice('machines', next);
        return next;
      });
    },
    [persistSlice]
  );

  const deleteMachinePhoto = useCallback(
    (machineId: string, photoId: string) => {
      setMachines((prev) => {
        const next = prev.map((m) => {
          if (m.id !== machineId) return m;
          const remaining = safeArray<AssetPhoto>(m.photos).filter((p) => p.id !== photoId);
          if (remaining.length > 0 && !remaining.some((p) => p.isCover)) {
            remaining[0] = { ...remaining[0], isCover: true };
          }
          return { ...m, photos: remaining };
        });
        persistSlice('machines', next);
        return next;
      });
      pushToast('已刪除該張機械相片', 'protocol');
    },
    [persistSlice, pushToast]
  );

  const setMachineCoverPhoto = useCallback(
    (machineId: string, photoId: string) => {
      setMachines((prev) => {
        const next = prev.map((m) => {
          if (m.id !== machineId) return m;
          return {
            ...m,
            photos: safeArray<AssetPhoto>(m.photos).map((p) => ({
              ...p,
              isCover: p.id === photoId,
            })),
          };
        });
        persistSlice('machines', next);
        return next;
      });
      pushToast('已更新外觀封面相片', 'signal');
    },
    [persistSlice, pushToast]
  );

  const toggleMachineRepairStatus = useCallback(
    (machineId: string): MachineStatus | null => {
      const target = machinesRef.current.find((m) => m.id === machineId);
      if (!target) return null;
      const nextStatus: MachineStatus = target.status === '維修中' ? '服役中' : '維修中';
      updateMachine(machineId, { status: nextStatus });
      pushToast(`${target.code} 運作狀態已切換為「${nextStatus}」`, nextStatus === '維修中' ? 'danger' : 'protocol');
      return nextStatus;
    },
    [updateMachine, pushToast]
  );

  // =========================================================================
  // Module 02-A: Engines Lifecycle (Mount / Dismount / Photos)
  // =========================================================================
  const mountEngine = useCallback(
    (engineId: string, hostMachineId: string, note?: string): boolean => {
      const eng = enginesRef.current.find((e) => e.id === engineId);
      const host = machinesRef.current.find((m) => m.id === hostMachineId);
      if (!eng || !host) return false;
      if (!host.supportsEngine) {
        pushToast(`${host.code}（${host.typeName}）不支援獨立引擎槽位`, 'danger');
        return false;
      }
      if (host.mountedEngineId && host.mountedEngineId !== engineId) {
        pushToast(`${host.code} 目前已掛載 ${host.mountedEngineCode}，請先拆卸舊引擎`, 'danger');
        return false;
      }

      const date = todayIsoDate();
      const prevHostId = eng.hostMachineId;

      setMachines((prev) => {
        const next = prev.map((m) => {
          if (m.id === prevHostId && m.id !== hostMachineId) {
            return { ...m, mountedEngineId: null, mountedEngineCode: null };
          }
          if (m.id === hostMachineId) {
            return { ...m, mountedEngineId: eng.id, mountedEngineCode: eng.code };
          }
          return m;
        });
        persistSlice('machines', next);
        return next;
      });

      setEngines((prev) => {
        const next = prev.map((e) => {
          if (e.id !== engineId) return e;
          const hist = safeArray(e.history);
          return {
            ...e,
            status: '已掛載' as EngineStatus,
            hostMachineId: host.id,
            hostMachineCode: host.code,
            location: `${host.siteName}（掛載於 ${host.code}）`,
            lastSyncDate: date,
            history: [
              {
                id: `eh-${Date.now()}`,
                date,
                action: '掛載' as const,
                hostMachineCode: host.code,
                note: note?.trim() || `掛載至宿主機械 ${host.code}（${host.siteName}）`,
                operator: currentOperator.name,
              },
              ...hist,
            ],
          };
        });
        persistSlice('engines', next);
        return next;
      });

      pushToast(`已完成掛載：${eng.code} → ${host.code}（宿主打卡機鐘將自動同步）`, 'signal');
      return true;
    },
    [currentOperator.name, persistSlice, pushToast]
  );

  const dismountEngine = useCallback(
    (engineId: string, note?: string): boolean => {
      const eng = enginesRef.current.find((e) => e.id === engineId);
      if (!eng || !eng.hostMachineId) return false;
      const date = todayIsoDate();
      const oldHostCode = eng.hostMachineCode || '';
      const oldHostId = eng.hostMachineId;

      setMachines((prev) => {
        const next = prev.map((m) =>
          m.id === oldHostId ? { ...m, mountedEngineId: null, mountedEngineCode: null } : m
        );
        persistSlice('machines', next);
        return next;
      });

      setEngines((prev) => {
        const next = prev.map((e) => {
          if (e.id !== engineId) return e;
          const hist = safeArray(e.history);
          return {
            ...e,
            status: '庫存待命' as EngineStatus,
            hostMachineId: null,
            hostMachineCode: null,
            location: '藍地總廠（YD01 機械部總倉）',
            lastSyncDate: date,
            history: [
              {
                id: `eh-${Date.now()}`,
                date,
                action: '拆卸回庫' as const,
                hostMachineCode: oldHostCode,
                note: note?.trim() || `由 ${oldHostCode} 拆卸回庫待命`,
                operator: currentOperator.name,
              },
              ...hist,
            ],
          };
        });
        persistSlice('engines', next);
        return next;
      });

      pushToast(`已將 ${eng.code} 由 ${oldHostCode} 拆卸回庫（庫存待命）`, 'protocol');
      return true;
    },
    [currentOperator.name, persistSlice, pushToast]
  );

  const updateEngine = useCallback(
    (engineId: string, patch: Partial<EngineAsset>) => {
      setEngines((prev) => {
        const next = prev.map((e) => (e.id === engineId ? { ...e, ...patch } : e));
        persistSlice('engines', next);
        return next;
      });
    },
    [persistSlice]
  );

  const updateEngineStatus = useCallback(
    (engineId: string, status: EngineStatus) => {
      updateEngine(engineId, { status });
      pushToast(`已更新引擎狀態為「${status}」`, 'protocol');
    },
    [updateEngine, pushToast]
  );

  const addEnginePhotos = useCallback(
    (engineId: string, photos: AssetPhoto[]) => {
      if (!photos.length) return;
      setEngines((prev) => {
        const next = prev.map((e) => {
          if (e.id !== engineId) return e;
          const existing = safeArray<AssetPhoto>(e.photos);
          const hasCover = existing.some((p) => p.isCover);
          const incoming = photos.map((p, idx) => ({
            ...p,
            isCover: !hasCover && idx === 0 ? true : Boolean(p.isCover),
          }));
          return { ...e, photos: [...incoming, ...existing] };
        });
        persistSlice('engines', next);
        return next;
      });
    },
    [persistSlice]
  );

  const deleteEnginePhoto = useCallback(
    (engineId: string, photoId: string) => {
      setEngines((prev) => {
        const next = prev.map((e) => {
          if (e.id !== engineId) return e;
          const remaining = safeArray<AssetPhoto>(e.photos).filter((p) => p.id !== photoId);
          if (remaining.length > 0 && !remaining.some((p) => p.isCover)) {
            remaining[0] = { ...remaining[0], isCover: true };
          }
          return { ...e, photos: remaining };
        });
        persistSlice('engines', next);
        return next;
      });
    },
    [persistSlice]
  );

  const setEngineCoverPhoto = useCallback(
    (engineId: string, photoId: string) => {
      setEngines((prev) => {
        const next = prev.map((e) => {
          if (e.id !== engineId) return e;
          return {
            ...e,
            photos: safeArray<AssetPhoto>(e.photos).map((p) => ({
              ...p,
              isCover: p.id === photoId,
            })),
          };
        });
        persistSlice('engines', next);
        return next;
      });
      pushToast('已更新引擎封面相片', 'signal');
    },
    [persistSlice, pushToast]
  );

  // =========================================================================
  // Module 05: Map Geofences, Custom Pins & EG01G Telemetry
  // =========================================================================
  const addSiteGeofence = useCallback(
    (site: SiteLocation) => {
      setSites((prev) => {
        const next = [...prev, site];
        persistSlice('sites', next);
        return next;
      });
      pushToast(`已建立電子圍欄：${site.code} ${site.shortName}`, 'signal');
    },
    [persistSlice, pushToast]
  );

  const updateSiteGeofence = useCallback(
    (siteId: string, patch: Partial<SiteLocation>) => {
      setSites((prev) => {
        const next = prev.map((s) => (s.id === siteId ? { ...s, ...patch } : s));
        persistSlice('sites', next);
        return next;
      });
    },
    [persistSlice]
  );

  const deleteSiteGeofence = useCallback(
    (siteId: string) => {
      setSites((prev) => {
        const next = prev.filter((s) => s.id !== siteId);
        persistSlice('sites', next);
        return next;
      });
      pushToast('已移除該電子圍欄', 'protocol');
    },
    [persistSlice, pushToast]
  );

  const addCustomPin = useCallback(
    (pin: CustomSiteMarker) => {
      setCustomPins((prev) => {
        const next = [...prev, pin];
        persistSlice('customPins', next);
        return next;
      });
    },
    [persistSlice]
  );

  const updateCustomPin = useCallback(
    (pinId: string, patch: Partial<CustomSiteMarker>) => {
      setCustomPins((prev) => {
        const next = prev.map((p) => (p.id === pinId ? { ...p, ...patch } : p));
        persistSlice('customPins', next);
        return next;
      });
    },
    [persistSlice]
  );

  const deleteCustomPin = useCallback(
    (pinId: string) => {
      setCustomPins((prev) => {
        const next = prev.filter((p) => p.id !== pinId);
        persistSlice('customPins', next);
        return next;
      });
    },
    [persistSlice]
  );

  const addGeofenceLog = useCallback(
    (entry: Omit<GeofenceEventLog, 'id' | 'timestamp'>) => {
      const full: GeofenceEventLog = {
        ...entry,
        id: `gf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowDisplayTimestamp(),
      };
      setGeofenceLogs((prev) => {
        const next = [full, ...prev].slice(0, 120);
        persistSlice('geofenceLogs', next);
        return next;
      });
    },
    [persistSlice]
  );

  const updateTrackerTelemetry = useCallback(
    (deviceId: string, patch: Partial<TrackerTelemetry>) => {
      const existing = trackersRef.current.find((t) => t.deviceId === deviceId);
      if (!existing) return;

      const nextLat = typeof patch.lat === 'number' ? patch.lat : existing.lat;
      const nextLng = typeof patch.lng === 'number' ? patch.lng : existing.lng;
      const boundMachineCode = patch.boundMachineCode ?? existing.boundMachineCode;
      const matchedSite = findContainingSite(nextLat, nextLng, sitesRef.current);
      const nextFenceName = matchedSite ? `${matchedSite.code} ${matchedSite.shortName}` : '圍欄外（運輸途中）';
      const prevFenceName = existing.currentFenceName;
      const nextTamper = patch.tamperAlert !== undefined ? patch.tamperAlert : existing.tamperAlert;
      const prevTamper = existing.tamperAlert;
      const ts = patch.lastUpdate || nowDisplayTimestamp();

      setTrackers((prev) => {
        const next = prev.map((t) =>
          t.deviceId === deviceId
            ? {
                ...t,
                ...patch,
                lat: nextLat,
                lng: nextLng,
                boundMachineCode,
                currentFenceName: nextFenceName,
                lastUpdate: ts,
              }
            : t
        );
        persistSlice('trackers', next);
        return next;
      });

      // Automatically sync bound machine coordinates & geofence location
      if (boundMachineCode) {
        setMachines((prev) => {
          let changed = false;
          const next = prev.map((m) => {
            if (m.code !== boundMachineCode) return m;
            changed = true;
            return {
              ...m,
              lat: nextLat,
              lng: nextLng,
              siteId: matchedSite ? matchedSite.id : m.siteId,
              siteName: matchedSite ? matchedSite.shortName : '圍欄外（調運中）',
              eg01gTrackerId: deviceId,
            };
          });
          if (changed) persistSlice('machines', next);
          return changed ? next : prev;
        });
      }

      // Auto-record geofence enter/exit & tamper events
      const newLogs: GeofenceEventLog[] = [];
      if (nextFenceName !== prevFenceName) {
        if (prevFenceName && !prevFenceName.startsWith('圍欄外')) {
          newLogs.push({
            id: `gf-exit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: ts,
            trackerName: patch.name || existing.name,
            machineCode: boundMachineCode,
            event: '離開圍欄',
            fenceName: prevFenceName,
          });
        }
        if (matchedSite) {
          newLogs.push({
            id: `gf-enter-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: ts,
            trackerName: patch.name || existing.name,
            machineCode: boundMachineCode,
            event: '進入圍欄',
            fenceName: nextFenceName,
          });
        }
      }
      if (nextTamper !== prevTamper) {
        newLogs.push({
          id: `gf-tamper-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: ts,
          trackerName: patch.name || existing.name,
          machineCode: boundMachineCode,
          event: nextTamper ? '光感防拆觸發' : '防拆解除',
          fenceName: nextFenceName,
        });
      }
      if (newLogs.length > 0) {
        setGeofenceLogs((prev) => {
          const next = [...newLogs, ...prev].slice(0, 120);
          persistSlice('geofenceLogs', next);
          return next;
        });
      }
    },
    [persistSlice]
  );

  const exportMapBackupJson = useCallback(() => {
    return serializeMapBackup({
      sites: sitesRef.current,
      customPins,
      geofenceLogs,
      trackers: trackersRef.current,
      eg01gConfig,
    });
  }, [customPins, geofenceLogs, eg01gConfig]);

  const importMapBackupJson = useCallback(
    (rawJson: string): boolean => {
      const parsed = parseMapBackup(rawJson);
      if (!parsed) {
        pushToast('匯入失敗：JSON 格式無效或缺少地圖資料欄位', 'danger');
        return false;
      }
      if (parsed.sites.length > 0) {
        setSites(parsed.sites);
        persistSlice('sites', parsed.sites);
      }
      setCustomPins(parsed.customPins);
      persistSlice('customPins', parsed.customPins);
      if (parsed.geofenceLogs.length > 0) {
        setGeofenceLogs(parsed.geofenceLogs);
        persistSlice('geofenceLogs', parsed.geofenceLogs);
      }
      if (parsed.trackers.length > 0) {
        setTrackers(parsed.trackers);
        persistSlice('trackers', parsed.trackers);
      }
      if (parsed.eg01gConfig) {
        setEg01gConfig(parsed.eg01gConfig);
      }
      pushToast(`已還原地圖備份（${parsed.sites.length} 個圍欄 · ${parsed.customPins.length} 個自訂標記）`, 'protocol');
      return true;
    },
    [persistSlice, pushToast]
  );

  // =========================================================================
  // Module 07: Maintenance Work Orders & Meter Readings (with Engine Sync)
  // =========================================================================
  const saveMaintenanceRecord = useCallback(
    (
      input: Omit<MaintenanceRecord, 'id' | 'ticketNo' | 'createdAt' | 'updatedAt' | 'createdBy'> & {
        id?: string;
        ticketNo?: string;
        createdAt?: string;
        createdBy?: string;
      }
    ): MaintenanceRecord => {
      const nowStr = nowDisplayTimestamp();
      const sums = sumWorkSessions(input.sessions);
      const isEdit = Boolean(input.id);
      const id = input.id || `wo-${Date.now()}`;
      const ticketNo =
        input.ticketNo ||
        `WO-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 89999))}`;

      const full: MaintenanceRecord = {
        ...input,
        id,
        ticketNo,
        totalRegularHours: sums.regularHours,
        totalOvertimeHours: sums.overtimeHours,
        createdBy: input.createdBy || currentOperator.name,
        createdAt: input.createdAt || nowStr,
        updatedAt: nowStr,
      };

      setMaintenanceRecords((prev) => {
        const next = isEdit ? prev.map((r) => (r.id === id ? full : r)) : [full, ...prev];
        persistSlice('maintenanceRecords', next);
        return next;
      });

      // Automatically mark host machine as 維修中 when an active work order is opened
      if (full.targetType === '機械' && (full.status === '進行中' || full.status === '待審核')) {
        const m = machinesRef.current.find((item) => item.code === full.targetCode);
        if (m && m.status === '服役中') {
          updateMachine(m.id, { status: '維修中' });
        }
      }

      pushToast(
        full.status === '草稿'
          ? `已保存草稿 ${full.ticketNo}`
          : `${isEdit ? '已更新' : '已建立'}維修工單 ${full.ticketNo}（正班 ${full.totalRegularHours}h / 加班 ${full.totalOvertimeHours}h）`,
        'signal'
      );
      return full;
    },
    [currentOperator.name, persistSlice, pushToast, updateMachine]
  );

  const resumeMaintenanceRecord = useCallback(
    (
      recordId: string,
      newSession: MaintenanceSession,
      extraParts: ReplacedPart[] = [],
      appendDesc?: string,
      submitForReview = false
    ): MaintenanceRecord | null => {
      let updated: MaintenanceRecord | null = null;
      const nowStr = nowDisplayTimestamp();
      setMaintenanceRecords((prev) => {
        const next = prev.map((r) => {
          if (r.id !== recordId) return r;
          const sessions = [...safeArray<MaintenanceSession>(r.sessions), newSession];
          const sums = sumWorkSessions(sessions);
          const parts = [...safeArray<ReplacedPart>(r.parts), ...extraParts];
          const workDescription = appendDesc?.trim()
            ? `${r.workDescription}\n[續做 ${nowStr}] ${appendDesc.trim()}`
            : r.workDescription;
          const techIds = r.technicianIds.includes(currentOperator.id)
            ? r.technicianIds
            : [...r.technicianIds, currentOperator.id];
          const techNames = r.technicianNames.includes(currentOperator.name)
            ? r.technicianNames
            : [...r.technicianNames, currentOperator.name];

          updated = {
            ...r,
            sessions,
            parts,
            workDescription,
            totalRegularHours: sums.regularHours,
            totalOvertimeHours: sums.overtimeHours,
            technicianIds: techIds,
            technicianNames: techNames,
            status: submitForReview ? '待審核' : '進行中',
            updatedAt: nowStr,
          };
          return updated;
        });
        persistSlice('maintenanceRecords', next);
        return next;
      });

      if (updated) {
        const rec = updated as MaintenanceRecord;
        pushToast(
          `工單 ${rec.ticketNo} 已新增續做時段（累計正班 ${rec.totalRegularHours}h / 加班 ${rec.totalOvertimeHours}h）`,
          'signal'
        );
      }
      return updated;
    },
    [currentOperator.id, currentOperator.name, persistSlice, pushToast]
  );

  const reviewMaintenanceRecord = useCallback(
    (
      recordId: string,
      decision: '已審核' | '退回補件',
      reviewNote: string,
      restoreMachineActive = true
    ): boolean => {
      if (currentOperator.role !== '維修主管' && currentOperator.role !== '部門主管') {
        pushToast(`權限不足：目前操作員「${currentOperator.name}（${currentOperator.role}）」無主管審核權限`, 'danger');
        return false;
      }

      const nowStr = nowDisplayTimestamp();
      let targetMachineCode: string | null = null;

      setMaintenanceRecords((prev) => {
        const next = prev.map((r) => {
          if (r.id !== recordId) return r;
          if (r.targetType === '機械') targetMachineCode = r.targetCode;
          return {
            ...r,
            status: decision,
            reviewedBy: `${currentOperator.name}（${currentOperator.title}）`,
            reviewedAt: nowStr,
            reviewNote: reviewNote.trim() || (decision === '已審核' ? '審核通過，准予結案' : '請補充施工照片與零件編號'),
            updatedAt: nowStr,
          };
        });
        persistSlice('maintenanceRecords', next);
        return next;
      });

      if (decision === '已審核' && restoreMachineActive && targetMachineCode) {
        const m = machinesRef.current.find((item) => item.code === targetMachineCode);
        if (m && m.status === '維修中') {
          updateMachine(m.id, { status: '服役中' });
        }
      }

      pushToast(
        decision === '已審核'
          ? `主管 ${currentOperator.name} 已核准結案${targetMachineCode && restoreMachineActive ? `，${targetMachineCode} 已恢復服役中` : ''}`
          : `已退回補件，待技工修改後重新送審`,
        decision === '已審核' ? 'protocol' : 'danger'
      );
      return true;
    },
    [currentOperator.name, currentOperator.role, currentOperator.title, persistSlice, pushToast, updateMachine]
  );

  const recordMeterReadings = useCallback(
    (items: MeterSubmissionItem[]) => {
      if (!items.length) return { recordedCount: 0, replacedCount: 0, syncedEngineCount: 0 };

      const nextMachines = [...machinesRef.current];
      const nextEngines = [...enginesRef.current];
      const newLogs: MeterReadingLog[] = [];
      let replacedCount = 0;
      let syncedEngineCount = 0;

      for (const item of items) {
        const mIdx = nextMachines.findIndex((m) => m.id === item.machineId);
        if (mIdx < 0) continue;
        const machine = nextMachines[mIdx];
        const calc = calculateMeterUpdate({
          prevGauge: machine.lastGaugeReading,
          currentTotalHours: machine.totalHours,
          newGauge: item.newGauge,
          oldGaugeFinalResidual: item.oldGaugeFinalResidual,
        });
        if (!calc.valid) continue;

        const date = item.date || todayIsoDate();
        if (calc.isGaugeReplaced) replacedCount += 1;

        let syncedEngineCode: string | undefined;
        let syncedEngineHoursAfter: number | undefined;

        // Auto-sync mounted engine totalHours & write history!
        if (machine.mountedEngineId) {
          const eIdx = nextEngines.findIndex((e) => e.id === machine.mountedEngineId);
          if (eIdx >= 0) {
            const synced = applyEngineMeterSync(
              nextEngines[eIdx],
              calc.deltaHours,
              machine.code,
              date,
              currentOperator.name,
              calc.isGaugeReplaced
                ? `宿主 ${machine.code} 換新錶打卡同步累加 (+${calc.deltaHours} hr)`
                : `宿主 ${machine.code} 機鐘打卡自動同步 (+${calc.deltaHours} hr)`
            );
            nextEngines[eIdx] = synced;
            syncedEngineCode = synced.code;
            syncedEngineHoursAfter = synced.totalHours;
            syncedEngineCount += 1;
          }
        }

        nextMachines[mIdx] = {
          ...machine,
          totalHours: calc.totalHoursAfter,
          lastGaugeReading: calc.newGaugeNormalized,
        };

        newLogs.push({
          id: `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date,
          assetCode: machine.code,
          assetName: `${machine.typeName} · ${machine.model}`,
          company: machine.company,
          siteName: machine.siteName,
          prevGauge: machine.lastGaugeReading,
          newGauge: calc.newGaugeNormalized,
          deltaHours: calc.deltaHours,
          totalHoursAfter: calc.totalHoursAfter,
          isGaugeReplaced: calc.isGaugeReplaced,
          syncedEngineCode,
          syncedEngineHoursAfter,
          recordedBy: currentOperator.name,
          note: item.note?.trim() || (calc.isGaugeReplaced ? '系統自動判定換新錶並累加總機鐘' : undefined),
        });
      }

      if (newLogs.length > 0) {
        setMachines(nextMachines);
        persistSlice('machines', nextMachines);
        if (syncedEngineCount > 0) {
          setEngines(nextEngines);
          persistSlice('engines', nextEngines);
        }
        setMeterLogs((prev) => {
          const next = [...newLogs, ...prev];
          persistSlice('meterLogs', next);
          return next;
        });
      }

      return { recordedCount: newLogs.length, replacedCount, syncedEngineCount };
    },
    [currentOperator.name, persistSlice]
  );

  // =========================================================================
  // Module 08: Certificates & Technical Drawings
  // =========================================================================
  const saveCertificate = useCallback(
    (input: Omit<CertificateRecord, 'id'> & { id?: string }): CertificateRecord => {
      const id = input.id || `cert-${Date.now()}`;
      const record: CertificateRecord = { ...input, id };
      let nextCerts: CertificateRecord[] = [];
      setCertificates((prev) => {
        const exists = prev.some((c) => c.id === id);
        nextCerts = exists ? prev.map((c) => (c.id === id ? record : c)) : [record, ...prev];
        persistSlice('certificates', nextCerts);

        // Sync machine compliance traffic light immediately
        const newLevel = computeComplianceFromCerts(record.assetCode, nextCerts);
        setMachines((mPrev) => {
          let changed = false;
          const mNext = mPrev.map((m) => {
            if (m.code !== record.assetCode || m.compliance === newLevel) return m;
            changed = true;
            return { ...m, compliance: newLevel };
          });
          if (changed) persistSlice('machines', mNext);
          return changed ? mNext : mPrev;
        });

        return nextCerts;
      });
      pushToast(`已儲存證書 ${record.certNo}（${record.assetCode} 合規燈號已同步）`, 'signal');
      return record;
    },
    [persistSlice, pushToast]
  );

  const deleteCertificate = useCallback(
    (certId: string) => {
      setCertificates((prev) => {
        const target = prev.find((c) => c.id === certId);
        const next = prev.filter((c) => c.id !== certId);
        persistSlice('certificates', next);
        if (target) {
          const newLevel = computeComplianceFromCerts(target.assetCode, next);
          setMachines((mPrev) => {
            const mNext = mPrev.map((m) => (m.code === target.assetCode ? { ...m, compliance: newLevel } : m));
            persistSlice('machines', mNext);
            return mNext;
          });
        }
        return next;
      });
      pushToast('已刪除證書紀錄並重算合規燈號', 'protocol');
    },
    [persistSlice, pushToast]
  );

  const addTechnicalDrawing = useCallback(
    (input: Omit<TechnicalDrawing, 'id'> & { id?: string }): TechnicalDrawing => {
      const item: TechnicalDrawing = {
        ...input,
        id: input.id || `dwg-${Date.now()}`,
      };
      setDrawings((prev) => {
        const next = [item, ...prev];
        persistSlice('drawings', next);
        return next;
      });
      pushToast(`已新增技術圖紙：${item.docCode} ${item.title}`, 'signal');
      return item;
    },
    [persistSlice, pushToast]
  );

  const deleteTechnicalDrawing = useCallback(
    (drawingId: string) => {
      setDrawings((prev) => {
        const next = prev.filter((d) => d.id !== drawingId);
        persistSlice('drawings', next);
        return next;
      });
      pushToast('已移除技術圖紙', 'protocol');
    },
    [persistSlice, pushToast]
  );

  // =========================================================================
  // Module 09: Staff & Org Chart Live Link
  // =========================================================================
  const saveStaffMember = useCallback(
    (input: Omit<StaffMember, 'id'> & { id?: string }): StaffMember => {
      const id = input.id || `st-${Date.now()}`;
      const full: StaffMember = { ...input, id };
      setStaff((prev) => {
        const exists = prev.some((s) => s.id === id);
        const next = exists ? prev.map((s) => (s.id === id ? full : s)) : [...prev, full];
        persistSlice('staff', next);
        return next;
      });
      pushToast(`已更新人員「${full.name}」（組織圖畫布與操作員選單已即時同步）`, 'signal');
      return full;
    },
    [persistSlice, pushToast]
  );

  const toggleStaffAccountActive = useCallback(
    (staffId: string) => {
      setStaff((prev) => {
        const next = prev.map((s) => (s.id === staffId ? { ...s, accountActive: !s.accountActive } : s));
        persistSlice('staff', next);
        return next;
      });
      pushToast('已切換帳號啟用狀態', 'protocol');
    },
    [persistSlice, pushToast]
  );

  const resetAllData = useCallback(async () => {
    await clearAllPortalStorage();
    setSites(seed.sites);
    setMachineTypes(MACHINE_CATALOG);
    setMachines(seed.machines);
    setEngines(seed.engines);
    setAuxiliaryAssets(seed.auxiliaryAssets);
    setCertificates(seed.certificates);
    setDrawings(seed.drawings);
    setMaintenanceRecords(seed.maintenanceRecords);
    setMeterLogs(seed.meterLogs);
    setStaff(seed.staff);
    setBulletins(seed.bulletins);
    setWeather(seed.weather);
    setTrackers(seed.trackers);
    setGeofenceLogs(seed.geofenceLogs);
    setCustomPins(seed.customPins);
    setEg01gConfig(DEFAULT_EG01G_CONFIG);
    pushToast('已重設全部本機資料至出廠標準規模種子集', 'protocol');
  }, [seed, pushToast]);

  const value: PlatformContextValue = {
    route,
    setRoute,
    companyFilter,
    setCompanyFilter,
    theme,
    setTheme,
    gridOn,
    setGridOn,
    railPinned,
    setRailPinned,
    currentOperator,
    setCurrentOperatorId,
    hydrated,
    sites,
    machineTypes,
    machineTypeMap,
    machines,
    engines,
    auxiliaryAssets,
    certificates,
    drawings,
    maintenanceRecords,
    meterLogs,
    staff,
    bulletins,
    weather,
    weatherLoading,
    trackers,
    geofenceLogs,
    customPins,
    eg01gConfig,
    intent,
    clearIntent,
    navigateToMachineDetail,
    navigateToMapMachine,
    navigateToNewWorkOrder,
    navigateToMeterPunch,
    refreshWeather,
    addBulletin,
    deleteBulletin,
    addMachineType,
    updateMachineType,
    deleteMachineType,
    addMachine,
    updateMachine,
    deleteMachine,
    addMachinePhotos,
    deleteMachinePhoto,
    setMachineCoverPhoto,
    toggleMachineRepairStatus,
    mountEngine,
    dismountEngine,
    updateEngine,
    updateEngineStatus,
    addEnginePhotos,
    deleteEnginePhoto,
    setEngineCoverPhoto,
    addSiteGeofence,
    updateSiteGeofence,
    deleteSiteGeofence,
    addCustomPin,
    updateCustomPin,
    deleteCustomPin,
    setEg01gConfig,
    updateTrackerTelemetry,
    addGeofenceLog,
    exportMapBackupJson,
    importMapBackupJson,
    saveMaintenanceRecord,
    resumeMaintenanceRecord,
    reviewMaintenanceRecord,
    recordMeterReadings,
    saveCertificate,
    deleteCertificate,
    addTechnicalDrawing,
    deleteTechnicalDrawing,
    saveStaffMember,
    toggleStaffAccountActive,
    resetAllData,
    previewDrawing,
    setPreviewDrawing,
    pushToast,
    toasts,
    dismissToast,
  };

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
};

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
