export type CompanyName = '建榮' | '鑽達' | '永峰';
export type CompanyFilter = '全部' | CompanyName;

export type EngineeringCategory = 'BP' | 'DTH' | 'SI' | 'General';

export type MachineStatus = '服役中' | '維修中' | '報廢';
export type EngineStatus = '庫存待命' | '已掛載' | '維修中' | '報廢';
export type ComplianceLevel = '合規' | '即將到期' | '已過期';

export type NavRoute =
  | 'news'
  | 'fleet'
  | 'engines'
  | 'tools'
  | 'electrical'
  | 'map'
  | 'warehouse'
  | 'maintenance'
  | 'documents'
  | 'organization'
  | 'staff';

export type BlueprintArchetype =
  | 'crane'
  | 'drill-rig'
  | 'compressor'
  | 'generator'
  | 'excavator'
  | 'hammer'
  | 'powerpack'
  | 'loader'
  | 'si-drill'
  | 'pump'
  | 'engine'
  | 'ess';

export interface MachineTypeDef {
  id: string;
  code: string;
  displayCode: string;
  name: string;
  category: EngineeringCategory;
  usesHyphen: boolean;
  supportsEngine: boolean;
  supportsMeter: boolean;
  archetype: BlueprintArchetype;
  defaultModels: string[];
  specKeys: string[];
}

export interface AssetPhoto {
  id: string;
  url: string;
  date: string;
  note: string;
  isCover?: boolean;
  siteName?: string;
}

export interface MachineAsset {
  id: string;
  code: string;
  typeId: string;
  typeCode: string;
  typeName: string;
  model: string;
  brand: string;
  serialNo: string;
  year: number;
  company: CompanyName;
  category: EngineeringCategory;
  siteId: string;
  siteName: string;
  lat: number;
  lng: number;
  totalHours: number;
  lastGaugeReading: number;
  supportsEngine: boolean;
  supportsMeter: boolean;
  mountedEngineId: string | null;
  mountedEngineCode: string | null;
  status: MachineStatus;
  compliance: ComplianceLevel;
  specs: Record<string, string>;
  photos: AssetPhoto[];
  remarks: string;
  linkedAssetCodes?: string[];
  eg01gTrackerId?: string;
}

export interface EngineMountHistory {
  id: string;
  date: string;
  action: '掛載' | '拆卸回庫' | '同步機鐘';
  hostMachineCode?: string;
  hoursAdded?: number;
  note: string;
  operator: string;
}

export interface EngineAsset {
  id: string;
  code: string;
  brand: string;
  model: string;
  serialNo: string;
  powerKw: number;
  emissionTier: string;
  company: CompanyName;
  status: EngineStatus;
  hostMachineId: string | null;
  hostMachineCode: string | null;
  location: string;
  totalHours: number;
  lastSyncDate: string;
  specs: Record<string, string>;
  photos: AssetPhoto[];
  history: EngineMountHistory[];
}

export interface AuxiliaryAsset {
  id: string;
  code: string;
  kind: '地盤工具' | '電器';
  categoryName: string;
  name: string;
  model: string;
  company: CompanyName;
  siteName: string;
  status: '服役中' | '維修中' | '庫存待命';
}

export type CertKind = '法定證書' | '環保標籤';

export interface CertificateRecord {
  id: string;
  certNo: string;
  kind: CertKind;
  subType: string;
  assetCode: string;
  assetName: string;
  company: CompanyName;
  category: EngineeringCategory;
  issuer: string;
  issueDate: string;
  expiryDate: string;
  remarks?: string;
}

export type DrawingCategory = '目錄' | '說明書' | '油路圖' | '電路圖';

export interface TechnicalDrawing {
  id: string;
  docCode: string;
  title: string;
  category: DrawingCategory;
  machineTypeCode: string;
  model: string;
  version: string;
  updatedAt: string;
  fileType: 'svg-sample' | 'pdf' | 'image';
  fileUrl?: string;
  sampleVariant?: 'hydraulic' | 'electrical' | 'catalog' | 'manual';
  pages: number;
  sizeLabel: string;
  relatedAssetCodes: string[];
}

export type MaintenanceTargetType = '機械' | '引擎' | '地盤工具' | '電器';
export type MaintenanceStatus = '草稿' | '進行中' | '待審核' | '已審核' | '退回補件';

export interface MaintenanceSession {
  id: string;
  startTime: string; // ISO local yyyy-MM-ddTHH:mm
  endTime: string;
  regularHours: number;
  overtimeHours: number;
  note: string;
}

export interface ReplacedPart {
  id: string;
  partNo: string;
  partName: string;
  qty: number;
  unit: string;
  remark?: string;
}

export interface MaintenanceRecord {
  id: string;
  ticketNo: string;
  targetType: MaintenanceTargetType;
  targetCode: string;
  targetName: string;
  company: CompanyName;
  siteName: string;
  faultSummary: string;
  workDescription: string;
  status: MaintenanceStatus;
  sessions: MaintenanceSession[];
  totalRegularHours: number;
  totalOvertimeHours: number;
  technicianIds: string[];
  technicianNames: string[];
  parts: ReplacedPart[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface MeterReadingLog {
  id: string;
  date: string;
  assetCode: string;
  assetName: string;
  company: CompanyName;
  siteName: string;
  prevGauge: number;
  newGauge: number;
  deltaHours: number;
  totalHoursAfter: number;
  isGaugeReplaced: boolean;
  syncedEngineCode?: string;
  syncedEngineHoursAfter?: number;
  recordedBy: string;
  note?: string;
}

export interface SiteLocation {
  id: string;
  code: string;
  name: string;
  shortName: string;
  district: '港島' | '九龍' | '新界東' | '新界西' | '大嶼山及機場';
  company: CompanyName;
  lat: number;
  lng: number;
  polygon: [number, number][];
  color: string;
}

export type CustomPinType =
  | 'hq'
  | 'fuel'
  | 'workshop'
  | 'crane-pad'
  | 'gate'
  | 'power'
  | 'hazard'
  | 'material';

export interface CustomSiteMarker {
  id: string;
  type: CustomPinType;
  label: string;
  note: string;
  lat: number;
  lng: number;
}

export interface TrackerTelemetry {
  deviceId: string;
  ident: string;
  name: string;
  boundMachineCode: string;
  lat: number;
  lng: number;
  speedKmh: number;
  batteryPct: number;
  tamperAlert: boolean;
  connected: boolean;
  lastUpdate: string;
  currentFenceName: string;
}

export interface GeofenceEventLog {
  id: string;
  timestamp: string;
  trackerName: string;
  machineCode: string;
  event: '進入圍欄' | '離開圍欄' | '光感防拆觸發' | '防拆解除';
  fenceName: string;
}

export interface NewsBulletin {
  id: string;
  category: '部門公告' | '安全警惕';
  priority: '一般' | '重要' | '緊急';
  date: string;
  title: string;
  enTag: string;
  enHead: string;
  enSub: string;
  summary: string;
  content: string;
  author: string;
  companies: CompanyName[];
  accent: string;
}

export interface WeatherForecastDay {
  date: string;
  week: string;
  tempMin: number;
  tempMax: number;
  desc: string;
  wind: string;
  rainProb: string;
}

export interface HkoWeatherState {
  source: 'hko-live' | 'fallback';
  updatedAt: string;
  temperature: number;
  humidity: number;
  uvIndex: number;
  generalSituation: string;
  warnings: { code: string; name: string; actionNote: string; level: 'warn' | 'danger' }[];
  forecast: WeatherForecastDay[];
}

export type StaffRole = '部門主管' | '維修主管' | '工程師' | '前線技工' | '行政文員';

export interface StaffMember {
  id: string;
  empNo: string;
  name: string;
  enName: string;
  title: string;
  team: string;
  companyScope: CompanyFilter;
  role: StaffRole;
  managerId: string | null;
  phone: string;
  email: string;
  username: string;
  accountActive: boolean;
  certifications: string[];
  siteAssigned: string;
}

export type Eg01gMode = 'simulation' | 'flespi' | 'jt808';

export interface Eg01gConfig {
  mode: Eg01gMode;
  flespiToken: string;
  flespiSelector: string;
  jt808WsUrl: string;
  boundMachineCode: string;
  tcpHost: string;
  tcpPort: string;
  apn: string;
  pollIntervalSec: number;
}
