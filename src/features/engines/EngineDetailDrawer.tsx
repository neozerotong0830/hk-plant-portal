import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Eye, FileText, ImagePlus, Link2, Star, Trash2, Unlink, Upload, Wrench, X } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { compressImageFileToDataUrl, safeArray } from '../../services/storage';
import type { AssetPhoto, EngineAsset } from '../../types/domain';
import { MachineBlueprintSvg } from '../../components/blueprints/MachineBlueprintSvg';

interface Props {
  engine: EngineAsset | null;
  onClose: () => void;
  onOpenMountModal: (engine: EngineAsset) => void;
}

type EngTab = 'specs' | 'logs' | 'docs' | 'photos';

export const EngineDetailDrawer: React.FC<Props> = ({ engine, onClose, onOpenMountModal }) => {
  const {
    maintenanceRecords,
    drawings,
    setPreviewDrawing,
    dismountEngine,
    addEnginePhotos,
    deleteEnginePhoto,
    setEngineCoverPhoto,
    navigateToNewWorkOrder,
    navigateToMachineDetail,
    pushToast,
  } = usePlatform();
  const [tab, setTab] = useState<EngTab>('specs');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [batchDate, setBatchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [batchNote, setBatchNote] = useState('');
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);

  const photos = useMemo(() => (engine ? safeArray<AssetPhoto>(engine.photos) : []), [engine]);
  const coverId = useMemo(() => photos.find((p) => p.isCover)?.id ?? photos[0]?.id ?? null, [photos]);

  useEffect(() => {
    setPhotoIdx(0);
  }, [engine?.id]);

  useEffect(() => {
    if (photoIdx >= photos.length && photos.length > 0) {
      setPhotoIdx(photos.length - 1);
    }
  }, [photos.length, photoIdx]);

  const engMaint = useMemo(
    () => (engine ? maintenanceRecords.filter((r) => r.targetCode === engine.code).slice(0, 10) : []),
    [engine, maintenanceRecords]
  );

  const engDrawings = useMemo(
    () => drawings.filter((d) => d.machineTypeCode === 'ENGINE' || d.category === '說明書').slice(0, 3),
    [drawings]
  );

  if (!engine) return null;

  const activePhoto = photos[photoIdx] ?? photos[0] ?? null;

  const handleUpload = async (files: FileList | null, customDate?: string, customNote?: string) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const dateStr = customDate || new Date().toISOString().slice(0, 10);
      const added: AssetPhoto[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const url = await compressImageFileToDataUrl(f);
        added.push({
          id: `eph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          url,
          date: dateStr,
          note: customNote?.trim() || f.name,
          isCover: photos.length === 0 && i === 0,
        });
      }
      addEnginePhotos(engine.id, added);
      setPhotoIdx(0);
      if (customNote !== undefined) setBatchNote('');
      pushToast(`已儲存 ${added.length} 張引擎相片並支援封面切換`, 'signal');
    } catch {
      pushToast('相片讀取失敗', 'danger');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="ef-drawer-backdrop is-open"
      role="dialog"
      aria-modal="true"
      aria-label={`${engine.code} 引擎詳情`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ef-drawer ef-drawer--wide">
        <div className="ef-chromabar" />
        <div className="ef-modal__header">
          <div>
            <div className="plt-row" style={{ gap: 8 }}>
              <span className="plt-cat-tag plt-cat-tag--engine">
                ENGINE
              </span>
              <strong className="ef-mono" style={{ fontSize: '1.1rem' }}>{engine.code}</strong>
              <span className="plt-company-pill">{engine.company}</span>
            </div>
            <div style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)', marginTop: 3 }}>
              {engine.brand} {engine.model} · 功率 {engine.powerKw} kW · {engine.location}
            </div>
          </div>
          <button type="button" className="ef-circle-btn" style={{ width: 36, height: 36 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Hero Preview */}
        <div className="plt-drawer-hero">
          <div>
            <input
              ref={heroInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="plt-photo-frame">
              {activePhoto ? (
                <>
                  <img src={activePhoto.url} alt={`${engine.code} 引擎相片`} />
                  {activePhoto.id === coverId && <span className="plt-photo-badge">封面 PHOTO</span>}
                  <span className="plt-photo-counter ef-mono">
                    {photoIdx + 1} / {photos.length}
                  </span>
                </>
              ) : (
                <MachineBlueprintSvg archetype="engine" code={engine.code} label={`${engine.brand} 引擎線稿`} />
              )}
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    className="ef-circle-btn plt-photo-nav plt-photo-nav--prev"
                    onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                    aria-label="上一張相片"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="ef-circle-btn plt-photo-nav plt-photo-nav--next"
                    onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                    aria-label="下一張相片"
                  >
                    <ChevronRight size={16} />
                  </button>
                </>
              )}
            </div>
            <div className="plt-row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
              <div className="plt-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="ef-btn ef-btn--light ef-btn--sm"
                  style={{ minHeight: 30, padding: '0 10px 0 22px', fontSize: '0.75rem' }}
                  disabled={uploading}
                  onClick={() => heroInputRef.current?.click()}
                >
                  <ImagePlus size={13} /> {uploading ? '處理中…' : '上傳引擎相片'}
                </button>
                {activePhoto && activePhoto.id !== coverId && (
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    style={{ minHeight: 30, padding: '0 8px 0 18px', fontSize: '0.74rem' }}
                    onClick={() => setEngineCoverPhoto(engine.id, activePhoto.id)}
                  >
                    <Star size={12} /> 設為封面
                  </button>
                )}
              </div>
              {photos.length > 0 && (
                <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                  {photos.length} 張
                </span>
              )}
            </div>
          </div>

          <div className="plt-stack" style={{ gap: 10 }}>
            <div className="plt-grid-2" style={{ gap: 8 }}>
              <div className="ef-kv">
                <span className="ef-kv__key">狀態</span>
                <span className="ef-kv__val">{engine.status}</span>
              </div>
              <div className="ef-kv ef-kv--yellow">
                <span className="ef-kv__key">累計機鐘</span>
                <span className="ef-kv__val ef-mono">{engine.totalHours.toLocaleString()} hr</span>
              </div>
              <div className="ef-kv">
                <span className="ef-kv__key">宿主機械</span>
                <span className="ef-kv__val ef-mono">
                  {engine.hostMachineId && engine.hostMachineCode ? (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}
                      onClick={() => {
                        onClose();
                        navigateToMachineDetail(engine.hostMachineId!);
                      }}
                    >
                      {engine.hostMachineCode}
                    </button>
                  ) : (
                    '未掛載（庫存）'
                  )}
                </span>
              </div>
              <div className="ef-kv">
                <span className="ef-kv__key">最後同步</span>
                <span className="ef-kv__val ef-mono">{engine.lastSyncDate}</span>
              </div>
            </div>

            <div className="plt-row">
              {engine.hostMachineCode ? (
                <button
                  type="button"
                  className="ef-btn ef-btn--danger ef-btn--sm"
                  onClick={() => dismountEngine(engine.id)}
                >
                  <Unlink size={14} /> 拆卸回庫
                </button>
              ) : (
                <button
                  type="button"
                  className="ef-btn ef-btn--signal ef-btn--sm"
                  onClick={() => onOpenMountModal(engine)}
                >
                  <Link2 size={14} /> 掛載至可裝引擎機械
                </button>
              )}
              <button
                type="button"
                className="ef-btn ef-btn--tactical ef-btn--sm"
                onClick={() => {
                  onClose();
                  navigateToNewWorkOrder('引擎', engine.code);
                }}
              >
                <Wrench size={14} /> 開立引擎維修單
              </button>
            </div>
          </div>
        </div>

        {/* 4 Tabs */}
        <div className="plt-drawer-tabs" role="tablist">
          {([
            ['specs', '基本與技術規格'],
            ['logs', '近期維修與機鐘紀錄'],
            ['docs', '關聯文件'],
            ['photos', '現場圖片庫'],
          ] as [EngTab, string][]).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`plt-drawer-tab ${tab === k ? 'is-active' : ''}`}
              onClick={() => setTab(k)}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="ef-modal__body plt-stack" style={{ flex: 1 }}>
          {tab === 'specs' && (
            <div className="ef-panel" style={{ padding: 14 }}>
              <strong style={{ display: 'block', marginBottom: 10 }}>引擎技術規格與序號檔案</strong>
              <div className="ef-table-wrap">
                <table className="ef-table ef-table--compact">
                  <thead>
                    <tr><th>規格項目</th><th className="is-highlight">參數值</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>引擎編號</td><td className="ef-mono" style={{ fontWeight: 700 }}>{engine.code}</td></tr>
                    <tr><td>原廠序號 (S/N)</td><td className="ef-mono">{engine.serialNo}</td></tr>
                    <tr><td>廠商</td><td style={{ fontWeight: 600 }}>{engine.brand}</td></tr>
                    <tr><td>型號</td><td className="ef-mono" style={{ fontWeight: 700 }}>{engine.model}</td></tr>
                    {Object.entries(engine.specs).map(([k, v]) => (
                      <tr key={k}><td>{k}</td><td className="ef-mono" style={{ fontWeight: 700 }}>{v}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'logs' && (
            <>
              <div>
                <strong style={{ display: 'block', marginBottom: 8 }}>掛載異動與宿主機鐘同步履歷</strong>
                <div className="plt-stack" style={{ gap: 8 }}>
                  {engine.history.map((h) => (
                    <div key={h.id} className="ef-panel" style={{ padding: '10px 12px' }}>
                      <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                        <span className="ef-news-card__cat">{h.action}</span>
                        <span className="ef-mono" style={{ fontSize: '0.76rem', color: 'var(--ef-ink-muted)' }}>{h.date} · {h.operator}</span>
                      </div>
                      <div style={{ marginTop: 4, fontSize: 'var(--ef-text-sm)' }}>
                        {h.note}
                        {h.hoursAdded ? <strong className="ef-mono" style={{ marginLeft: 8, color: 'var(--ef-nominal)' }}>+{h.hoursAdded} hr</strong> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <strong style={{ display: 'block', marginBottom: 8 }}>引擎維修紀錄（{engMaint.length} 筆）</strong>
                <div className="plt-stack" style={{ gap: 8 }}>
                  {engMaint.map((r) => (
                    <div key={r.id} className="ef-panel" style={{ padding: '10px 12px' }}>
                      <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                        <span className="ef-mono" style={{ fontWeight: 700, fontSize: '0.78rem' }}>
                          <Wrench size={12} style={{ marginRight: 4 }} />{r.ticketNo} · {r.createdAt}
                        </span>
                        <span className="ef-news-card__cat">{r.status}</span>
                      </div>
                      <div style={{ marginTop: 4, fontSize: '0.86rem', fontWeight: 600 }}>{r.faultSummary}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'docs' && (
            <div className="plt-stack" style={{ gap: 8 }}>
              {engDrawings.map((dwg) => (
                <div key={dwg.id} className="ef-panel plt-row" style={{ padding: 12, justifyContent: 'space-between' }}>
                  <div>
                    <div className="plt-row" style={{ gap: 6 }}>
                      <FileText size={14} />
                      <span className="ef-news-card__cat">{dwg.category}</span>
                      <span className="ef-mono" style={{ fontSize: '0.78rem' }}>{dwg.docCode}</span>
                    </div>
                    <div style={{ fontWeight: 600, marginTop: 4, fontSize: '0.88rem' }}>{dwg.title}</div>
                  </div>
                  <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={() => setPreviewDrawing(dwg)}>
                    <Eye size={14} /> 在線預覽
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'photos' && (
            <div className="plt-stack">
              <div className="ef-panel" style={{ padding: 14 }}>
                <input
                  ref={batchInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    void handleUpload(e.target.files, batchDate, batchNote);
                    e.target.value = '';
                  }}
                />
                <div className="plt-row" style={{ gap: 6, marginBottom: 10 }}>
                  <Camera size={16} />
                  <strong>按拍攝日期與備註批次上傳引擎拆檢相片</strong>
                </div>
                <div className="plt-grid-2" style={{ gap: 8 }}>
                  <div className="ef-field">
                    <label className="ef-label">拍攝日期</label>
                    <input type="date" className="ef-input ef-mono" value={batchDate} onChange={(e) => setBatchDate(e.target.value)} />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label">拆檢 / 裝機備註</label>
                    <input
                      type="text"
                      className="ef-input"
                      value={batchNote}
                      onChange={(e) => setBatchNote(e.target.value)}
                      placeholder="例如：校泵試車記錄、更換渦輪增壓器"
                    />
                  </div>
                </div>
                <div className="plt-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="ef-btn ef-btn--signal ef-btn--sm"
                    disabled={uploading}
                    onClick={() => batchInputRef.current?.click()}
                  >
                    <Upload size={14} /> {uploading ? '正在處理…' : '選擇照片批次上傳'}
                  </button>
                </div>
              </div>

              {photos.length === 0 ? (
                <div className="ef-panel" style={{ padding: 24, textAlign: 'center' }}>
                  <p className="ef-help" style={{ margin: 0 }}>此引擎尚未上傳現場實拍相片，上傳後可設為外觀封面。</p>
                </div>
              ) : (
                <div className="plt-grid-2" style={{ gap: 10 }}>
                  {photos.map((ph, idx) => (
                    <div key={ph.id} className="ef-panel" style={{ padding: 8 }}>
                      <img src={ph.url} alt={ph.note || engine.code} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} />
                      <div className="plt-row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                        <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>{ph.date}</span>
                        <div className="plt-row" style={{ gap: 4 }}>
                          <button
                            type="button"
                            className="ef-btn ef-btn--ghost ef-btn--sm"
                            style={{ minHeight: 24, padding: '0 6px', fontSize: '0.72rem' }}
                            onClick={() => {
                              setEngineCoverPhoto(engine.id, ph.id);
                              setPhotoIdx(idx);
                            }}
                          >
                            <Star size={12} /> {ph.id === coverId ? '目前封面' : '設為封面'}
                          </button>
                          <button
                            type="button"
                            className="ef-btn ef-btn--ghost ef-btn--sm"
                            style={{ minHeight: 24, padding: '0 6px', fontSize: '0.72rem', color: 'var(--ef-danger)' }}
                            onClick={() => deleteEnginePhoto(engine.id, ph.id)}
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
        </div>
      </div>
    </div>
  );
};
