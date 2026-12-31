import { MACHINE_CATALOG, formatMachineCode, splitBrandAndModel } from './machineCatalog';
import type {
  AuxiliaryAsset,
  CertificateRecord,
  CompanyName,
  CustomSiteMarker,
  EngineAsset,
  GeofenceEventLog,
  HkoWeatherState,
  MachineAsset,
  MaintenanceRecord,
  MeterReadingLog,
  NewsBulletin,
  SiteLocation,
  StaffMember,
  StaffRole,
  TechnicalDrawing,
  TrackerTelemetry,
} from '../types/domain';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function makeRectPolygon(lat: number, lng: number, dLat = 0.0022, dLng = 0.0028): [number, number][] {
  return [
    [Number((lat + dLat).toFixed(6)), Number((lng - dLng).toFixed(6))],
    [Number((lat + dLat * 0.9).toFixed(6)), Number((lng + dLng).toFixed(6))],
    [Number((lat - dLat).toFixed(6)), Number((lng + dLng * 0.85).toFixed(6))],
    [Number((lat - dLat * 0.85).toFixed(6)), Number((lng - dLng * 1.05).toFixed(6))],
  ];
}

export const INITIAL_SITES: SiteLocation[] = [
  { id: 'site-1', code: 'P4001', name: '啟德發展區 4C 區住宅地基工程', shortName: '啟德 4C', district: '九龍', company: '建榮', lat: 22.3135, lng: 114.2055, polygon: makeRectPolygon(22.3135, 114.2055), color: '#fffa00' },
  { id: 'site-2', code: 'P4002', name: '北部都會區古洞北第 24 區樁基項目', shortName: '古洞北 24區', district: '新界東', company: '建榮', lat: 22.5122, lng: 114.1045, polygon: makeRectPolygon(22.5122, 114.1045), color: '#fffa00' },
  { id: 'site-3', code: 'P4003', name: '西九龍高鐵站上蓋商業地基', shortName: '西九龍上蓋', district: '九龍', company: '鑽達', lat: 22.3036, lng: 114.1652, polygon: makeRectPolygon(22.3036, 114.1652), color: '#d95b00' },
  { id: 'site-4', code: 'P4004', name: '東涌東填海區公營房屋大口徑樁', shortName: '東涌東', district: '大嶼山及機場', company: '建榮', lat: 22.2974, lng: 113.9522, polygon: makeRectPolygon(22.2974, 113.9522), color: '#fffa00' },
  { id: 'site-5', code: 'P4005', name: '香港國際機場三跑道支援設施', shortName: '機場三跑', district: '大嶼山及機場', company: '永峰', lat: 22.3182, lng: 113.9245, polygon: makeRectPolygon(22.3182, 113.9245), color: '#0082a8' },
  { id: 'site-6', code: 'P4006', name: '黃竹坑站上蓋五期地基工程', shortName: '黃竹坑五期', district: '港島', company: '建榮', lat: 22.2484, lng: 114.1682, polygon: makeRectPolygon(22.2484, 114.1682), color: '#fffa00' },
  { id: 'site-7', code: 'P4007', name: '將軍澳 137 區海堤及樁基前期', shortName: '將軍澳 137', district: '新界東', company: '鑽達', lat: 22.2755, lng: 114.2742, polygon: makeRectPolygon(22.2755, 114.2742), color: '#d95b00' },
  { id: 'site-8', code: 'P4008', name: '錦上路站第二期潛孔錘樁工程', shortName: '錦上路二期', district: '新界西', company: '鑽達', lat: 22.4348, lng: 114.0635, polygon: makeRectPolygon(22.4348, 114.0635), color: '#d95b00' },
  { id: 'site-9', code: 'YD01', name: '屯門藍地機械部總廠及倉務中心', shortName: '藍地總廠', district: '新界西', company: '建榮', lat: 22.4196, lng: 113.9845, polygon: makeRectPolygon(22.4196, 113.9845, 0.0028, 0.0036), color: '#00ffa2' },
  { id: 'site-10', code: 'P4010', name: '洪水橋／厦村新發展區地盤 B', shortName: '洪水橋 B', district: '新界西', company: '永峰', lat: 22.4362, lng: 113.9985, polygon: makeRectPolygon(22.4362, 113.9985), color: '#0082a8' },
  { id: 'site-11', code: 'P4011', name: '觀塘安達臣道石礦場探土項目', shortName: '安達臣道', district: '九龍', company: '永峰', lat: 22.3238, lng: 114.2368, polygon: makeRectPolygon(22.3238, 114.2368), color: '#0082a8' },
  { id: 'site-12', code: 'P4012', name: '紅磡灣海濱商業地塊鑽孔樁', shortName: '紅磡灣', district: '九龍', company: '建榮', lat: 22.3012, lng: 114.1862, polygon: makeRectPolygon(22.3012, 114.1862), color: '#fffa00' },
  { id: 'site-13', code: 'P4013', name: '粉嶺北馬適路道路及地基工程', shortName: '粉嶺北', district: '新界東', company: '鑽達', lat: 22.5028, lng: 114.1462, polygon: makeRectPolygon(22.5028, 114.1462), color: '#d95b00' },
  { id: 'site-14', code: 'P4014', name: '落馬洲河套創科園一號地塊', shortName: '河套創科園', district: '新界東', company: '建榮', lat: 22.5152, lng: 114.0752, polygon: makeRectPolygon(22.5152, 114.0752), color: '#fffa00' },
  { id: 'site-15', code: 'P4015', name: '柴灣常安街公屋地基及探土', shortName: '柴灣常安街', district: '港島', company: '永峰', lat: 22.2665, lng: 114.2422, polygon: makeRectPolygon(22.2665, 114.2422), color: '#0082a8' },
  { id: 'site-16', code: 'P4016', name: '沙田小瀝源源順圍工廈重建', shortName: '小瀝源', district: '新界東', company: '鑽達', lat: 22.3822, lng: 114.2122, polygon: makeRectPolygon(22.3822, 114.2122), color: '#d95b00' },
  { id: 'site-17', code: 'P4017', name: '青衣九號貨櫃碼頭後勤地基', shortName: '青衣九號碼頭', district: '新界西', company: '建榮', lat: 22.3392, lng: 114.1112, polygon: makeRectPolygon(22.3392, 114.1112), color: '#fffa00' },
  { id: 'site-18', code: 'P4018', name: '元朗南發展區一期探土與預鑽', shortName: '元朗南', district: '新界西', company: '永峰', lat: 22.4265, lng: 114.0278, polygon: makeRectPolygon(22.4265, 114.0278), color: '#0082a8' },
];

export const FALLBACK_WEATHER: HkoWeatherState = {
  source: 'fallback',
  updatedAt: '2026-12-31 11:45',
  temperature: 21,
  humidity: 68,
  uvIndex: 5,
  generalSituation: '乾燥的東北季候風正影響廣東沿岸。本港今日大致天晴，下午部分時間多雲，吹和緩至清勁偏北風，離岸及高地間中吹強風，吊運及高空作業須留意陣風變化。',
  warnings: [
    {
      code: 'WFIRER',
      name: '紅色火災危險警告',
      actionNote: '地盤燒焊（KDW）、氣割及柴油機加油作業須嚴格執行防火監視與滅火筒備勤。',
      level: 'warn',
    },
    {
      code: 'WMSGNL',
      name: '強烈季候風信號（離岸強風）',
      actionNote: '履帶式吊機（CC）、服務吊機（SC）及高空工作台（AWP）操作前請複核風速儀讀數。',
      level: 'warn',
    },
  ],
  forecast: [
    { date: '01/01', week: '星期四', tempMin: 16, tempMax: 22, desc: '大致天晴', wind: '北風 4 級', rainProb: '10%' },
    { date: '01/02', week: '星期五', tempMin: 15, tempMax: 21, desc: '天晴乾燥', wind: '東北風 4-5 級', rainProb: '10%' },
    { date: '01/03', week: '星期六', tempMin: 17, tempMax: 22, desc: '部分時間有陽光', wind: '東風 3-4 級', rainProb: '20%' },
    { date: '01/04', week: '星期日', tempMin: 18, tempMax: 23, desc: '多雲有一兩陣微雨', wind: '東風 4 級', rainProb: '40%' },
  ],
};

export const INITIAL_BULLETINS: NewsBulletin[] = [
  {
    id: 'news-1',
    category: '安全警惕',
    priority: '緊急',
    date: '2026/12/31',
    title: '冬季季候風強陣風期間履帶吊機（CC）與高空工作台（AWP）風速停機標準重申',
    enTag: 'SAFETY ALERT // 01',
    enHead: 'CRANE WIND LIMIT',
    enSub: 'MANDATORY ANEMOMETER CHECK >= 13.8 M/S',
    summary: '所有地盤履帶式吊機及服務吊機在陣風達每小時 50 公里或以上時必須立即暫停吊運，主臂降至安全仰角。',
    content: '鑑於天文台發出強烈季候風信號，本部門重申建榮、鑽達及永峰轄下所有啟德、東涌東、機場三跑及將軍澳臨海地盤：吊運前必須記錄駕駛室風速計讀數；當持續風速達 13.8 m/s 或陣風超標時，須即時停止吊裝並將吊臂置於順風安全位置。高空工作台（AWP）嚴禁於強風環境下升舉作業。',
    author: '陳志雄（機械部總經理）',
    companies: ['建榮', '鑽達', '永峰'],
    accent: '#fffa00',
  },
  {
    id: 'news-2',
    category: '部門公告',
    priority: '重要',
    date: '2026/12/29',
    title: '2027 年第一季環保署 NRMM 標籤及勞工處 Form 3 起重機械年檢排期通知',
    enTag: 'COMPLIANCE // 02',
    enHead: 'Q1 STATUTORY AUDIT',
    enSub: 'FORM 1-5 & EPD NRMM / QPME RENEWAL',
    summary: '請各地盤機長核對未來 30 日內到期之 Form 3 及壓力容器證書，並於每週五前向藍地總廠預約 RPE 驗機。',
    content: '本部門已於「文件管理」模組更新 2027 年 1 月至 3 月到期之法定證書清單，共涉及 38 台大口徑鑽孔樁機械及 14 台潛孔錘動力站。請相關駐場技工提前檢查鋼纜、安全荷載指示器（SLI）及防漏油托盤，確保一次通過註冊專業工程師（RPE）檢驗。',
    author: '林嘉俊（高級機械工程師）',
    companies: ['建榮', '鑽達', '永峰'],
    accent: '#00ffa2',
  },
  {
    id: 'news-3',
    category: '安全警惕',
    priority: '重要',
    date: '2026/12/26',
    title: '高壓液壓油管爆裂預防：磨樁機動力站（OSP）與反循環動力站（RCDPP）接頭複檢指引',
    enTag: 'HYDRAULIC // 03',
    enHead: 'HOSE INTEGRITY',
    enSub: 'HIGH-PRESSURE SLEEVE & CLAMP CHECK',
    summary: '近期例行巡檢發現部分 OSP 高壓主油管外層鋼絲磨損，須全數加裝防爆保護套及防甩鋼絲繩。',
    content: '所有作業滿 1,500 機鐘之 OSP、RCDPP、HHPP 及 VHPP 液壓動力站，必須於本週保養時檢查 350 bar 主迴路油管扣壓接頭有否滲油或鼓包。維修前務必洩壓並掛上「上鎖掛牌（LOTO）」警示牌，嚴禁徒手觸摸疑似滲漏之高壓油柱。',
    author: '黃國強（維修主管）',
    companies: ['建榮', '鑽達'],
    accent: '#ff00f0',
  },
  {
    id: 'news-4',
    category: '部門公告',
    priority: '一般',
    date: '2026/12/22',
    title: 'BSJ HW-EG01G 實機 GPS 追蹤器第二批安裝完成並接入電子圍欄告警',
    enTag: 'TELEMETRY // 04',
    enHead: 'EG01G TRACKING',
    enSub: 'GEOFENCE & ANTI-TAMPER LIVE ROLLOUT',
    summary: '已完成 18 台主力履帶吊機、大型鑽機與儲能系統安裝 EG01G 追蹤模組，進出地盤自動記錄調運日誌。',
    content: '機械部已完成第二批 BSJ HW-EG01G 實機定位終端佈署，支援 flespi 雲端與自架 JT808 TCP 6688 雙模式接入。如現場人員需拆卸維修追蹤器支架，請預先通知調度室解除光感防拆警示，以免觸發異常警報。',
    author: '周家朗（設備調度主管）',
    companies: ['建榮', '鑽達', '永峰'],
    accent: '#00d4ff',
  },
  {
    id: 'news-5',
    category: '部門公告',
    priority: '一般',
    date: '2026/12/18',
    title: '藍地總廠備用引擎（CAT C15 / Cummins QSX15）翻新入庫及掛載預約流程',
    enTag: 'ENGINE BAY // 05',
    enHead: 'POWER UNIT POOL',
    enSub: 'REBUILT DIESEL ENGINES READY FOR SWAP',
    summary: '4 台大修完成之備用引擎已通過負載台試車並入庫待命，急需更換之項目組可透過「引擎管理」申請調撥。',
    content: '藍地總廠引擎車間已完成 4 台主力柴油引擎中大修，包括噴油嘴校準、渦輪增壓器更新及冷卻水道清洗。更換引擎時請於平台「引擎管理」執行拆卸回庫與新機掛載操作，確保日後宿主機械打卡機鐘時能自動同步累加引擎總時數。',
    author: '黃國強（維修主管）',
    companies: ['建榮', '鑽達', '永峰'],
    accent: '#fffa00',
  },
];

export const INITIAL_DRAWINGS: TechnicalDrawing[] = [
  { id: 'dwg-1', docCode: 'DWG-HYD-OSP320', title: 'Leffer VRM 3000 / OSP 磨樁機動力站主液壓油路圖', category: '油路圖', machineTypeCode: 'OSP', model: 'Leffer PP-320', version: 'Rev 4.2', updatedAt: '2026-11-18', fileType: 'svg-sample', sampleVariant: 'hydraulic', pages: 12, sizeLabel: '4.8 MB', relatedAssetCodes: ['OSP01', 'OSP02', 'OS01', 'OS02'] },
  { id: 'dwg-2', docCode: 'DWG-ELC-CC2500', title: 'Kobelco CKE2500G-2 履帶式吊機安全荷載及主控電路圖', category: '電路圖', machineTypeCode: 'CC', model: 'Kobelco CKE2500G-2', version: 'Rev 3.1', updatedAt: '2026-10-24', fileType: 'svg-sample', sampleVariant: 'electrical', pages: 28, sizeLabel: '7.2 MB', relatedAssetCodes: ['CC01', 'CC02', 'CC03', 'CC26'] },
  { id: 'dwg-3', docCode: 'CAT-RCD-PBA936', title: 'Wirth PBA 936 反循環鑽機原廠易損零件目錄（Parts Catalog）', category: '目錄', machineTypeCode: 'RCD', model: 'Wirth PBA 936', version: 'Ed. 2026', updatedAt: '2026-09-12', fileType: 'svg-sample', sampleVariant: 'catalog', pages: 164, sizeLabel: '18.5 MB', relatedAssetCodes: ['RCD01', 'RCD02', 'RCDPP01'] },
  { id: 'dwg-4', docCode: 'MAN-DTH-BG39', title: 'Bauer BG 39 大型履帶鑽機操作與定期保養說明書', category: '說明書', machineTypeCode: 'P', model: 'Bauer BG 39', version: 'Rev 5.0', updatedAt: '2026-12-02', fileType: 'svg-sample', sampleVariant: 'manual', pages: 210, sizeLabel: '22.1 MB', relatedAssetCodes: ['P01', 'P02', 'P03'] },
  { id: 'dwg-5', docCode: 'DWG-HYD-HHPP450', title: 'Junttan 15CCU 液壓打樁錘動力站蓄能器及比例閥油路圖', category: '油路圖', machineTypeCode: 'HHPP', model: 'Junttan 15CCU', version: 'Rev 2.8', updatedAt: '2026-11-04', fileType: 'svg-sample', sampleVariant: 'hydraulic', pages: 9, sizeLabel: '3.6 MB', relatedAssetCodes: ['HHPP01', 'HHPP02', 'HH01'] },
  { id: 'dwg-6', docCode: 'DWG-ELC-GE500', title: 'Denyo DCA-500SPK 柴油發電機自動穩壓 AVR 及保護電路圖', category: '電路圖', machineTypeCode: 'GE', model: 'Denyo DCA-500SPK', version: 'Rev 2.4', updatedAt: '2026-10-15', fileType: 'svg-sample', sampleVariant: 'electrical', pages: 14, sizeLabel: '5.1 MB', relatedAssetCodes: ['GE01', 'GE02', 'GE03'] },
  { id: 'dwg-7', docCode: 'CAT-SI-SD100', title: 'Tone TEL-100 立軸岩芯鑽機變速箱及給進機構零件目錄', category: '目錄', machineTypeCode: 'SD', model: 'Tone TEL-100', version: 'Rev 1.9', updatedAt: '2026-08-29', fileType: 'svg-sample', sampleVariant: 'catalog', pages: 86, sizeLabel: '9.4 MB', relatedAssetCodes: ['SD-01', 'SD-02', 'SD-03'] },
  { id: 'dwg-8', docCode: 'MAN-BP-AC1275', title: 'Atlas Copco XRXS 1275 高壓風機操作與安全閥維護說明書', category: '說明書', machineTypeCode: 'AC', model: 'Atlas Copco XRXS 1275', version: 'Rev 3.6', updatedAt: '2026-11-28', fileType: 'svg-sample', sampleVariant: 'manual', pages: 118, sizeLabel: '12.0 MB', relatedAssetCodes: ['AC01', 'AC02', 'AC03'] },
  { id: 'dwg-9', docCode: 'DWG-ELC-ES400', title: 'Ampd Enertainer 400 儲能系統高壓逆變及 BMS 控制電路圖', category: '電路圖', machineTypeCode: 'ES', model: 'Ampd Enertainer 400', version: 'Rev 1.5', updatedAt: '2026-12-10', fileType: 'svg-sample', sampleVariant: 'electrical', pages: 19, sizeLabel: '6.3 MB', relatedAssetCodes: ['ES01', 'ES02'] },
  { id: 'dwg-10', docCode: 'DWG-HYD-SL201', title: 'Giken Silent Piler F201 靜壓植樁機夾頭與主缸液壓油路圖', category: '油路圖', machineTypeCode: 'SL', model: 'Giken Silent Piler F201', version: 'Rev 3.0', updatedAt: '2026-11-09', fileType: 'svg-sample', sampleVariant: 'hydraulic', pages: 15, sizeLabel: '4.9 MB', relatedAssetCodes: ['SL01', 'SL02'] },
  { id: 'dwg-11', docCode: 'MAN-ENG-CATC15', title: 'Caterpillar C15 ACERT 工業柴油引擎大修扭矩與保養說明書', category: '說明書', machineTypeCode: 'ENGINE', model: 'CAT C15 ACERT', version: 'Rev 6.1', updatedAt: '2026-12-01', fileType: 'svg-sample', sampleVariant: 'manual', pages: 245, sizeLabel: '26.4 MB', relatedAssetCodes: ['ENG-001', 'ENG-002', 'ENG-003'] },
  { id: 'dwg-12', docCode: 'CAT-GEN-EVHL', title: 'Bobcat S7X 電動滑移裝載機驅動模組零件目錄', category: '目錄', machineTypeCode: 'EVHL', model: 'Bobcat S7X 電動版', version: 'Rev 1.2', updatedAt: '2026-11-22', fileType: 'svg-sample', sampleVariant: 'catalog', pages: 64, sizeLabel: '8.7 MB', relatedAssetCodes: ['EVHL01', 'EVHL02'] },
];

export interface SeedDataset {
  sites: SiteLocation[];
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
  trackers: TrackerTelemetry[];
  geofenceLogs: GeofenceEventLog[];
  customPins: CustomSiteMarker[];
}

function generateStaff(rng: () => number): StaffMember[] {
  const fixed: StaffMember[] = [
    { id: 'st-01', empNo: 'PM-001', name: '陳志雄', enName: 'Raymond Chan', title: '機械部總經理', team: '部門管理層', companyScope: '全部', role: '部門主管', managerId: null, phone: '9120 4401', email: 'raymond.chan@hkplant.hk', username: 'rchan', accountActive: true, certifications: ['RPE 註冊專業工程師', '平安卡'], siteAssigned: '藍地總廠' },
    { id: 'st-02', empNo: 'PM-002', name: '林嘉俊', enName: 'Kelvin Lam', title: '高級機械工程師', team: '技術及合規組', companyScope: '全部', role: '工程師', managerId: 'st-01', phone: '9120 4402', email: 'kelvin.lam@hkplant.hk', username: 'klam', accountActive: true, certifications: ['RPE 認可驗機協調', '密閉空間核准工人'], siteAssigned: '藍地總廠' },
    { id: 'st-03', empNo: 'PM-003', name: '黃國強', enName: 'Kwok Keung Wong', title: '維修主管（大機及液壓）', team: '大機維修組', companyScope: '全部', role: '維修主管', managerId: 'st-01', phone: '9120 4403', email: 'kk.wong@hkplant.hk', username: 'kkwong', accountActive: true, certifications: ['註冊電業工程人員 B 級', '起重機械維修督導'], siteAssigned: '藍地總廠' },
    { id: 'st-04', empNo: 'PM-004', name: '周家朗', enName: 'Alan Chow', title: '設備調度與物流主管', team: '調度及地盤支援組', companyScope: '全部', role: '維修主管', managerId: 'st-01', phone: '9120 4404', email: 'alan.chow@hkplant.hk', username: 'achow', accountActive: true, certifications: ['吊運訊號員導師', '重型貨車牌照'], siteAssigned: '啟德 4C' },
    { id: 'st-05', empNo: 'PM-005', name: '李偉明', enName: 'Simon Lee', title: '潛孔錘與探土維修主管', team: 'DTH / SI 維修組', companyScope: '鑽達', role: '維修主管', managerId: 'st-01', phone: '9120 4405', email: 'simon.lee@hkplant.hk', username: 'slee', accountActive: true, certifications: ['液壓系統高級技師', '平安卡'], siteAssigned: '錦上路二期' },
    { id: 'st-06', empNo: 'PM-006', name: '張美儀', enName: 'Mandy Cheung', title: '機械部高級行政主任', team: '行政及證書文控組', companyScope: '全部', role: '行政文員', managerId: 'st-01', phone: '9120 4406', email: 'mandy.cheung@hkplant.hk', username: 'mcheung', accountActive: true, certifications: ['ISO 9001 內審員', '安全督導員'], siteAssigned: '藍地總廠' },
    { id: 'st-07', empNo: 'PM-007', name: '何兆榮', enName: 'Tony Ho', title: '引擎車間科文', team: '引擎及動力站組', companyScope: '建榮', role: '前線技工', managerId: 'st-03', phone: '9120 4407', email: 'tony.ho@hkplant.hk', username: 'tho', accountActive: true, certifications: ['CAT 柴油引擎認證', '氣體焊接安全'], siteAssigned: '藍地總廠' },
    { id: 'st-08', empNo: 'PM-008', name: '吳達成', enName: 'Dickson Ng', title: '履帶吊機資深技工', team: '大機維修組', companyScope: '建榮', role: '前線技工', managerId: 'st-03', phone: '9120 4408', email: 'dickson.ng@hkplant.hk', username: 'dng', accountActive: true, certifications: ['履帶吊機檢修', '高空工作安全'], siteAssigned: '啟德 4C' },
    { id: 'st-09', empNo: 'PM-009', name: '曾耀輝', enName: 'Fai Tsang', title: '電機及發電機組科文', team: '電機及儲能組', companyScope: '全部', role: '前線技工', managerId: 'st-03', phone: '9120 4409', email: 'fai.tsang@hkplant.hk', username: 'ftsang', accountActive: true, certifications: ['註冊電工 A 級', '儲能高壓安全'], siteAssigned: '東涌東' },
    { id: 'st-10', empNo: 'PM-010', name: '鄭漢邦', enName: 'Bong Cheng', title: '探土機械資深技工', team: 'DTH / SI 維修組', companyScope: '永峰', role: '前線技工', managerId: 'st-05', phone: '9120 4410', email: 'bong.cheng@hkplant.hk', username: 'bcheng', accountActive: true, certifications: ['岩芯鑽機維修', '平安卡'], siteAssigned: '安達臣道' },
    { id: 'st-11', empNo: 'PM-011', name: '鄧啟文', enName: 'Man Tang', title: '機械工程師（法定驗機）', team: '技術及合規組', companyScope: '全部', role: '工程師', managerId: 'st-02', phone: '9120 4411', email: 'man.tang@hkplant.hk', username: 'mtang', accountActive: true, certifications: ['機械工程學士', 'NRMM 合規專員'], siteAssigned: '藍地總廠' },
    { id: 'st-12', empNo: 'PM-012', name: '郭家豪', enName: 'Ho Kwok', title: '地盤機隊巡檢組長', team: '調度及地盤支援組', companyScope: '建榮', role: '前線技工', managerId: 'st-04', phone: '9120 4412', email: 'ho.kwok@hkplant.hk', username: 'hkwok', accountActive: true, certifications: ['叉車操作牌', '平安卡'], siteAssigned: '古洞北 24區' },
  ];

  const surnames = ['陳', '李', '黃', '張', '林', '王', '吳', '劉', '蔡', '楊', '許', '鄭', '謝', '郭', '洪', '曾', '邱', '廖', '賴', '徐', '周', '葉', '蘇', '莊', '呂', '江', '何', '羅'];
  const givenNames = ['偉強', '志明', '家明', '國輝', '健華', '文傑', '永康', '俊賢', '耀宗', '啟賢', '浩然', '柏豪', '頌賢', '德華', '振邦', '建國', '明輝', '兆基', '學友', '嘉豪', '立仁', '子軒', '宇軒', '梓朗', '思敏', '詠詩', '凱欣', '雅婷'];
  const teams: { team: string; managerId: string; title: string; role: StaffRole; scope: CompanyName | '全部' }[] = [
    { team: '大機維修組', managerId: 'st-03', title: '重型機械技工', role: '前線技工', scope: '建榮' },
    { team: '引擎及動力站組', managerId: 'st-07', title: '柴油引擎技工', role: '前線技工', scope: '建榮' },
    { team: '電機及儲能組', managerId: 'st-09', title: '地盤電氣技工', role: '前線技工', scope: '全部' },
    { team: 'DTH / SI 維修組', managerId: 'st-05', title: '鑽機液壓技工', role: '前線技工', scope: '鑽達' },
    { team: 'DTH / SI 維修組', managerId: 'st-10', title: '探土外勤技工', role: '前線技工', scope: '永峰' },
    { team: '調度及地盤支援組', managerId: 'st-04', title: '設備巡檢及機鐘員', role: '前線技工', scope: '全部' },
    { team: '技術及合規組', managerId: 'st-02', title: '助理機械工程師', role: '工程師', scope: '全部' },
    { team: '行政及證書文控組', managerId: 'st-06', title: '機械部證書文員', role: '行政文員', scope: '全部' },
  ];
  const certPool = ['平安卡', '註冊電工 A 級', '氣體焊接證書', '高空工作台操作', '吊運訊號員', '密閉空間核准工人', '叉車牌照'];

  const list = [...fixed];
  for (let i = 13; i <= 56; i++) {
    const t = teams[(i - 13) % teams.length];
    const sn = surnames[Math.floor(rng() * surnames.length)];
    const gn = givenNames[Math.floor(rng() * givenNames.length)];
    const site = INITIAL_SITES[Math.floor(rng() * INITIAL_SITES.length)];
    list.push({
      id: `st-${String(i).padStart(2, '0')}`,
      empNo: `PM-${String(i).padStart(3, '0')}`,
      name: `${sn}${gn}`,
      enName: `Staff ${String(i).padStart(2, '0')}`,
      title: t.title,
      team: t.team,
      companyScope: t.scope,
      role: t.role,
      managerId: t.managerId,
      phone: `9${String(200 + i * 13).slice(0, 3)} ${String(1000 + i * 73).slice(0, 4)}`,
      email: `pm${String(i).padStart(3, '0')}@hkplant.hk`,
      username: `pm${String(i).padStart(3, '0')}`,
      accountActive: i !== 54,
      certifications: [certPool[0], certPool[1 + (i % (certPool.length - 1))]],
      siteAssigned: site.shortName,
    });
  }
  return list;
}

let cachedDataset: SeedDataset | null = null;

export function generateFullSeedDataset(): SeedDataset {
  if (cachedDataset) return cachedDataset;
  const rng = createRng(20261231);
  const companies: CompanyName[] = ['建榮', '鑽達', '永峰'];
  const staff = generateStaff(rng);

  // Target >= 620 machines distributed authentically across all 35 types
  const countsByTypeId: Record<string, number> = {
    'BP-AC': 38, 'BP-OS': 16, 'BP-CC': 42, 'BP-GE': 48, 'BP-RCD': 18,
    'BP-RCDPP': 18, 'BP-SC': 26, 'BP-OSP': 16, 'BP-EX': 34, 'BP-KDW': 28,
    'BP-AWP': 22, 'BP-HL': 18, 'BP-ES': 10,
    'DTH-TD': 26, 'DTH-P': 24, 'DTH-HH': 14, 'DTH-HHPP': 14, 'DTH-DTEX': 22,
    'DTH-PR': 14, 'DTH-VH': 14, 'DTH-VHPP': 14, 'DTH-SL': 8,
    'SI-SD': 28, 'SI-HDC': 10, 'SI-DAC': 18, 'SI-AFP': 12, 'SI-BP': 18,
    'SI-DG': 16, 'SI-GG': 14, 'SI-LED': 12, 'SI-LTM': 10, 'SI-HM': 10, 'SI-WP': 12,
    'GEN-EVHL': 10, 'GEN-EVEX': 10,
  };

  const machines: MachineAsset[] = [];
  const engines: EngineAsset[] = [];
  const engineBrands = [
    { brand: 'Caterpillar', model: 'C15 ACERT', kw: 403, tier: 'Stage V / NRMM 綠標' },
    { brand: 'Caterpillar', model: 'C9.3B', kw: 280, tier: 'Stage V / NRMM 綠標' },
    { brand: 'Cummins', model: 'QSX15-C535', kw: 399, tier: 'Tier 4F / NRMM 綠標' },
    { brand: 'Cummins', model: 'QSB6.7', kw: 194, tier: 'Stage V / NRMM 綠標' },
    { brand: 'Hino', model: 'J08E-TM', kw: 184, tier: 'NRMM 核准' },
    { brand: 'Isuzu', model: '6HK1X', kw: 212, tier: 'Stage IV / NRMM 綠標' },
    { brand: 'Deutz', model: 'TCD 6.1 L6', kw: 180, tier: 'Stage V / NRMM 綠標' },
    { brand: 'Yanmar', model: '4TNV98C', kw: 52, tier: 'Stage V / NRMM 綠標' },
  ];

  let engSeq = 1;
  const specSampleValues: Record<string, string[]> = {
    '額定風量': ['36.1 m³/min', '33.1 m³/min', '28.3 m³/min'],
    '工作壓力': ['25 bar', '21 bar', '10.3 bar'],
    '最大吊重': ['250 噸', '150 噸', '100 噸', '80 噸'],
    '主臂長度': ['61.0 m', '48.8 m', '42.0 m'],
    '額定輸出功率': ['500 kVA', '300 kVA', '220 kVA', '45 kVA'],
    '電壓 / 頻率': ['380V / 50Hz 三相', '400V / 50Hz 三相'],
    '最大鑽孔直徑': ['3,000 mm', '2,500 mm', '2,200 mm'],
    '最大套管直徑': ['3,000 mm', '2,500 mm', '2,000 mm'],
    '工作重量': ['36.5 噸', '21.8 噸', '19.5 噸', '2.7 噸'],
    '液壓系統流量': ['2 × 280 L/min', '2 × 240 L/min'],
    '最高工作油壓': ['350 bar', '320 bar'],
    '最大鑽探深度': ['180 m', '150 m', '120 m'],
  };

  for (const typeDef of MACHINE_CATALOG) {
    const count = countsByTypeId[typeDef.id] || 12;
    for (let seq = 1; seq <= count; seq++) {
      const code = formatMachineCode(typeDef, seq);
      const company: CompanyName =
        typeDef.category === 'BP'
          ? rng() < 0.62 ? '建榮' : rng() < 0.85 ? '鑽達' : '永峰'
          : typeDef.category === 'DTH'
            ? rng() < 0.58 ? '鑽達' : rng() < 0.84 ? '建榮' : '永峰'
            : typeDef.category === 'SI'
              ? rng() < 0.62 ? '永峰' : rng() < 0.82 ? '建榮' : '鑽達'
              : pick(rng, companies);

      const site = INITIAL_SITES[Math.floor(rng() * INITIAL_SITES.length)];
      const jitterLat = (rng() - 0.5) * 0.0024;
      const jitterLng = (rng() - 0.5) * 0.0028;
      const fullModel = typeDef.defaultModels[(seq - 1) % typeDef.defaultModels.length];
      const { brand, model } = splitBrandAndModel(fullModel);
      const year = 2017 + Math.floor(rng() * 10);
      const roll = rng();
      const status = roll < 0.84 ? '服役中' : roll < 0.96 ? '維修中' : '報廢';
      const compRoll = rng();
      const compliance = compRoll < 0.78 ? '合規' : compRoll < 0.92 ? '即將到期' : '已過期';
      const totalHours = typeDef.supportsMeter ? Math.round(650 + rng() * 11800) : 0;

      const specs: Record<string, string> = {};
      for (const k of typeDef.specKeys) {
        const pool = specSampleValues[k];
        specs[k] = pool ? pool[(seq + k.length) % pool.length] : `標準規格-${(seq % 4) + 1}`;
      }

      let mountedEngineId: string | null = null;
      let mountedEngineCode: string | null = null;

      if (typeDef.supportsEngine && status !== '報廢' && engSeq <= 156 && rng() < 0.42) {
        const eb = engineBrands[(engSeq - 1) % engineBrands.length];
        const eid = `eng-${String(engSeq).padStart(3, '0')}`;
        const ecode = `ENG-${String(engSeq).padStart(3, '0')}`;
        mountedEngineId = eid;
        mountedEngineCode = ecode;
        const eHours = Math.max(200, totalHours - Math.round(rng() * 900));
        engines.push({
          id: eid,
          code: ecode,
          brand: eb.brand,
          model: eb.model,
          serialNo: `${eb.brand.slice(0, 3).toUpperCase()}-${2020 + (engSeq % 6)}-${String(41000 + engSeq * 37)}`,
          powerKw: eb.kw,
          emissionTier: eb.tier,
          company,
          status: status === '維修中' ? '維修中' : '已掛載',
          hostMachineId: `m-${typeDef.id}-${seq}`,
          hostMachineCode: code,
          location: site.shortName,
          totalHours: eHours,
          lastSyncDate: '2026-12-30',
          specs: {
            '額定功率': `${eb.kw} kW`,
            '氣缸數 / 排量': eb.kw > 300 ? '直列 6 缸 / 15.2L' : eb.kw > 150 ? '直列 6 缸 / 7.8L' : '直列 4 缸 / 3.3L',
            '排放標準': eb.tier,
            '冷卻系統': '強制水冷＋渦輪中冷',
            '機油保養週期': '每 250 機鐘',
          },
          photos: [],
          history: [
            { id: `eh-${engSeq}-1`, date: '2026-06-14', action: '掛載', hostMachineCode: code, note: `由藍地總廠調撥掛載至 ${code}`, operator: '何兆榮' },
            { id: `eh-${engSeq}-2`, date: '2026-12-30', action: '同步機鐘', hostMachineCode: code, hoursAdded: 18, note: `宿主機械 ${code} 打卡自動同步`, operator: '郭家豪' },
          ],
        });
        engSeq += 1;
      }

      const linkedAssetCodes: string[] = [];
      if (typeDef.code === 'OS' && seq <= 6) {
        linkedAssetCodes.push(`OSP${String(seq).padStart(2, '0')}`, `GE${String(seq).padStart(2, '0')}`);
      } else if (typeDef.code === 'RCD' && seq <= 6) {
        linkedAssetCodes.push(`RCDPP${String(seq).padStart(2, '0')}`, `AC${String(seq).padStart(2, '0')}`);
      }

      machines.push({
        id: `m-${typeDef.id}-${seq}`,
        code,
        typeId: typeDef.id,
        typeCode: typeDef.displayCode,
        typeName: typeDef.name,
        model,
        brand,
        serialNo: `${typeDef.code}${year}${String(1000 + seq * 19)}`,
        year,
        company,
        category: typeDef.category,
        siteId: site.id,
        siteName: site.shortName,
        lat: Number((site.lat + jitterLat).toFixed(6)),
        lng: Number((site.lng + jitterLng).toFixed(6)),
        totalHours,
        lastGaugeReading: totalHours,
        supportsEngine: typeDef.supportsEngine,
        supportsMeter: typeDef.supportsMeter,
        mountedEngineId,
        mountedEngineCode,
        status,
        compliance,
        specs,
        photos: [],
        remarks: status === '維修中' ? '待更換高壓液壓油封及試壓驗收' : '正常運作，例行保養已核對',
        linkedAssetCodes,
      });
    }
  }

  // Add 30 extra standby / workshop engines so total >= 186 engines
  for (let k = 0; k < 30; k++) {
    const eb = engineBrands[(engSeq - 1) % engineBrands.length];
    const eid = `eng-${String(engSeq).padStart(3, '0')}`;
    const ecode = `ENG-${String(engSeq).padStart(3, '0')}`;
    const st = k < 24 ? '庫存待命' : '維修中';
    engines.push({
      id: eid,
      code: ecode,
      brand: eb.brand,
      model: eb.model,
      serialNo: `${eb.brand.slice(0, 3).toUpperCase()}-SB-${String(72000 + engSeq * 29)}`,
      powerKw: eb.kw,
      emissionTier: eb.tier,
      company: companies[k % 3],
      status: st,
      hostMachineId: null,
      hostMachineCode: null,
      location: '藍地總廠引擎倉',
      totalHours: Math.round(1200 + rng() * 6800),
      lastSyncDate: '2026-12-20',
      specs: {
        '額定功率': `${eb.kw} kW`,
        '氣缸數 / 排量': eb.kw > 300 ? '直列 6 缸 / 15.2L' : '直列 6 缸 / 7.8L',
        '排放標準': eb.tier,
        '入庫試車結果': st === '庫存待命' ? '滿載 4 小時合格' : '大修拆檢中',
      },
      photos: [],
      history: [
        { id: `eh-${engSeq}-sb`, date: '2026-12-12', action: '拆卸回庫', hostMachineCode: `GE${String((k % 12) + 1).padStart(2, '0')}`, note: '完成翻新保養，回庫待命', operator: '何兆榮' },
      ],
    });
    engSeq += 1;
  }

  // Generate 52 tool types / 1,360 site tools + 128 electrical appliances (backing Feature 7)
  const auxiliaryAssets: AuxiliaryAsset[] = [];
  const toolCategories = [
    '大口徑套管', '取土鑽斗', '嵌岩筒鑽', '潛孔衝擊器', '合金牙輪鑽頭', '泥漿除砂機', '潛水排污泵', '高壓清洗機',
    '液壓切筋機', '彎鋼筋機', '電動套絲機', '手提油壓剪', '風動鑿岩機', '風鎬', '風動注漿泵', '灌漿攪拌筒',
    '鋼纜吊索', '卸扣吊具', '電子吊磅', '測斜儀絞車', '聲測管壓接鉗', '液壓千斤頂', '油壓拉馬', '力矩扳手組',
    '氣割套裝', '等離子切割機', '磁座鑽床', '砂輪切割機', '震動棒', '平板夯', '立式打夯機', '路面切割機',
    '鋼板樁夾具', '鑽桿接頭', '岩芯箱組', '標準貫入試驗錘', '套管拔管夾', '防墜速差器', '手拉葫蘆', '電動絞盤',
    '柴油加注泵', '濾油機', '壓力測試泵', '超聲波測厚儀', '雷射水平儀', '通風抽氣扇', '照明燈塔', '臨時圍欄架',
    '安全籠吊籃', '油桶防漏托盤', '備用液壓油冷器', '泥漿比重計組',
  ];
  let toolSeq = 1;
  for (let cIdx = 0; cIdx < toolCategories.length; cIdx++) {
    const qty = cIdx < 16 ? 32 : 24; // total = 16*32 + 36*24 = 512 + 864 = 1,376 tools!
    for (let j = 1; j <= qty; j++) {
      auxiliaryAssets.push({
        id: `tool-${toolSeq}`,
        code: `TL-${String(cIdx + 1).padStart(2, '0')}-${String(j).padStart(3, '0')}`,
        kind: '地盤工具',
        categoryName: toolCategories[cIdx],
        name: `${toolCategories[cIdx]} #${j}`,
        model: `HK-SPEC-${100 + cIdx}`,
        company: companies[(toolSeq - 1) % 3],
        siteName: INITIAL_SITES[(toolSeq - 1) % INITIAL_SITES.length].shortName,
        status: toolSeq % 19 === 0 ? '維修中' : toolSeq % 5 === 0 ? '庫存待命' : '服役中',
      });
      toolSeq += 1;
    }
  }

  const elecCategories = ['地盤配電箱', '變壓器 (110V)', '工業抽濕機', '防爆照明燈', '配電總掣櫃', '電焊變壓機', '高壓電纜捲盤', '漏電保護總箱'];
  for (let e = 1; e <= 128; e++) {
    const cat = elecCategories[(e - 1) % elecCategories.length];
    auxiliaryAssets.push({
      id: `elec-${e}`,
      code: `EL-${String(e).padStart(4, '0')}`,
      kind: '電器',
      categoryName: cat,
      name: `${cat} ${e} 號`,
      model: `IP65-${(e % 3) + 1}00A`,
      company: companies[(e - 1) % 3],
      siteName: INITIAL_SITES[(e - 1) % INITIAL_SITES.length].shortName,
      status: e % 14 === 0 ? '維修中' : '服役中',
    });
  }

  // Generate 742 statutory & environmental certificates
  const certificates: CertificateRecord[] = [];
  const statutorySubTypes = [
    { subType: '勞工處 Form 3（起重機械週年檢驗）', issuer: '註冊專業工程師 (RPE)' },
    { subType: '勞工處 Form 1（吊重機錨固與穩定性）', issuer: '註冊專業工程師 (RPE)' },
    { subType: '勞工處 Form 5（每週檢驗紀錄冊）', issuer: '合資格人員 (CP)' },
    { subType: '壓力容器及儲氣缸檢驗證書', issuer: '勞工處認可鍋爐檢驗師' },
    { subType: '高空工作台及安全裝置檢驗證明', issuer: '註冊專業工程師 (RPE)' },
  ];
  const envSubTypes = [
    { subType: '環保署 NRMM 綠色核准標籤', issuer: '香港環境保護署 (EPD)' },
    { subType: '環保署 QPME 優質機動設備標籤', issuer: '香港環境保護署 (EPD)' },
    { subType: '環保署噪音標籤 (CNP / NEL)', issuer: '香港環境保護署 (EPD)' },
  ];

  const baseNow = new Date('2026-12-31T00:00:00+08:00').getTime();
  let certSeq = 1;
  for (let i = 0; i < machines.length && certSeq <= 742; i++) {
    const m = machines[i];
    const isStatutoryFirst = i % 2 === 0;
    const itemsToCreate = i < 118 ? 2 : 1; // 118*2 + 506*1 = 742 certs
    for (let k = 0; k < itemsToCreate && certSeq <= 742; k++) {
      const kind = (isStatutoryFirst ? k === 0 : k === 1) ? '法定證書' : '環保標籤';
      const meta = kind === '法定證書' ? statutorySubTypes[certSeq % statutorySubTypes.length] : envSubTypes[certSeq % envSubTypes.length];
      let offsetDays: number;
      if (m.compliance === '已過期' && k === 0) offsetDays = -Math.floor(3 + rng() * 42);
      else if (m.compliance === '即將到期' && k === 0) offsetDays = Math.floor(2 + rng() * 27);
      else offsetDays = Math.floor(35 + rng() * 320);

      const expDate = new Date(baseNow + offsetDays * 86400000);
      const issDate = new Date(expDate.getTime() - 365 * 86400000);
      certificates.push({
        id: `cert-${certSeq}`,
        certNo: kind === '法定證書' ? `HK-LD-${2026}-${String(certSeq).padStart(4, '0')}` : `EPD-${m.category}-${String(10000 + certSeq)}`,
        kind,
        subType: meta.subType,
        assetCode: m.code,
        assetName: `${m.typeName} (${m.model})`,
        company: m.company,
        category: m.category,
        issuer: meta.issuer,
        issueDate: issDate.toISOString().slice(0, 10),
        expiryDate: expDate.toISOString().slice(0, 10),
        remarks: offsetDays < 0 ? '已發催辦通知予地盤機長安排複檢' : offsetDays <= 30 ? '已預約下週 RPE / 環保署續證' : '文件齊備並已張貼於機身當眼處',
      });
      certSeq += 1;
    }
  }

  // Generate 5,620 maintenance records across 機械 / 引擎 / 地盤工具 / 電器
  const maintenanceRecords: MaintenanceRecord[] = [];
  const faultPool = [
    '主液壓油管接頭滲油及更換 O-Ring',
    '例行 250 機鐘更換機油、柴油格及風隔',
    '冷卻水箱散熱器清洗及節溫器更換',
    '履帶張緊油缸漏油補焊與油封更新',
    '安全荷載指示器 (SLI) 感應器校準',
    '主捲揚煞車來令片磨損更換與試重',
    '柴油噴油嘴積碳超聲波清洗及調壓',
    '電瓶組虧電更換及發電機皮帶張緊',
    '比例電磁閥線圈開路檢修及電路測試',
    '高壓儲氣缸安全閥校驗及排水閥更換',
  ];
  const partNames = [
    { partNo: 'HYD-HOSE-350', partName: '350 bar 四層鋼絲液壓油管', unit: '條' },
    { partNo: 'FLT-OIL-1R1808', partName: '原廠機油濾芯', unit: '個' },
    { partNo: 'FLT-FUEL-1R0749', partName: '柴油精濾芯', unit: '個' },
    { partNo: 'SEAL-KIT-OS30', partName: '主油缸防塵及油封修理包', unit: '套' },
    { partNo: 'ELC-SOL-24V', partName: '24V 液壓比例電磁閥', unit: '組' },
    { partNo: 'BRK-PAD-CC250', partName: '主捲揚制動摩擦片', unit: '副' },
  ];
  const techStaff = staff.filter((s) => s.role === '前線技工' || s.role === '維修主管');
  const supervisors = staff.filter((s) => s.role === '維修主管' || s.role === '部門主管');

  for (let i = 1; i <= 5620; i++) {
    const rTarget = rng();
    let targetType: MaintenanceRecord['targetType'] = '機械';
    let targetCode = '';
    let targetName = '';
    let company: CompanyName = '建榮';
    let siteName = '藍地總廠';

    if (rTarget < 0.72) {
      const m = machines[(i * 7) % machines.length];
      targetType = '機械';
      targetCode = m.code;
      targetName = `${m.typeName} · ${m.model}`;
      company = m.company;
      siteName = m.siteName;
    } else if (rTarget < 0.84) {
      const e = engines[(i * 3) % engines.length];
      targetType = '引擎';
      targetCode = e.code;
      targetName = `${e.brand} ${e.model}`;
      company = e.company;
      siteName = e.location;
    } else if (rTarget < 0.94) {
      const t = auxiliaryAssets[(i * 11) % 1300];
      targetType = '地盤工具';
      targetCode = t.code;
      targetName = t.name;
      company = t.company;
      siteName = t.siteName;
    } else {
      const el = auxiliaryAssets[1376 + (i % 128)];
      targetType = '電器';
      targetCode = el.code;
      targetName = el.name;
      company = el.company;
      siteName = el.siteName;
    }

    const daysAgo = Math.floor((i / 5620) * 540);
    const d = new Date(baseNow - daysAgo * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    const isOvernight = i % 9 === 0;
    const startH = isOvernight ? '21:00' : i % 3 === 0 ? '09:00' : '14:00';
    const nextD = new Date(d.getTime() + 86400000).toISOString().slice(0, 10);
    const startTime = `${dateStr}T${startH}`;
    const endTime = isOvernight ? `${nextD}T09:30` : i % 3 === 0 ? `${dateStr}T17:30` : `${dateStr}T20:30`;
    const regHrs = isOvernight ? 1.5 : i % 3 === 0 ? 8.5 : 4;
    const otHrs = isOvernight ? 11 : i % 3 === 0 ? 0 : 2.5;

    const status: MaintenanceRecord['status'] =
      i <= 6 ? '草稿' : i <= 24 ? '進行中' : i <= 68 ? '待審核' : i === 70 ? '退回補件' : '已審核';
    const t1 = techStaff[i % techStaff.length];
    const t2 = techStaff[(i + 5) % techStaff.length];
    const sup = supervisors[i % supervisors.length];
    const p1 = partNames[i % partNames.length];

    maintenanceRecords.push({
      id: `wo-${i}`,
      ticketNo: `WO-2026-${String(10000 - i).padStart(5, '0')}`,
      targetType,
      targetCode,
      targetName,
      company,
      siteName,
      faultSummary: faultPool[i % faultPool.length],
      workDescription: '現場隔離電源與液壓洩壓，拆換損耗元件後完成負載及壓力表試機，確認無滲漏及異響。',
      status,
      sessions: [
        {
          id: `ses-${i}-1`,
          startTime,
          endTime,
          regularHours: regHrs,
          overtimeHours: otHrs,
          note: isOvernight ? '緊急跨日夜間搶修並移交早更試機' : '標準檢修及保養作業',
        },
      ],
      totalRegularHours: regHrs,
      totalOvertimeHours: otHrs,
      technicianIds: t1.id === t2.id ? [t1.id] : [t1.id, t2.id],
      technicianNames: t1.id === t2.id ? [t1.name] : [t1.name, t2.name],
      parts: i % 2 === 0 ? [{ id: `pt-${i}-1`, partNo: p1.partNo, partName: p1.partName, qty: 1 + (i % 3), unit: p1.unit }] : [],
      createdBy: t1.name,
      createdAt: `${dateStr} ${startH}`,
      updatedAt: `${dateStr} 18:00`,
      reviewedBy: status === '已審核' || status === '退回補件' ? sup.name : undefined,
      reviewedAt: status === '已審核' || status === '退回補件' ? `${dateStr} 18:45` : undefined,
      reviewNote: status === '已審核' ? '工時拆算及更換零件核對無誤，准予結案。' : status === '退回補件' ? '請補充更換油管壓力測試數值。' : undefined,
    });
  }

  // Generate recent meter reading logs
  const meterLogs: MeterReadingLog[] = [];
  const meterMachines = machines.filter((m) => m.supportsMeter).slice(0, 80);
  for (let i = 0; i < 240; i++) {
    const m = meterMachines[i % meterMachines.length];
    const dayBack = Math.floor(i / 8);
    const dt = new Date(baseNow - dayBack * 86400000).toISOString().slice(0, 10);
    const delta = 8 + (i % 14);
    const newGauge = Math.max(delta, m.totalHours - dayBack * 9);
    const prevGauge = Math.max(0, newGauge - delta);
    meterLogs.push({
      id: `ml-${i + 1}`,
      date: dt,
      assetCode: m.code,
      assetName: `${m.typeName} (${m.model})`,
      company: m.company,
      siteName: m.siteName,
      prevGauge,
      newGauge,
      deltaHours: delta,
      totalHoursAfter: newGauge,
      isGaugeReplaced: i === 11,
      syncedEngineCode: m.mountedEngineCode || undefined,
      syncedEngineHoursAfter: m.mountedEngineCode ? Math.max(100, newGauge - 320) : undefined,
      recordedBy: staff[11].name,
      note: i === 11 ? '舊時計錶霧化更換新錶，已核對累加總機鐘' : '地盤例行抄錶',
    });
  }

  // Seed 4 BSJ HW-EG01G live simulation trackers bound to real machines
  const boundCodes = ['CC01', 'P01', 'SD-01', 'AC01'];
  const trackers: TrackerTelemetry[] = boundCodes.map((code, idx) => {
    const m = machines.find((x) => x.code === code) || machines[idx];
    const site = INITIAL_SITES.find((s) => s.id === m.siteId) || INITIAL_SITES[0];
    m.eg01gTrackerId = `8642900512000${idx + 1}`;
    return {
      deviceId: String(5904100 + idx),
      ident: `8642900512000${idx + 1}`,
      name: `EG01G-${String(idx + 1).padStart(2, '0')}`,
      boundMachineCode: m.code,
      lat: m.lat,
      lng: m.lng,
      speedKmh: idx === 1 ? 14 : 0,
      batteryPct: [92, 86, 74, 98][idx],
      tamperAlert: false,
      connected: true,
      lastUpdate: '2026-12-31 11:58:12',
      currentFenceName: `${site.code} ${site.shortName}`,
    };
  });

  const geofenceLogs: GeofenceEventLog[] = [
    { id: 'gl-1', timestamp: '2026-12-31 08:14:22', trackerName: 'EG01G-01', machineCode: 'CC01', event: '進入圍欄', fenceName: 'P4001 啟德 4C' },
    { id: 'gl-2', timestamp: '2026-12-31 09:40:05', trackerName: 'EG01G-02', machineCode: 'P01', event: '離開圍欄', fenceName: 'YD01 藍地總廠' },
    { id: 'gl-3', timestamp: '2026-12-31 10:25:48', trackerName: 'EG01G-02', machineCode: 'P01', event: '進入圍欄', fenceName: 'P4008 錦上路二期' },
  ];

  const customPins: CustomSiteMarker[] = [
    { id: 'cp-1', type: 'hq', label: '啟德 4C 機械部駐場室', note: '備有常用液壓接頭與 Form 5 紀錄簿', lat: 22.3141, lng: 114.2046 },
    { id: 'cp-2', type: 'workshop', label: '藍地總廠大機維修車間', note: '配備 30T 龍門吊及引擎負載試車台', lat: 22.4198, lng: 113.9841 },
    { id: 'cp-3', type: 'fuel', label: '東涌東臨時柴油缸區', note: '合資格防漏圍堰，供油時間 07:30-18:00', lat: 22.2979, lng: 113.9518 },
  ];

  cachedDataset = {
    sites: INITIAL_SITES,
    machines,
    engines,
    auxiliaryAssets,
    certificates,
    drawings: INITIAL_DRAWINGS,
    maintenanceRecords,
    meterLogs,
    staff,
    bulletins: INITIAL_BULLETINS,
    weather: FALLBACK_WEATHER,
    trackers,
    geofenceLogs,
    customPins,
  };
  return cachedDataset;
}
