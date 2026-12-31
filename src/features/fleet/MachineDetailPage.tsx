import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cog,
  Edit3,
  Eye,
  FileText,
  Gauge,
  ImagePlus,
  Link2,
  MapPin,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Unlink,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { CATEGORY_META } from '../../data/machineCatalog';
import { usePlatform } from '../../context/PlatformContext';
import { compressImageFileToDataUrl, safeArray } from '../../services/storage';
import type { AssetPhoto, MachineAsset } from '../../types/domain';
import { MachineBlueprintSvg } from '../../components/blueprints/MachineBlueprintSvg';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import { MachineFormModal } from './MachineFormModal';

interface Props {
  machine: MachineAsset;
  onBack: () => void;
  onNavigateEngine?: (engineId: string) => void;
}

type DetailTab = 'specs' | 'workorders' | 'docs' | 'photos';

interface PmTier {
  level: string;
  interval: number;
  title: string;
  items: string;
}

const PM_TIERS: PmTier[] = [
  { level: 'PM-A', interval: 250, title: '250 hr 一級例行保養', items: '更換引擎機油及機油格、檢查皮帶張力、空濾除塵、全車黃油潤滑' },
  { level: 'PM-B', interval: 500, title: '500 hr 二級濾芯保養', items: '更換柴油粗／細濾芯、油水分離器放水、檢查液壓油位及高壓油管接頭' },
  { level: 'PM-C', interval: 1000, title: '1,000 hr 三級液壓與冷卻', items: '更換液壓回油／先導濾芯、清洗散熱水箱、齒輪箱油檢驗、安全閥測試' },
  { level: 'PM-D', interval: 2000, title: '2,000 hr 四級深度保養', items: '全面更換液壓油、校驗氣門間隙、底盤履帶與迴轉支承磨耗量測' },
];

export const MachineDetailPage: React.FC<Props> = ({ machine, onBack, onNavigateEngine }) => {
  const {
    machineTypeMap,
    engines,
    maintenanceRecords,
    meterLogs,
    certificates,
    drawings,
    setPreviewDrawing,
    setRoute,
    addMachinePhotos,
    deleteMachinePhoto,
    setMachineCoverPhoto,
    mountEngine,
    dismountEngine,
    navigateToNewWorkOrder,
    navigateToMeterPunch,
    navigateToMapMachine,
    pushToast,
  } = usePlatform();

  const [activeTab, setActiveTab] = useState<DetailTab>('specs');
  const [hoverPoint, setHoverPoint] = useState<number | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [batchDate, setBatchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [batchNote, setBatchNote] = useState('');
  const [mountModalOpen, setMountModalOpen] = useState(false);
  const [selectedEngineId, setSelectedEngineId] = useState('');
  const [mountNote, setMountNote] = useState('');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);

  const photos = useMemo(() => safeArray<AssetPhoto>(machine.photos), [machine.photos]);
  const coverId = useMemo(
    () => photos.find((p) => p.isCover)?.id ?? photos[0]?.id ?? null,
    [photos]
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setPhotoIdx(0);
  }, [machine.id]);

  useEffect(() => {
    if (photoIdx >= photos.length && photos.length > 0) {
      setPhotoIdx(photos.length - 1);
    }
  }, [photos.length, photoIdx]);

  const standbyEngines = useMemo(
    () => engines.filter((e) => e.status === '庫存待命'),
    [engines]
  );

  const handlePhotoUpload = async (files: FileList | null, customDate?: string, customNote?: string) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const dateStr = customDate || new Date().toISOString().slice(0, 10);
      const added: AssetPhoto[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const dataUrl = await compressImageFileToDataUrl(f);
        added.push({
          id: `ph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          url: dataUrl,
          date: dateStr,
          note: customNote?.trim() || f.name,
          siteName: machine.siteName,
          isCover: photos.length === 0 && i === 0,
        });
      }
      addMachinePhotos(machine.id, added);
      setPhotoIdx(0);
      if (customNote !== undefined) setBatchNote('');
      pushToast(`已儲存 ${added.length} 張相片至本機資料庫，可左右切換或設為封面`, 'signal');
    } catch {
      pushToast('相片讀取失敗，請確認檔案格式為 JPG / PNG / WebP', 'danger');
    } finally {
      setUploading(false);
    }
  };

  const typeDef = machineTypeMap[machine.typeId];

  const mountedEngine = useMemo(
    () => (machine.mountedEngineId ? engines.find((e) => e.id === machine.mountedEngineId) || null : null),
    [machine.mountedEngineId, engines]
  );

  const machineMaint = useMemo(
    () => maintenanceRecords.filter((r) => r.targetCode === machine.code).slice(0, 12),
    [machine.code, maintenanceRecords]
  );

  const machineMeters = useMemo(
    () => meterLogs.filter((l) => l.assetCode === machine.code).slice(0, 10),
    [machine.code, meterLogs]
  );

  const machineCerts = useMemo(
    () => certificates.filter((c) => c.assetCode === machine.code),
    [machine.code, certificates]
  );

  const relatedDrawings = useMemo(
    () =>
      drawings.filter(
        (d) =>
          d.relatedAssetCodes.includes(machine.code) ||
          d.machineTypeCode === machine.typeCode ||
          (machine.typeCode === 'VH / VHPP' && d.machineTypeCode === 'VHPP')
      ),
    [machine.code, machine.typeCode, drawings]
  );

  const activePhoto = photos[photoIdx] ?? photos[0] ?? null;

  const trendSeries = [
    { label: '07月', hours: Math.max(100, machine.totalHours - 620), delta: 98 },
    { label: '08月', hours: Math.max(150, machine.totalHours - 510), delta: 110 },
    { label: '09月', hours: Math.max(200, machine.totalHours - 380), delta: 130 },
    { label: '10月', hours: Math.max(260, machine.totalHours - 240), delta: 140 },
    { label: '11月', hours: Math.max(310, machine.totalHours - 115), delta: 125 },
    { label: '12月', hours: machine.totalHours, delta: 115 },
  ];
  const minH = Math.min(...trendSeries.map((p) => p.hours)) - 80;
  const maxH = Math.max(...trendSeries.map((p) => p.hours)) + 80;
  const maxDelta = Math.max(...trendSeries.map((p) => p.delta)) + 30;

  const pmSuggestions = useMemo(() => {
    const hrs = machine.totalHours;
    return PM_TIERS.map((tier) => {
      const remainder = hrs % tier.interval;
      const remaining = remainder === 0 ? 0 : tier.interval - remainder;
      const pct = Math.min(100, Math.round((remainder / tier.interval) * 100));
      const nextAt = hrs + remaining;
      const urgency: 'due' | 'soon' | 'ok' =
        remaining <= 15 ? 'due' : remaining <= 60 ? 'soon' : 'ok';
      return { ...tier, remaining, pct, nextAt, urgency };
    });
  }, [machine.totalHours]);

  return (
    <div className="plt-stack">
      {/* 1. Native Endfield Page Header Banner */}
      <div className="plt-page-head" style={{ alignItems: 'flex-end' }}>
        <div className="plt-page-head__left" style={{ gap: 8 }}>
          <div>
            <button
              type="button"
              className="ef-btn ef-btn--light ef-btn--sm"
              style={{ minHeight: 30, padding: '0 12px 0 22px', fontSize: '0.76rem' }}
              onClick={onBack}
            >
              <ArrowLeft size={13} /> 返回機械總覽名冊
            </button>
          </div>

          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox">
                <span className="ef-section-title__arrow">↘</span>
              </span>
              <span className="ef-section-title__en">
                02 // MACHINE PROFILE · {machine.typeCode} · {machine.company}
              </span>
            </div>
            <div className="plt-row" style={{ gap: 12, alignItems: 'baseline' }}>
              <h1 className="ef-section-title__zh plt-detail-code ef-mono">{machine.code}</h1>
              <span className="plt-detail-model">
                {machine.typeName} · {machine.brand} {machine.model}
              </span>
              <span
                className={`ef-status ${
                  machine.status === '維修中'
                    ? 'ef-status--hazard'
                    : machine.status === '報廢'
                    ? 'ef-status--danger'
                    : ''
                }`}
              >
                <span className="ef-status__dot" />
                {machine.status}
              </span>
            </div>
          </div>

          <div className="plt-row" style={{ gap: 8, marginTop: 2 }}>
            <span className="plt-company-pill">{machine.company}</span>
            <span className={`plt-cat-tag plt-cat-tag--${machine.category}`}>
              {CATEGORY_META[machine.category].code} · {CATEGORY_META[machine.category].label}
            </span>
            <span className="plt-page-head__desc">
              地盤：<strong>{machine.siteName}</strong> · 序號：<span className="ef-mono">{machine.serialNo}</span> · 出廠：<span className="ef-mono">{machine.year}</span> · 累計機鐘：<strong className="ef-mono">{machine.supportsMeter ? `${machine.totalHours.toLocaleString()} hr` : '不設機鐘'}</strong>
            </span>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="plt-row">
          <button
            type="button"
            className="ef-btn ef-btn--light ef-btn--sm"
            onClick={() => setEditModalOpen(true)}
          >
            <Edit3 size={14} /> 編輯機械資料
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--tactical ef-btn--sm"
            onClick={() => navigateToNewWorkOrder('機械', machine.code)}
          >
            <Wrench size={14} /> 開立維修單
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--signal ef-btn--sm"
            disabled={!machine.supportsMeter}
            onClick={() => navigateToMeterPunch(machine.id)}
          >
            <Clock size={14} /> 機鐘打卡
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--light ef-btn--sm"
            onClick={() => navigateToMapMachine(machine.id)}
          >
            <MapPin size={14} /> 地圖定位
          </button>
        </div>
      </div>

      {/* 2. Two-Column Layout: Sticky Left Photo/Blueprint Rail + Right 4-Tab Workspace */}
      <div className="plt-detail-layout">
        {/* Left Sticky Column: Large Photo / Blueprint Preview + Multi-Photo Switcher */}
        <aside className="plt-detail-aside" aria-label="機械外觀相片預覽">
          <div className="ef-panel" style={{ padding: 16 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                void handlePhotoUpload(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="plt-photo-frame plt-photo-frame--lg">
              {activePhoto ? (
                <>
                  <img src={activePhoto.url} alt={`${machine.code} 外觀相片`} />
                  {activePhoto.id === coverId && (
                    <span className="plt-photo-badge">封面 PHOTO</span>
                  )}
                  <span className="plt-photo-counter ef-mono">
                    {photoIdx + 1} / {photos.length}
                  </span>
                </>
              ) : (
                <MachineBlueprintSvg
                  archetype={typeDef?.archetype || 'drill-rig'}
                  code={machine.code}
                  label={`${machine.typeName} 線稿藍圖`}
                />
              )}

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    className="ef-circle-btn plt-photo-nav plt-photo-nav--prev"
                    onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                    aria-label="上一張相片"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    className="ef-circle-btn plt-photo-nav plt-photo-nav--next"
                    onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                    aria-label="下一張相片"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Switcher Strip */}
            {photos.length > 0 && (
              <div className="plt-thumb-strip" role="list" aria-label="外觀相片縮圖切換">
                {photos.map((ph, idx) => {
                  const isViewing = idx === photoIdx;
                  const isCover = ph.id === coverId;
                  return (
                    <button
                      key={ph.id}
                      type="button"
                      className={`plt-thumb-btn ${isViewing ? 'is-active' : ''}`}
                      onClick={() => setPhotoIdx(idx)}
                      title={ph.note || `相片 ${idx + 1}`}
                    >
                      <img src={ph.url} alt={ph.note || machine.code} />
                      {isCover && (
                        <span className="plt-thumb-btn__star" aria-label="目前封面">
                          <Star size={10} fill="currentColor" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="plt-row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
              <div className="plt-row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="ef-btn ef-btn--light ef-btn--sm"
                  style={{ minHeight: 34, padding: '0 12px 0 22px', fontSize: '0.78rem' }}
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus size={14} /> {uploading ? '處理中…' : '上傳外觀相片'}
                </button>
                {activePhoto && activePhoto.id !== coverId && (
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    style={{ minHeight: 34, padding: '0 10px 0 20px', fontSize: '0.76rem' }}
                    onClick={() => setMachineCoverPhoto(machine.id, activePhoto.id)}
                  >
                    <Star size={13} /> 設為封面
                  </button>
                )}
              </div>
              <span className="ef-mono" style={{ fontSize: '0.76rem', color: 'var(--ef-ink-muted)' }}>
                {photos.length > 0 ? `${photoIdx + 1} / ${photos.length} 張` : '0 張相片'}
              </span>
            </div>
          </div>
        </aside>

        {/* Right 4-Tab Main Workspace */}
        <section className="plt-detail-main plt-stack" aria-label="機械詳細檔案分頁">
          <div className="ef-subtabs" role="tablist" aria-label="機械詳細檔案分頁">
            {(
              [
                ['specs', '01 規格與數據'],
                ['workorders', '02 機鐘及維修紀錄'],
                ['docs', '03 證書與圖紙'],
                ['photos', '04 現場圖片庫'],
              ] as [DetailTab, string][]
            ).map(([key, label], idx) => (
              <React.Fragment key={key}>
                {idx > 0 && <span className="ef-subtabs__divider" aria-hidden="true" />}
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  className={`ef-subtab ${activeTab === key ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(key)}
                >
                  <span className="ef-subtab__label">{label}</span>
                  <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
                </button>
              </React.Fragment>
            ))}
          </div>

          {/* TAB 01: 規格與數據 */}
          {activeTab === 'specs' && (
            <div className="plt-stack">
              {/* Split Spec Tables: Universal (Left) + Machine-Specific (Right) */}
              <div className="plt-meter-split">
                <div className="ef-panel" style={{ padding: 16 }}>
                  <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                    <strong>通用資產規格</strong>
                    <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                      GENERAL
                    </span>
                  </div>
                  <div className="ef-table-wrap">
                    <table className="ef-table ef-table--compact">
                      <thead>
                        <tr>
                          <th style={{ width: '42%' }}>通用項目</th>
                          <th className="is-highlight">資產資料</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>資產編號</td>
                          <td className="ef-mono" style={{ fontWeight: 700 }}>{machine.code}</td>
                        </tr>
                        <tr>
                          <td>機身序號</td>
                          <td className="ef-mono" style={{ fontWeight: 700 }}>{machine.serialNo}</td>
                        </tr>
                        <tr>
                          <td>廠商</td>
                          <td style={{ fontWeight: 600 }}>{machine.brand}</td>
                        </tr>
                        <tr>
                          <td>型號</td>
                          <td className="ef-mono" style={{ fontWeight: 700 }}>{machine.model}</td>
                        </tr>
                        <tr>
                          <td>所屬公司 / 地盤</td>
                          <td>{machine.company} · {machine.siteName}</td>
                        </tr>
                        <tr>
                          <td>出廠年份 / 機鐘</td>
                          <td className="ef-mono" style={{ fontWeight: 700 }}>
                            {machine.year} 年 · {machine.supportsMeter ? `${machine.totalHours.toLocaleString()} hr` : '不設機鐘'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="ef-panel" style={{ padding: 16 }}>
                  <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                    <strong>機種專屬規格（{machine.typeName}）</strong>
                    <div className="plt-row" style={{ gap: 8 }}>
                      <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                        SPEC // {machine.typeCode}
                      </span>
                      <button
                        type="button"
                        className="ef-btn ef-btn--ghost ef-btn--sm"
                        style={{ minHeight: 24, padding: '0 6px', fontSize: '0.72rem' }}
                        onClick={() => setEditModalOpen(true)}
                      >
                        <Edit3 size={12} /> 編輯
                      </button>
                    </div>
                  </div>
                  <div className="ef-table-wrap">
                    <table className="ef-table ef-table--compact">
                      <thead>
                        <tr>
                          <th style={{ width: '46%' }}>專屬規格項目</th>
                          <th className="is-highlight">實測 / 原廠參數</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(machine.specs).map(([k, v]) => (
                          <tr key={k}>
                            <td>{k}</td>
                            <td className="ef-mono" style={{ fontWeight: 700 }}>{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Power Engine Slot Status */}
              <div className="ef-panel" style={{ padding: 16 }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                  <strong className="plt-row" style={{ gap: 6 }}>
                    <Cog size={16} /> 動力引擎槽位狀態
                  </strong>
                  <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
                    {machine.supportsEngine ? 'ENGINE MOUNTABLE' : 'NO ENGINE SLOT'}
                  </span>
                </div>
                {!machine.supportsEngine ? (
                  <p className="ef-help" style={{ margin: 0 }}>
                    此機種（{machine.typeCode}）由配套動力站、電池儲能或外接電源驅動，不設獨立掛載引擎槽位。
                  </p>
                ) : mountedEngine ? (
                  <div className="plt-row" style={{ justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--ef-border-subtle)' }}>
                    <div>
                      <div className="ef-mono" style={{ fontWeight: 700 }}>
                        {mountedEngine.code} · {mountedEngine.brand} {mountedEngine.model}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--ef-ink-secondary)', marginTop: 3 }}>
                        額定功率 {mountedEngine.powerKw} kW · 累計引擎機鐘 <strong className="ef-mono">{mountedEngine.totalHours.toLocaleString()} hr</strong>（宿主打卡自動同步累加）
                      </div>
                    </div>
                    <div className="plt-row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="ef-btn ef-btn--light ef-btn--sm"
                        onClick={() => onNavigateEngine?.(mountedEngine.id)}
                      >
                        檢視引擎檔案
                      </button>
                      <button
                        type="button"
                        className="ef-btn ef-btn--danger ef-btn--sm"
                        onClick={() => dismountEngine(mountedEngine.id)}
                      >
                        <Unlink size={13} /> 拆卸回庫
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="plt-row" style={{ justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--ef-border-subtle)' }}>
                    <span style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
                      目前槽位空置（未掛載獨立追蹤引擎，可調撥庫存待命引擎 {standbyEngines.length} 台）
                    </span>
                    <button
                      type="button"
                      className="ef-btn ef-btn--signal ef-btn--sm"
                      disabled={standbyEngines.length === 0}
                      onClick={() => {
                        setSelectedEngineId(standbyEngines[0]?.id || '');
                        setMountNote('');
                        setMountModalOpen(true);
                      }}
                    >
                      <Link2 size={13} /> 掛載庫存引擎
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 02: 維修工單 */}
          {activeTab === 'workorders' && (
            <div className="plt-stack">
              {/* Side-by-side: Meter Trend Chart (Left) + Recent Meter Logs (Right) */}
              <div className="plt-meter-split">
                <div className="ef-chart-card" style={{ padding: 16 }}>
                  <div className="ef-chart-card__head" style={{ flexWrap: 'nowrap', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <h4 className="ef-chart-card__title" style={{ fontSize: '0.9rem' }}>機鐘打卡趨勢圖（近 6 個月）</h4>
                      <span className="ef-chart-card__meta">
                        {machine.supportsMeter ? `CURRENT ${machine.totalHours.toLocaleString()} HR` : '不設機鐘紀錄'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ef-btn ef-btn--light ef-btn--sm"
                      style={{ minHeight: 30, padding: '0 10px 0 20px', fontSize: '0.74rem', flexShrink: 0 }}
                      disabled={!machine.supportsMeter}
                      onClick={() => navigateToMeterPunch(machine.id)}
                    >
                      <Clock size={13} /> 機鐘打卡
                    </button>
                  </div>
                  {machine.supportsMeter ? (
                    <div className="ef-chart-stage">
                      <div className="plt-row" style={{ gap: 14, marginBottom: 4, fontSize: 'var(--ef-text-xs)', color: 'var(--ef-ink-secondary)' }}>
                        <span className="plt-row" style={{ gap: 5 }}>
                          <span style={{ width: 14, height: 2.5, background: 'var(--ef-chart-primary)', display: 'inline-block' }} />
                          累計機鐘 (hr)
                        </span>
                        <span className="plt-row" style={{ gap: 5 }}>
                          <span style={{ width: 14, height: 0, borderTop: '2px dashed var(--ef-protocol)', display: 'inline-block' }} />
                          月增量 (+hr)
                        </span>
                      </div>
                      <svg className="ef-chart-svg" viewBox="0 0 440 185" role="img" aria-label="機鐘累計趨勢折線圖">
                        {[0, 0.5, 1].map((f) => {
                          const y = 22 + (1 - f) * 120;
                          const val = Math.round(minH + f * (maxH - minH));
                          const dVal = Math.round(f * maxDelta);
                          return (
                            <g key={f}>
                              <line x1="52" y1={y} x2="392" y2={y} stroke="var(--ef-chart-grid)" strokeDasharray={f === 0 ? '' : '4 4'} />
                              <text x="46" y={y + 4} textAnchor="end" fill="var(--ef-ink-muted)" fontFamily="var(--ef-font-mono)" fontSize="10">{val}</text>
                              <text x="398" y={y + 4} textAnchor="start" fill="var(--ef-protocol)" fontFamily="var(--ef-font-mono)" fontSize="10">+{dVal}</text>
                            </g>
                          );
                        })}
                        {/* Monthly Delta Line (Right Axis) */}
                        <polyline
                          fill="none"
                          stroke="var(--ef-protocol)"
                          strokeWidth="2"
                          strokeDasharray="5 3"
                          points={trendSeries
                            .map((pt, idx) => {
                              const x = 66 + (idx / (trendSeries.length - 1)) * 312;
                              const y = 22 + (1 - pt.delta / maxDelta) * 120;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                        {/* Cumulative Total Hours Line (Left Axis) */}
                        <polyline
                          fill="none"
                          stroke="var(--ef-chart-primary)"
                          strokeWidth="2.4"
                          points={trendSeries
                            .map((pt, idx) => {
                              const x = 66 + (idx / (trendSeries.length - 1)) * 312;
                              const y = 22 + (1 - (pt.hours - minH) / (maxH - minH)) * 120;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                        {trendSeries.map((pt, idx) => {
                          const x = 66 + (idx / (trendSeries.length - 1)) * 312;
                          const yH = 22 + (1 - (pt.hours - minH) / (maxH - minH)) * 120;
                          const yD = 22 + (1 - pt.delta / maxDelta) * 120;
                          return (
                            <g key={pt.label} onMouseEnter={() => setHoverPoint(idx)} onMouseLeave={() => setHoverPoint(null)} style={{ cursor: 'pointer' }}>
                              <circle cx={x} cy={yD} r={hoverPoint === idx ? 5 : 3.5} fill="var(--ef-protocol)" stroke="var(--ef-bg-elevated)" strokeWidth="1.5" />
                              <circle cx={x} cy={yH} r={hoverPoint === idx ? 6 : 4.5} fill="var(--ef-signal)" stroke="var(--ef-chart-primary)" strokeWidth="2" />
                              <text x={x} y="166" textAnchor="middle" fill="var(--ef-ink-muted)" fontFamily="var(--ef-font-mono)" fontSize="10.5">{pt.label}</text>
                              {hoverPoint === idx && (
                                <text x={x} y={Math.min(yH, yD) - 10} textAnchor="middle" fill="var(--ef-ink-primary)" fontFamily="var(--ef-font-mono)" fontSize="10" fontWeight="700">
                                  {pt.hours.toLocaleString()}h (+{pt.delta}h)
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  ) : (
                    <p className="ef-help" style={{ margin: 0 }}>此機種不需記錄累計機鐘。</p>
                  )}
                </div>

                <div className="ef-panel" style={{ padding: 16 }}>
                  <strong style={{ display: 'block', marginBottom: 10 }}>近期機鐘打卡紀錄（{machineMeters.length} 筆）</strong>
                  {machineMeters.length === 0 ? (
                    <p className="ef-help" style={{ margin: 0 }}>暫無機鐘打卡紀錄。</p>
                  ) : (
                    <div className="ef-table-wrap">
                      <table className="ef-table ef-table--compact" style={{ fontSize: '0.78rem' }}>
                        <thead>
                          <tr>
                            <th style={{ padding: '7px 8px' }}>日期</th>
                            <th className="is-highlight" style={{ padding: '7px 8px' }}>讀數</th>
                            <th style={{ padding: '7px 8px' }}>增量</th>
                            <th style={{ padding: '7px 8px' }}>判定</th>
                            <th style={{ padding: '7px 8px' }}>抄錶員</th>
                          </tr>
                        </thead>
                        <tbody>
                          {machineMeters.map((m) => (
                            <tr key={m.id}>
                              <td className="ef-mono plt-nowrap" style={{ padding: '7px 8px' }}>{m.date}</td>
                              <td className="ef-mono plt-nowrap" style={{ padding: '7px 8px', fontWeight: 700 }} title={`上次讀數：${m.prevGauge}`}>
                                {m.newGauge}
                              </td>
                              <td className="ef-mono plt-nowrap" style={{ padding: '7px 8px' }}>+{m.deltaHours}h</td>
                              <td className="plt-nowrap" style={{ padding: '7px 8px' }}>
                                {m.isGaugeReplaced ? (
                                  <span className="ef-news-card__cat" style={{ background: 'var(--ef-signal)', color: '#191919' }}>換新錶</span>
                                ) : (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>正常</span>
                                )}
                              </td>
                              <td className="plt-nowrap" style={{ padding: '7px 8px' }}>{m.recordedBy}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Meter-Based Tiered Preventive Maintenance Recommendation Panel */}
              <div className="ef-panel" style={{ padding: 16 }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                  <strong className="plt-row" style={{ gap: 6 }}>
                    <Gauge size={16} /> 機鐘分級保養建議面板
                  </strong>
                  <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
                    {machine.supportsMeter
                      ? `BASE ${machine.totalHours.toLocaleString()} HR`
                      : 'MONTHLY INSPECTION'}
                  </span>
                </div>

                {machine.supportsMeter ? (
                  <div className="ef-table-wrap">
                    <table className="ef-table ef-table--compact">
                      <thead>
                        <tr>
                          <th>等級</th>
                          <th>保養週期與建議項目</th>
                          <th style={{ width: 150 }}>週期進度</th>
                          <th className="is-highlight">下次節點 / 狀態</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pmSuggestions.map((pm) => (
                          <tr key={pm.level}>
                            <td className="ef-mono plt-nowrap" style={{ fontWeight: 700 }}>{pm.level}</td>
                            <td>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{pm.title}</div>
                              <div style={{ fontSize: '0.76rem', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>
                                {pm.items}
                              </div>
                            </td>
                            <td>
                              <div className="plt-pm-bar" aria-hidden="true">
                                <div
                                  className="plt-pm-bar__fill"
                                  data-urgency={pm.urgency}
                                  style={{ width: `${pm.pct}%` }}
                                />
                              </div>
                              <div className="ef-mono" style={{ fontSize: '0.7rem', color: 'var(--ef-ink-muted)', marginTop: 4 }}>
                                {pm.pct}% · 下次 {pm.nextAt.toLocaleString()} hr
                              </div>
                            </td>
                            <td className="plt-nowrap">
                              <span
                                className={`plt-light ${
                                  pm.urgency === 'due'
                                    ? 'plt-light--expired'
                                    : pm.urgency === 'soon'
                                    ? 'plt-light--warn'
                                    : 'plt-light--ok'
                                }`}
                              >
                                <span className="plt-light__dot" />
                                {pm.remaining === 0 ? '已達門檻' : `尚餘 ${pm.remaining} hr`}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="plt-row" style={{ gap: 8, color: 'var(--ef-ink-secondary)', fontSize: 'var(--ef-text-sm)' }}>
                    <CheckCircle2 size={16} />
                    此機種不設累計機鐘，建議依每 30 日例行絕緣／結構與安全防護點檢表執行保養。
                  </div>
                )}
              </div>

              {/* Historical Maintenance Work Orders Table + Quick Create */}
              <div className="ef-panel" style={{ padding: 16 }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                  <strong>該機歷次維修工單清單（共 {machineMaint.length} 宗）</strong>
                  <button
                    type="button"
                    className="ef-btn ef-btn--tactical ef-btn--sm"
                    onClick={() => navigateToNewWorkOrder('機械', machine.code)}
                  >
                    <Plus size={14} /> 快速開單
                  </button>
                </div>

                {machineMaint.length === 0 ? (
                  <p className="ef-help" style={{ margin: 0 }}>此機械暫無歷史維修工單紀錄。</p>
                ) : (
                  <div className="ef-table-wrap">
                    <table className="ef-table ef-table--compact">
                      <thead>
                        <tr>
                          <th>工單編號</th>
                          <th>日期</th>
                          <th>故障及檢修摘要</th>
                          <th>參與技工</th>
                          <th>正班 / 加班</th>
                          <th className="is-highlight">狀態</th>
                        </tr>
                      </thead>
                      <tbody>
                        {machineMaint.map((r) => (
                          <tr key={r.id}>
                            <td className="ef-mono plt-nowrap" style={{ fontWeight: 700 }}>{r.ticketNo}</td>
                            <td className="ef-mono plt-nowrap">{r.createdAt}</td>
                            <td style={{ fontWeight: 600 }}>{r.faultSummary}</td>
                            <td>{r.technicianNames.join('、')}</td>
                            <td className="ef-mono plt-nowrap">{r.totalRegularHours}h / {r.totalOvertimeHours}h</td>
                            <td className="plt-nowrap">
                              <span className="ef-news-card__cat">{r.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 03: 證書與圖紙 */}
          {activeTab === 'docs' && (
            <div className="plt-stack">
              <div className="ef-panel" style={{ padding: 16 }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                  <strong className="plt-row" style={{ gap: 6 }}>
                    <ShieldCheck size={16} /> 法定及環保證書倒數（{machineCerts.length} 份）
                  </strong>
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    onClick={() => setRoute('documents')}
                  >
                    前往文件管理庫
                  </button>
                </div>
                {machineCerts.length === 0 ? (
                  <p className="ef-help" style={{ margin: 0 }}>目前尚無綁定法定／環保證書。</p>
                ) : (
                  <div className="ef-table-wrap">
                    <table className="ef-table ef-table--compact">
                      <thead>
                        <tr>
                          <th>大類</th>
                          <th>證書 / 標籤項目</th>
                          <th>證書編號</th>
                          <th>簽發機構</th>
                          <th>到期日期</th>
                          <th className="is-highlight">到期倒數</th>
                        </tr>
                      </thead>
                      <tbody>
                        {machineCerts.map((c) => {
                          const days = Math.round(
                            (new Date(c.expiryDate).getTime() - new Date('2026-12-31').getTime()) / 86400000
                          );
                          const cls =
                            days < 0 ? 'plt-light--expired' : days <= 30 ? 'plt-light--warn' : 'plt-light--ok';
                          return (
                            <tr key={c.id}>
                              <td className="plt-nowrap"><span className="ef-news-card__cat">{c.kind}</span></td>
                              <td style={{ fontWeight: 600 }}>{c.subType}</td>
                              <td className="ef-mono plt-nowrap">{c.certNo}</td>
                              <td>{c.issuer}</td>
                              <td className="ef-mono plt-nowrap">{c.expiryDate}</td>
                              <td className="plt-nowrap">
                                <span className={`plt-light ${cls}`}>
                                  <span className="plt-light__dot" />
                                  {days < 0 ? `已過期 ${Math.abs(days)} 日` : `剩餘 ${days} 日`}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="ef-panel" style={{ padding: 16 }}>
                <strong style={{ display: 'block', marginBottom: 12 }}>
                  關聯技術圖紙（目錄／說明書／油路圖／電路圖 · 高清在線預覽）
                </strong>
                <div className="ef-table-wrap">
                  <table className="ef-table ef-table--compact">
                    <thead>
                      <tr>
                        <th>類別</th>
                        <th>圖紙編號</th>
                        <th>文件標題</th>
                        <th className="is-highlight">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(relatedDrawings.length ? relatedDrawings : drawings.slice(0, 3)).map((dwg) => (
                        <tr key={dwg.id}>
                          <td className="plt-nowrap">
                            <span className="plt-row" style={{ gap: 5 }}>
                              <FileText size={13} />
                              <span className="ef-news-card__cat">{dwg.category}</span>
                            </span>
                          </td>
                          <td className="ef-mono plt-nowrap">{dwg.docCode}</td>
                          <td style={{ fontWeight: 600 }}>{dwg.title}</td>
                          <td className="plt-nowrap">
                            <button
                              type="button"
                              className="ef-btn ef-btn--tactical ef-btn--sm"
                              onClick={() => setPreviewDrawing(dwg)}
                            >
                              <Eye size={14} /> 在線預覽
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 04: 現場圖片庫 */}
          {activeTab === 'photos' && (
            <div className="plt-stack">
              <div className="ef-panel" style={{ padding: 16 }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                  <strong className="plt-row" style={{ gap: 6 }}>
                    <Camera size={16} /> 按拍攝日期與施工備註批次上傳檢修照片
                  </strong>
                  <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
                    JPG / PNG / WebP
                  </span>
                </div>
                <input
                  ref={batchFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    void handlePhotoUpload(e.target.files, batchDate, batchNote);
                    e.target.value = '';
                  }}
                />
                <div className="plt-grid-2" style={{ gap: 10 }}>
                  <div className="ef-field">
                    <label className="ef-label">拍攝日期</label>
                    <input
                      type="date"
                      className="ef-input ef-mono"
                      value={batchDate}
                      onChange={(e) => setBatchDate(e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label">施工 / 檢修備註</label>
                    <input
                      type="text"
                      className="ef-input"
                      value={batchNote}
                      onChange={(e) => setBatchNote(e.target.value)}
                      placeholder="例如：進場前檢驗、更換主油管後試機"
                    />
                  </div>
                </div>
                <div className="plt-row" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="ef-btn ef-btn--signal ef-btn--sm"
                    disabled={uploading}
                    onClick={() => batchFileInputRef.current?.click()}
                  >
                    <Upload size={14} /> {uploading ? '正在壓縮上傳…' : '選擇照片批次上傳'}
                  </button>
                </div>
              </div>

              {photos.length === 0 ? (
                <div className="ef-panel" style={{ textAlign: 'center', padding: 36 }}>
                  <p style={{ margin: 0, fontWeight: 600 }}>此機械尚未上傳現場實拍檢修照片</p>
                  <p className="ef-help" style={{ marginTop: 6 }}>
                    批次上傳後可按拍攝日期保存於本機資料庫，並點擊 <Star size={12} style={{ verticalAlign: '-1px' }} /> 切換左側外觀預覽封面。
                  </p>
                </div>
              ) : (
                <div className="plt-grid-3" style={{ gap: 12 }}>
                  {photos.map((ph, idx) => (
                    <div key={ph.id} className="ef-panel" style={{ padding: 10 }}>
                      <img src={ph.url} alt={ph.note || machine.code} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} />
                      <div className="plt-row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                        <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>{ph.date}</span>
                        <div className="plt-row" style={{ gap: 4 }}>
                          <button
                            type="button"
                            className="ef-btn ef-btn--ghost ef-btn--sm"
                            style={{ minHeight: 24, padding: '0 6px', fontSize: '0.72rem' }}
                            onClick={() => {
                              setMachineCoverPhoto(machine.id, ph.id);
                              setPhotoIdx(idx);
                            }}
                          >
                            <Star size={12} /> {ph.id === coverId ? '目前封面' : '設為封面'}
                          </button>
                          <button
                            type="button"
                            className="ef-btn ef-btn--ghost ef-btn--sm"
                            style={{ minHeight: 24, padding: '0 6px', fontSize: '0.72rem', color: 'var(--ef-danger)' }}
                            onClick={() => deleteMachinePhoto(machine.id, ph.id)}
                            aria-label="刪除相片"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      {ph.note && <div style={{ fontSize: '0.78rem', marginTop: 4 }}>{ph.note}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Mount Standby Engine Modal */}
      {mountModalOpen && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMountModalOpen(false);
          }}
        >
          <div className="ef-modal">
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ ENGINE SLOT // {machine.code} ]</div>
                <strong>掛載庫存待命引擎至 {machine.code}</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setMountModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="ef-field">
                <label className="ef-label">選擇藍地總廠庫存待命引擎</label>
                <EfFilterSelect
                  ariaLabel="選擇庫存待命引擎"
                  hideIcon
                  fullWidth
                  value={selectedEngineId || standbyEngines[0]?.id || ''}
                  onChange={setSelectedEngineId}
                  options={standbyEngines.map((e) => ({
                    value: e.id,
                    label: `${e.code} — ${e.brand} ${e.model} (${e.powerKw} kW)`,
                    meta: `${e.company} · ${e.totalHours.toLocaleString()} hr`,
                  }))}
                />
              </div>
              <div className="ef-field">
                <label className="ef-label">裝機紀錄備註</label>
                <input
                  className="ef-input"
                  value={mountNote}
                  onChange={(e) => setMountNote(e.target.value)}
                  placeholder="例如：於藍地總廠完成吊裝對中與空載試車"
                />
              </div>
            </div>
            <div className="ef-modal__footer">
              <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setMountModalOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--tactical ef-btn--sm"
                onClick={() => {
                  const targetEngId = selectedEngineId || standbyEngines[0]?.id;
                  if (targetEngId && mountEngine(targetEngId, machine.id, mountNote)) {
                    setMountModalOpen(false);
                  }
                }}
              >
                確認掛載上機
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Machine Modal */}
      <MachineFormModal
        open={editModalOpen}
        machine={machine}
        onClose={() => setEditModalOpen(false)}
        onDeleted={() => onBack()}
      />
    </div>
  );
};
