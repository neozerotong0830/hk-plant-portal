import React, { useMemo, useRef, useState } from 'react';
import { Eye, FileBadge2, FileText, Plus, RefreshCw, Search, Trash2, Upload, X } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import { compressImageFileToDataUrl, readFileAsDataUrl } from '../../services/storage';
import type { CertKind, CertificateRecord, CompanyName, DrawingCategory, EngineeringCategory } from '../../types/domain';

const PAGE_SIZE = 18;

const CERT_SUBTYPE_PRESETS: Record<CertKind, string[]> = {
  法定證書: [
    '勞工處 Form 1 起重機測試及檢驗',
    '勞工處 Form 3 起重機每週檢驗紀錄',
    '勞工處 Form 5 吊具及安全負荷檢驗',
    '壓力容器檢驗證書 (Air Receiver)',
    'RPE 註冊專業工程師驗機證書',
    '高空工作台年度安全檢驗證書',
  ],
  環保標籤: [
    '環保署 NRMM 綠色核准標籤',
    '環保署 QPME 優質機動設備標籤',
    '環保署建築噪音許可及標籤 (NEL)',
  ],
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addOneYear(iso: string): string {
  const d = new Date(iso || todayIso());
  if (Number.isNaN(d.getTime())) return '2027-12-31';
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export const DocumentsModule: React.FC = () => {
  const {
    certificates,
    drawings,
    machines,
    companyFilter,
    setPreviewDrawing,
    saveCertificate,
    deleteCertificate,
    addTechnicalDrawing,
    deleteTechnicalDrawing,
    pushToast,
  } = usePlatform();

  const refNow = useMemo(() => new Date(`${todayIso()}T00:00:00+08:00`).getTime(), []);

  const [activeTab, setActiveTab] = useState<'certs' | 'drawings'>('certs');
  const [certKind, setCertKind] = useState<'全部' | CertKind>('全部');
  const [urgency, setUrgency] = useState<'全部' | '已過期' | '即將到期' | '正常'>('全部');
  const [certQuery, setCertQuery] = useState('');
  const [certPage, setCertPage] = useState(1);

  const [dwgCategory, setDwgCategory] = useState<'全部' | DrawingCategory>('全部');
  const [dwgQuery, setDwgQuery] = useState('');

  // Add / Renew Certificate Modal state
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [editingCertId, setEditingCertId] = useState<string | null>(null);
  const [formCertNo, setFormCertNo] = useState('');
  const [formKind, setFormKind] = useState<CertKind>('法定證書');
  const [formSubType, setFormSubType] = useState(CERT_SUBTYPE_PRESETS['法定證書'][0]);
  const [formAssetCode, setFormAssetCode] = useState('CC01');
  const [formIssuer, setFormIssuer] = useState('香港註冊專業工程師 (RPE)');
  const [formIssueDate, setFormIssueDate] = useState(todayIso());
  const [formExpiryDate, setFormExpiryDate] = useState(addOneYear(todayIso()));
  const [formRemarks, setFormRemarks] = useState('');

  // Upload Technical Drawing Modal state
  const [dwgModalOpen, setDwgModalOpen] = useState(false);
  const [dwgDocCode, setDwgDocCode] = useState('');
  const [dwgCatInput, setDwgCatInput] = useState<DrawingCategory>('油路圖');
  const [dwgTitle, setDwgTitle] = useState('');
  const [dwgTypeCode, setDwgTypeCode] = useState('CC');
  const [dwgModel, setDwgModel] = useState('');
  const [dwgVersion, setDwgVersion] = useState('Rev 2.0');
  const [dwgRelatedCodes, setDwgRelatedCodes] = useState('');
  const [dwgFileType, setDwgFileType] = useState<'svg-sample' | 'pdf' | 'image'>('svg-sample');
  const [dwgFileUrl, setDwgFileUrl] = useState<string | undefined>(undefined);
  const [dwgFileName, setDwgFileName] = useState('');
  const [dwgFileSize, setDwgFileSize] = useState('1.2 MB');
  const dwgFileRef = useRef<HTMLInputElement | null>(null);

  const openCreateCertModal = () => {
    setEditingCertId(null);
    setFormCertNo(`HKLD-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 8999))}`);
    setFormKind('法定證書');
    setFormSubType(CERT_SUBTYPE_PRESETS['法定證書'][0]);
    setFormAssetCode(machines[0]?.code || 'CC01');
    setFormIssuer('香港註冊專業工程師 (RPE)');
    const today = todayIso();
    setFormIssueDate(today);
    setFormExpiryDate(addOneYear(today));
    setFormRemarks('');
    setCertModalOpen(true);
  };

  const openRenewCertModal = (c: CertificateRecord) => {
    setEditingCertId(c.id);
    setFormCertNo(c.certNo);
    setFormKind(c.kind);
    setFormSubType(c.subType);
    setFormAssetCode(c.assetCode);
    setFormIssuer(c.issuer);
    const today = todayIso();
    setFormIssueDate(today);
    setFormExpiryDate(addOneYear(today));
    setFormRemarks(c.remarks || '完成年度續期複檢');
    setCertModalOpen(true);
  };

  const handleSaveCert = () => {
    if (!formCertNo.trim() || !formAssetCode.trim()) {
      pushToast('請填寫證書編號與關聯機械編號', 'danger');
      return;
    }
    const matchedMachine = machines.find((m) => m.code.toUpperCase() === formAssetCode.trim().toUpperCase());
    saveCertificate({
      id: editingCertId || undefined,
      certNo: formCertNo.trim().toUpperCase(),
      kind: formKind,
      subType: formSubType.trim() || CERT_SUBTYPE_PRESETS[formKind][0],
      assetCode: matchedMachine?.code || formAssetCode.trim().toUpperCase(),
      assetName: matchedMachine ? `${matchedMachine.typeName} · ${matchedMachine.model}` : formAssetCode.trim().toUpperCase(),
      company: (matchedMachine?.company || (companyFilter === '全部' ? '建榮' : companyFilter)) as CompanyName,
      category: (matchedMachine?.category || 'BP') as EngineeringCategory,
      issuer: formIssuer.trim() || '香港特別行政區相關監管機構',
      issueDate: formIssueDate,
      expiryDate: formExpiryDate,
      remarks: formRemarks.trim() || undefined,
    });
    setCertModalOpen(false);
  };

  const handlePickDrawingFile = async (file: File | undefined) => {
    if (!file) return;
    setDwgFileName(file.name);
    setDwgFileSize(`${Math.max(0.1, file.size / (1024 * 1024)).toFixed(1)} MB`);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const dataUrl = await readFileAsDataUrl(file);
      setDwgFileType('pdf');
      setDwgFileUrl(dataUrl);
    } else if (file.type.startsWith('image/')) {
      const dataUrl = await compressImageFileToDataUrl(file, 1920, 0.9);
      setDwgFileType('image');
      setDwgFileUrl(dataUrl);
    } else {
      pushToast('請上傳 PDF 或圖片檔案（JPG / PNG / WebP / SVG）', 'danger');
    }
  };

  const handleSaveDrawing = () => {
    if (!dwgTitle.trim()) {
      pushToast('請輸入技術圖紙標題', 'danger');
      return;
    }
    const created = addTechnicalDrawing({
      docCode: dwgDocCode.trim().toUpperCase() || `DWG-${dwgTypeCode.toUpperCase()}-${String(Date.now()).slice(-4)}`,
      title: dwgTitle.trim(),
      category: dwgCatInput,
      machineTypeCode: dwgTypeCode.trim().toUpperCase() || 'CC',
      model: dwgModel.trim() || '通用機型',
      version: dwgVersion.trim() || 'Rev 1.0',
      updatedAt: todayIso(),
      fileType: dwgFileType,
      fileUrl: dwgFileUrl,
      sampleVariant:
        dwgCatInput === '油路圖'
          ? 'hydraulic'
          : dwgCatInput === '電路圖'
            ? 'electrical'
            : dwgCatInput === '目錄'
              ? 'catalog'
              : 'manual',
      pages: dwgFileType === 'image' ? 1 : 12,
      sizeLabel: dwgFileSize,
      relatedAssetCodes: dwgRelatedCodes
        .split(/[,，\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    });
    setDwgModalOpen(false);
    setDwgDocCode('');
    setDwgTitle('');
    setDwgModel('');
    setDwgRelatedCodes('');
    setDwgFileType('svg-sample');
    setDwgFileUrl(undefined);
    setDwgFileName('');
    setActiveTab('drawings');
    setPreviewDrawing(created);
  };

  const scopedCerts = useMemo(
    () => (companyFilter === '全部' ? certificates : certificates.filter((c) => c.company === companyFilter)),
    [certificates, companyFilter]
  );

  const certStats = useMemo(() => {
    let expired = 0;
    let soon = 0;
    let ok = 0;
    for (const c of scopedCerts) {
      const days = Math.round((new Date(c.expiryDate).getTime() - refNow) / 86400000);
      if (days < 0) expired += 1;
      else if (days <= 30) soon += 1;
      else ok += 1;
    }
    return { expired, soon, ok };
  }, [scopedCerts, refNow]);

  const filteredCerts = useMemo(() => {
    const q = certQuery.trim().toLowerCase();
    return scopedCerts
      .map((c) => ({
        cert: c,
        daysLeft: Math.round((new Date(c.expiryDate).getTime() - refNow) / 86400000),
      }))
      .filter(({ cert, daysLeft }) => {
        if (certKind !== '全部' && cert.kind !== certKind) return false;
        if (urgency === '已過期' && daysLeft >= 0) return false;
        if (urgency === '即將到期' && (daysLeft < 0 || daysLeft > 30)) return false;
        if (urgency === '正常' && daysLeft <= 30) return false;
        if (
          q &&
          !cert.certNo.toLowerCase().includes(q) &&
          !cert.assetCode.toLowerCase().includes(q) &&
          !cert.subType.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [scopedCerts, certKind, urgency, certQuery, refNow]);

  const totalCertPages = Math.max(1, Math.ceil(filteredCerts.length / PAGE_SIZE));
  const safeCertPage = Math.min(certPage, totalCertPages);
  const certRows = filteredCerts.slice((safeCertPage - 1) * PAGE_SIZE, safeCertPage * PAGE_SIZE);

  const filteredDrawings = useMemo(() => {
    const q = dwgQuery.trim().toLowerCase();
    return drawings.filter((d) => {
      if (dwgCategory !== '全部' && d.category !== dwgCategory) return false;
      if (
        q &&
        !d.docCode.toLowerCase().includes(q) &&
        !d.title.toLowerCase().includes(q) &&
        !d.model.toLowerCase().includes(q) &&
        !d.machineTypeCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [drawings, dwgCategory, dwgQuery]);

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">08 // STATUTORY CERTS &amp; DRAWINGS</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">文件管理（法定證書及技術圖紙庫）</h1>
          </div>
          <p className="plt-page-head__desc">
            集中監控 {scopedCerts.length} 份勞工處 Form 1–5／壓力容器／環保署 NRMM 及 QPME 證書到期倒數，並提供目錄、說明書、油路圖與電路圖高清在線預覽
          </p>
        </div>
        <div className="plt-row">
          <button
            type="button"
            className="ef-btn ef-btn--light ef-btn--sm"
            onClick={() => setDwgModalOpen(true)}
          >
            <Upload size={14} /> 上傳技術圖紙
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--tactical ef-btn--sm"
            onClick={openCreateCertModal}
          >
            <Plus size={14} /> 新增 / 續期證書
          </button>
        </div>
      </div>

      {/* Main Module Shifting Tabs */}
      <div className="ef-subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'certs'}
          className={`ef-subtab ${activeTab === 'certs' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('certs')}
        >
          <span className="ef-subtab__label">
            <FileBadge2 size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            法定證書及環保標籤（{scopedCerts.length}）
          </span>
          <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
        </button>
        <span className="ef-subtabs__divider" aria-hidden="true" />
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'drawings'}
          className={`ef-subtab ${activeTab === 'drawings' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('drawings')}
        >
          <span className="ef-subtab__label">
            <FileText size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            技術圖紙高清在線預覽（{drawings.length}）
          </span>
          <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
        </button>
      </div>

      {activeTab === 'certs' ? (
        <>
          <div className="plt-kpi-grid">
            <div className="plt-kpi-card plt-kpi-card--danger">
              <span className="plt-kpi-card__label">已過期（須即時跟進）</span>
              <span className="plt-kpi-card__value">{certStats.expired}</span>
              <span className="plt-kpi-card__sub">禁止未續證起重機械投入吊運</span>
            </div>
            <div className="plt-kpi-card plt-kpi-card--hazard">
              <span className="plt-kpi-card__label">30 日內即將到期</span>
              <span className="plt-kpi-card__value">{certStats.soon}</span>
              <span className="plt-kpi-card__sub">請預約 RPE / 環保署複檢</span>
            </div>
            <div className="plt-kpi-card plt-kpi-card--nominal">
              <span className="plt-kpi-card__label">正常有效證書</span>
              <span className="plt-kpi-card__value">{certStats.ok}</span>
              <span className="plt-kpi-card__sub">剩餘有效期超過 30 日</span>
            </div>
            <div className="plt-kpi-card plt-kpi-card--signal">
              <span className="plt-kpi-card__label">法定 / 環保總數</span>
              <span className="plt-kpi-card__value">{scopedCerts.length}</span>
              <span className="plt-kpi-card__sub">依到期緊急度自動升冪排列</span>
            </div>
          </div>

          <div>
            <div className="ef-table-toolbar">
              <div className="plt-row" style={{ flex: 1 }}>
                <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 320 }}>
                  <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
                  <input
                    type="search"
                    className="ef-input"
                    style={{ minHeight: 38, padding: '6px 12px 6px 34px', fontSize: 'var(--ef-text-sm)' }}
                    placeholder="搜尋證書編號、機號或證書類型..."
                    value={certQuery}
                    onChange={(e) => {
                      setCertQuery(e.target.value);
                      setCertPage(1);
                    }}
                  />
                </div>
                <EfFilterSelect<'全部' | CertKind>
                  ariaLabel="證書大類篩選"
                  prefix="大類"
                  value={certKind}
                  onChange={(v) => {
                    setCertKind(v);
                    setCertPage(1);
                  }}
                  minMenuWidth={240}
                  options={[
                    { value: '全部', label: '全部大類' },
                    { value: '法定證書', label: '法定證書', meta: 'Form 1–5 / 壓力容器' },
                    { value: '環保標籤', label: '環保標籤', meta: 'NRMM / QPME / 噪音' },
                  ]}
                />
                <div className="ef-segmented">
                  {(['全部', '已過期', '即將到期', '正常'] as const).map((u) => (
                    <button key={u} type="button" className={`ef-segmented__item ${urgency === u ? 'is-active' : ''}`} onClick={() => { setUrgency(u); setCertPage(1); }}>
                      {u}
                    </button>
                  ))}
                </div>
              </div>
              <span className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
                {filteredCerts.length} 份證書
              </span>
            </div>

            <div className="ef-table-wrap">
              <table className="ef-table">
                <thead>
                  <tr>
                    <th>證書編號</th>
                    <th>大類</th>
                    <th>證書 / 標籤項目</th>
                    <th>關聯機械</th>
                    <th>所屬公司</th>
                    <th>簽發機構</th>
                    <th>到期日期</th>
                    <th className="is-highlight">到期倒數</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {certRows.map(({ cert, daysLeft }) => {
                    const cls = daysLeft < 0 ? 'plt-light--expired' : daysLeft <= 30 ? 'plt-light--warn' : 'plt-light--ok';
                    return (
                      <tr key={cert.id}>
                        <td className="ef-mono plt-nowrap" style={{ fontWeight: 700 }}>{cert.certNo}</td>
                        <td className="plt-nowrap"><span className="ef-news-card__cat">{cert.kind}</span></td>
                        <td><strong>{cert.subType}</strong></td>
                        <td>
                          <strong className="ef-mono plt-nowrap">{cert.assetCode}</strong>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>{cert.assetName}</div>
                        </td>
                        <td className="plt-nowrap"><span className="plt-company-pill">{cert.company}</span></td>
                        <td style={{ fontSize: '0.8rem' }}>{cert.issuer}</td>
                        <td className="ef-mono plt-nowrap">{cert.expiryDate}</td>
                        <td className="plt-nowrap">
                          <span className={`plt-light ${cls}`}>
                            <span className="plt-light__dot" />
                            <span>{daysLeft < 0 ? `過期 ${Math.abs(daysLeft)} 日` : `剩餘 ${daysLeft} 日`}</span>
                          </span>
                        </td>
                        <td className="plt-nowrap">
                          <button
                            type="button"
                            className="ef-btn ef-btn--light ef-btn--sm"
                            style={{ minHeight: 28, padding: '0 9px 0 20px', fontSize: '0.74rem' }}
                            onClick={() => openRenewCertModal(cert)}
                          >
                            <RefreshCw size={12} /> 續期 / 編輯
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="ef-table-footer">
              <span className="ef-mono">PAGE {String(safeCertPage).padStart(2, '0')} / {String(totalCertPages).padStart(2, '0')}</span>
              <div className="plt-row">
                <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} disabled={safeCertPage <= 1} onClick={() => setCertPage((p) => p - 1)}>&lt;</button>
                <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} disabled={safeCertPage >= totalCertPages} onClick={() => setCertPage((p) => p + 1)}>&gt;</button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="plt-stack">
          <div className="ef-panel plt-row" style={{ padding: 14, justifyContent: 'space-between' }}>
            <div className="ef-segmented">
              {(['全部', '目錄', '說明書', '油路圖', '電路圖'] as const).map((cat) => (
                <button key={cat} type="button" className={`ef-segmented__item ${dwgCategory === cat ? 'is-active' : ''}`} onClick={() => setDwgCategory(cat)}>
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="ef-input"
              style={{ maxWidth: 300, minHeight: 38, padding: '6px 12px', fontSize: 'var(--ef-text-sm)' }}
              placeholder="搜尋圖紙編號、型號或標題..."
              value={dwgQuery}
              onChange={(e) => setDwgQuery(e.target.value)}
            />
          </div>

          <div className="plt-grid-3">
            {filteredDrawings.map((dwg) => (
              <article key={dwg.id} className="ef-data-card">
                <div className="ef-data-card__head">
                  <span className="ef-data-card__code">{dwg.docCode}</span>
                  <span className="ef-data-card__state">{dwg.category}</span>
                </div>
                <div className="ef-data-card__body" style={{ flex: 1, justifyContent: 'space-between' }}>
                  <div>
                    <h3 className="ef-data-card__title">{dwg.title}</h3>
                    <div className="ef-data-card__sector">// {dwg.machineTypeCode} · {dwg.model} · {dwg.version}</div>
                  </div>
                  <div className="ef-chromabar" style={{ width: 72 }} />
                  <div className="ef-data-card__grid">
                    <div className="ef-data-card__cell"><span className="ef-data-card__cell-k">頁數</span><span className="ef-data-card__cell-v">{dwg.pages} P</span></div>
                    <div className="ef-data-card__cell"><span className="ef-data-card__cell-k">容量</span><span className="ef-data-card__cell-v">{dwg.sizeLabel}</span></div>
                    <div className="ef-data-card__cell"><span className="ef-data-card__cell-k">更新</span><span className="ef-data-card__cell-v">{dwg.updatedAt.slice(5)}</span></div>
                  </div>
                  <div className="plt-row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="ef-btn ef-btn--tactical ef-btn--sm"
                      style={{ flex: 1 }}
                      onClick={() => setPreviewDrawing(dwg)}
                    >
                      <Eye size={14} /> 高清在線預覽（縮放／平移）
                    </button>
                    {dwg.id.startsWith('dwg-') && (
                      <button
                        type="button"
                        className="ef-btn ef-btn--ghost ef-btn--sm"
                        style={{ color: 'var(--ef-danger)', padding: '0 8px' }}
                        onClick={() => deleteTechnicalDrawing(dwg.id)}
                        aria-label="刪除自訂圖紙"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Add / Renew Certificate Modal */}
      {certModalOpen && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCertModalOpen(false);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(620px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ CERTIFICATE // {editingCertId ? 'RENEW & UPDATE' : 'NEW RECORD'} ]</div>
                <strong>{editingCertId ? '續期 / 編輯法定或環保證書' : '新增法定證書 / 環保標籤'}</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setCertModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="plt-grid-2">
                <div className="ef-field">
                  <label className="ef-label">證書大類</label>
                  <EfFilterSelect<CertKind>
                    ariaLabel="證書大類"
                    hideIcon
                    fullWidth
                    value={formKind}
                    onChange={(k) => {
                      setFormKind(k);
                      setFormSubType(CERT_SUBTYPE_PRESETS[k][0]);
                      setFormIssuer(k === '法定證書' ? '香港註冊專業工程師 (RPE)' : '香港環境保護署 (EPD)');
                    }}
                    options={[
                      { value: '法定證書', label: '法定證書', meta: 'Form 1–5 / RPE / 壓力容器' },
                      { value: '環保標籤', label: '環保標籤', meta: 'NRMM / QPME / NEL' },
                    ]}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">證書 / 標籤編號 *</label>
                  <input className="ef-input ef-mono" value={formCertNo} onChange={(e) => setFormCertNo(e.target.value)} />
                </div>
                <div className="ef-field">
                  <label className="ef-label">證書項目</label>
                  <EfFilterSelect
                    ariaLabel="證書項目"
                    hideIcon
                    fullWidth
                    value={CERT_SUBTYPE_PRESETS[formKind].includes(formSubType) ? formSubType : CERT_SUBTYPE_PRESETS[formKind][0]}
                    onChange={setFormSubType}
                    options={CERT_SUBTYPE_PRESETS[formKind].map((st) => ({ value: st, label: st }))}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">關聯機械編號 *</label>
                  <input
                    list="cert-machine-codes"
                    className="ef-input ef-mono"
                    value={formAssetCode}
                    onChange={(e) => setFormAssetCode(e.target.value)}
                    placeholder="如 CC01、SD-01"
                  />
                  <datalist id="cert-machine-codes">
                    {machines.slice(0, 140).map((m) => (
                      <option key={m.id} value={m.code}>{m.typeName} · {m.company}</option>
                    ))}
                  </datalist>
                </div>
                <div className="ef-field">
                  <label className="ef-label">簽發日期</label>
                  <input type="date" className="ef-input ef-mono" value={formIssueDate} onChange={(e) => setFormIssueDate(e.target.value)} />
                </div>
                <div className="ef-field">
                  <label className="ef-label">到期日期（自動同步機械合規燈號）</label>
                  <input type="date" className="ef-input ef-mono" value={formExpiryDate} onChange={(e) => setFormExpiryDate(e.target.value)} />
                </div>
              </div>
              <div className="ef-field">
                <label className="ef-label">簽發機構 / 驗機工程師</label>
                <input className="ef-input" value={formIssuer} onChange={(e) => setFormIssuer(e.target.value)} />
              </div>
              <div className="ef-field">
                <label className="ef-label">備註</label>
                <input className="ef-input" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="例如：已張貼實體標籤於機身駕駛室" />
              </div>
            </div>
            <div className="ef-modal__footer" style={{ justifyContent: 'space-between' }}>
              {editingCertId ? (
                <button
                  type="button"
                  className="ef-btn ef-btn--danger ef-btn--sm"
                  onClick={() => {
                    deleteCertificate(editingCertId);
                    setCertModalOpen(false);
                  }}
                >
                  <Trash2 size={14} /> 刪除此證書
                </button>
              ) : (
                <span />
              )}
              <div className="plt-row">
                <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setCertModalOpen(false)}>取消</button>
                <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={handleSaveCert}>
                  儲存並同步合規燈號
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Technical Drawing Modal */}
      {dwgModalOpen && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDwgModalOpen(false);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(620px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ TECH DRAWING // UPLOAD &amp; INDEX ]</div>
                <strong>上傳技術圖紙（PDF / 高清圖片在線預覽）</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setDwgModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="plt-grid-2">
                <div className="ef-field">
                  <label className="ef-label">圖紙分類</label>
                  <EfFilterSelect<DrawingCategory>
                    ariaLabel="圖紙分類"
                    hideIcon
                    fullWidth
                    value={dwgCatInput}
                    onChange={setDwgCatInput}
                    options={[
                      { value: '目錄', label: '目錄（零件爆炸圖）' },
                      { value: '說明書', label: '操作與保養說明書' },
                      { value: '油路圖', label: '液壓油路圖' },
                      { value: '電路圖', label: '控制電路圖' },
                    ]}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">圖紙編號</label>
                  <input className="ef-input ef-mono" value={dwgDocCode} onChange={(e) => setDwgDocCode(e.target.value)} placeholder="自動產生或自訂 (如 DWG-CC-09)" />
                </div>
                <div className="ef-field">
                  <label className="ef-label">適用機種代碼</label>
                  <input className="ef-input ef-mono" value={dwgTypeCode} onChange={(e) => setDwgTypeCode(e.target.value)} placeholder="CC / OS / SD / ENGINE" />
                </div>
                <div className="ef-field">
                  <label className="ef-label">品牌 / 型號與版本</label>
                  <div className="plt-row" style={{ gap: 6 }}>
                    <input className="ef-input" style={{ flex: 1.4 }} value={dwgModel} onChange={(e) => setDwgModel(e.target.value)} placeholder="如 Bauer BG39" />
                    <input className="ef-input ef-mono" style={{ flex: 0.6 }} value={dwgVersion} onChange={(e) => setDwgVersion(e.target.value)} />
                  </div>
                </div>
              </div>
              <div className="ef-field">
                <label className="ef-label">文件標題 *</label>
                <input className="ef-input" value={dwgTitle} onChange={(e) => setDwgTitle(e.target.value)} placeholder="例如：主捲揚液壓油路總成圖（高清掃描版）" />
              </div>
              <div className="ef-field">
                <label className="ef-label">關聯機械編號（逗號分隔，選填）</label>
                <input className="ef-input ef-mono" value={dwgRelatedCodes} onChange={(e) => setDwgRelatedCodes(e.target.value)} placeholder="例如：CC01, CC02, OS01" />
              </div>
              <div className="ef-panel" style={{ padding: 12, borderStyle: 'dashed' }}>
                <input
                  ref={dwgFileRef}
                  type="file"
                  accept="application/pdf,image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    void handlePickDrawingFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--ef-ink-secondary)' }}>
                    {dwgFileName ? `已選擇檔案：${dwgFileName}（${dwgFileSize}）` : '可上傳 PDF / 高解析圖片，未選檔則套用內建高清工程矢量圖'}
                  </span>
                  <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => dwgFileRef.current?.click()}>
                    <Upload size={13} /> 選擇檔案
                  </button>
                </div>
              </div>
            </div>
            <div className="ef-modal__footer">
              <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setDwgModalOpen(false)}>取消</button>
              <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={handleSaveDrawing}>
                上傳並立即預覽
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
