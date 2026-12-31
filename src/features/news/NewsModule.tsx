import React, { useMemo, useState } from 'react';
import { AlertTriangle, CloudSun, Droplets, Plus, RefreshCw, ShieldAlert, Sun, Trash2, Wind, X } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type { CompanyName, NewsBulletin } from '../../types/domain';

const ALL_COMPANIES: CompanyName[] = ['建榮', '鑽達', '永峰'];

export const NewsModule: React.FC = () => {
  const {
    bulletins,
    weather,
    weatherLoading,
    refreshWeather,
    addBulletin,
    deleteBulletin,
    companyFilter,
    machines,
    machineTypes,
    certificates,
    maintenanceRecords,
    sites,
    trackers,
    setRoute,
    pushToast,
  } = usePlatform();

  const [spotIdx, setSpotIdx] = useState(0);
  const [catTab, setCatTab] = useState<'all' | '部門公告' | '安全警惕'>('all');
  const [activeArticle, setActiveArticle] = useState<NewsBulletin | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeCat, setComposeCat] = useState<'部門公告' | '安全警惕'>('安全警惕');
  const [composePriority, setComposePriority] = useState<'一般' | '重要' | '緊急'>('重要');
  const [composeTitle, setComposeTitle] = useState('');
  const [composeContent, setComposeContent] = useState('');
  const [composeCompanies, setComposeCompanies] = useState<CompanyName[]>(['建榮', '鑽達', '永峰']);

  const visibleBulletins = useMemo(() => {
    return bulletins.filter((b) => {
      const matchCompany = companyFilter === '全部' || b.companies.includes(companyFilter);
      const matchCat = catTab === 'all' || b.category === catTab;
      return matchCompany && matchCat;
    });
  }, [bulletins, companyFilter, catTab]);

  const spotList = bulletins;
  const safeSpotIdx = spotList.length > 0 ? Math.min(spotIdx, spotList.length - 1) : 0;
  const activeSpot = spotList[safeSpotIdx] || spotList[0];

  const toggleCompany = (c: CompanyName) => {
    setComposeCompanies((prev) =>
      prev.includes(c) ? (prev.length > 1 ? prev.filter((x) => x !== c) : prev) : [...prev, c]
    );
  };

  const handlePublish = () => {
    if (!composeTitle.trim()) {
      pushToast('請輸入公告或安全警惕標題', 'danger');
      return;
    }
    if (!composeContent.trim()) {
      pushToast('請輸入詳細內容與執行要求', 'danger');
      return;
    }
    addBulletin({
      category: composeCat,
      priority: composePriority,
      title: composeTitle,
      content: composeContent,
      companies: composeCompanies,
    });
    setSpotIdx(0);
    setComposeTitle('');
    setComposeContent('');
    setComposeCompanies(['建榮', '鑽達', '永峰']);
    setComposeOpen(false);
  };

  // Quick KPI metrics reflecting company filter
  const scopedMachines = useMemo(
    () => (companyFilter === '全部' ? machines : machines.filter((m) => m.company === companyFilter)),
    [machines, companyFilter]
  );
  const activeCount = scopedMachines.filter((m) => m.status === '服役中').length;
  const repairCount = scopedMachines.filter((m) => m.status === '維修中').length;
  const certAlertCount = useMemo(
    () =>
      certificates.filter((c) => {
        if (companyFilter !== '全部' && c.company !== companyFilter) return false;
        const diff = (new Date(c.expiryDate).getTime() - new Date('2026-12-31').getTime()) / 86400000;
        return diff <= 30;
      }).length,
    [certificates, companyFilter]
  );
  const pendingReviewCount = useMemo(
    () =>
      maintenanceRecords.filter(
        (r) => (companyFilter === '全部' || r.company === companyFilter) && r.status === '待審核'
      ).length,
    [maintenanceRecords, companyFilter]
  );

  return (
    <div className="plt-stack">
      {/* Page Header */}
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">01 // PLANT NEWS &amp; SAFETY</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">機械部消息與安全警戒中心</h1>
          </div>
          <p className="plt-page-head__desc">
            統一發佈建榮、鑽達、永峰三間公司之部門公告、地盤機械安全警惕與香港天文台即時天氣預報
          </p>
        </div>
        <div className="plt-row">
          <button
            type="button"
            className="ef-btn ef-btn--light ef-btn--sm"
            disabled={weatherLoading}
            onClick={() => void refreshWeather(false)}
          >
            <RefreshCw size={14} className={weatherLoading ? 'plt-spin' : undefined} />
            {weatherLoading ? '正在同步天文台…' : '更新天文台天氣'}
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--tactical ef-btn--sm"
            onClick={() => setComposeOpen(true)}
          >
            <Plus size={14} /> 發佈部門公告 / 警惕
          </button>
        </div>
      </div>

      {/* Live Fleet Operational KPI Strip */}
      <div className="plt-kpi-grid">
        <button type="button" className="plt-kpi-card plt-kpi-card--signal" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setRoute('fleet')}>
          <span className="plt-kpi-card__label">在冊大型機械總數</span>
          <span className="plt-kpi-card__value">{scopedMachines.length.toLocaleString()}</span>
          <span className="plt-kpi-card__sub">服役中 {activeCount} 台 · {machineTypes.length} 類機種</span>
        </button>
        <button type="button" className="plt-kpi-card plt-kpi-card--hazard" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setRoute('maintenance')}>
          <span className="plt-kpi-card__label">目前維修中機械</span>
          <span className="plt-kpi-card__value">{repairCount}</span>
          <span className="plt-kpi-card__sub">待主管審核工單 {pendingReviewCount} 宗</span>
        </button>
        <button type="button" className="plt-kpi-card plt-kpi-card--danger" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setRoute('documents')}>
          <span className="plt-kpi-card__label">30 日內到期 / 過期證書</span>
          <span className="plt-kpi-card__value">{certAlertCount}</span>
          <span className="plt-kpi-card__sub">涵蓋 Form 1–5 · NRMM · QPME</span>
        </button>
        <button type="button" className="plt-kpi-card plt-kpi-card--nominal" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setRoute('map')}>
          <span className="plt-kpi-card__label">活躍地盤與實機追蹤</span>
          <span className="plt-kpi-card__value">{sites.length} 地盤</span>
          <span className="plt-kpi-card__sub">EG01G 在線 {trackers.filter((t) => t.connected).length} 組 · 電子圍欄運作中</span>
        </button>
      </div>

      {/* Top Grid: Official Endfield #notice Spotlight Carousel + HKO Live Weather Card */}
      <div className="plt-news-top-grid">
        {/* A. Official Endfield #notice Asymmetric Spotlight Carousel */}
        <section className="ef-notice-stage" style={{ padding: '24px 0 24px 30px', gap: 28 }} aria-label="機械部焦點公告與安全警惕">
          <div className="ef-notice-rail" style={{ minHeight: 370 }}>
            {/* Breakout Isometric Piling Rig / Crane Tower Line-Art SVG */}
            <svg className="ef-notice-tower" viewBox="0 0 160 175" fill="none" aria-hidden="true">
              <polygon points="80,152 142,126 80,100 18,126" fill="#FFFFFF" stroke="#111111" strokeWidth="2" />
              <polygon points="80,152 142,126 142,135 80,161" fill="#111111" />
              <polygon points="80,152 18,126 18,135 80,161" fill="#E6E200" stroke="#111111" strokeWidth="1.8" />
              <rect x="64" y="24" width="32" height="106" fill="#FFFFFF" stroke="#111111" strokeWidth="2" />
              <line x1="64" y1="48" x2="96" y2="48" stroke="#111111" strokeWidth="1.6" />
              <line x1="64" y1="74" x2="96" y2="74" stroke="#111111" strokeWidth="1.6" />
              <line x1="64" y1="100" x2="96" y2="100" stroke="#111111" strokeWidth="1.6" />
              <line x1="64" y1="48" x2="96" y2="74" stroke="#111111" strokeWidth="1.4" />
              <line x1="96" y1="74" x2="64" y2="100" stroke="#111111" strokeWidth="1.4" />
              <rect x="56" y="64" width="48" height="22" fill="#111111" />
              <rect x="64" y="70" width="32" height="10" fill="#FFFA00" />
              <line x1="80" y1="24" x2="80" y2="8" stroke="#111111" strokeWidth="2.4" />
              <circle cx="80" cy="8" r="4" fill="#FFFFFF" stroke="#111111" strokeWidth="2" />
            </svg>

            <div className="ef-notice-rail__stack">
              <span className="ef-notice-rail__latest">警惕</span>
              <span className="ef-notice-rail__rule" aria-hidden="true" />
              <div className="ef-notice-rail__brand">
                <span className="ef-notice-rail__endfield">PLANT OPS</span>
                <span className="ef-notice-rail__micro">// HK FOUNDATION</span>
              </div>
            </div>
          </div>

          <div className="ef-notice-content">
            <div>
              <div className="ef-section-title">
                <div className="ef-section-title__en-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
                  <span className="ef-section-title__en" style={{ fontSize: '0.95rem' }}>DISPATCH &amp; SAFETY NOTICE</span>
                </div>
                <h2 className="ef-section-title__zh">焦點公告與安全警惕</h2>
              </div>

              <div className="ef-notice-active-head" style={{ marginTop: 14 }}>
                <div className="ef-notice-active-meta">
                  <span className="ef-news-card__cat" style={{ backgroundColor: activeSpot.category === '安全警惕' ? 'var(--ef-signal)' : undefined, color: '#191919' }}>
                    {activeSpot.category}
                  </span>
                  <span className="ef-mono">{activeSpot.date}</span>
                  <span>{activeSpot.author}</span>
                </div>
                <p
                  className="ef-notice-active-title"
                  style={{ whiteSpace: 'normal', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}
                >
                  {activeSpot.title}
                </p>
              </div>

              <div className="ef-notice-viewport" style={{ marginTop: 12 }}>
                <div
                  className="ef-notice-track"
                  style={{ transform: `translateX(-${spotIdx * 316}px)` }}
                >
                  {spotList.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`ef-notice-slide ${idx === spotIdx ? 'is-active' : ''}`}
                      style={{
                        flex: idx === spotIdx ? '0 0 368px' : '0 0 298px',
                        backgroundColor: 'var(--ef-capsule-bg)',
                        backgroundImage:
                          item.category === '安全警惕'
                            ? 'repeating-linear-gradient(-45deg, transparent 0 12px, rgba(255, 250, 0, 0.05) 12px 14px)'
                            : 'repeating-linear-gradient(-45deg, transparent 0 12px, rgba(255, 255, 255, 0.04) 12px 14px)',
                      }}
                      onClick={() => {
                        if (idx === spotIdx) setActiveArticle(item);
                        else setSpotIdx(idx);
                      }}
                    >
                      <div className="ef-notice-slide__art">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="ef-notice-slide__badge" style={{ borderLeftColor: item.accent }}>
                            {item.enTag}
                          </span>
                          <span className="ef-mono" style={{ fontSize: '0.72rem', color: item.accent }}>
                            {item.priority}
                          </span>
                        </div>
                        <div>
                          <div style={{ width: 40, height: 3, background: item.accent, marginBottom: 6 }} />
                          <div className="ef-notice-slide__headline" style={{ fontSize: '1.15rem' }}>{item.enHead}</div>
                          <div className="ef-notice-slide__sub">{item.enSub}</div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="ef-notice-controls" style={{ marginTop: 8 }}>
              <div className="ef-pill-pager" aria-label="公告輪播控制">
                <button
                  type="button"
                  className="ef-pill-pager__btn"
                  disabled={spotIdx === 0}
                  onClick={() => setSpotIdx((i) => Math.max(0, i - 1))}
                  aria-label="上一則"
                >
                  &lt;
                </button>
                <span className="ef-pill-pager__count">
                  {spotIdx + 1} / {spotList.length}
                </span>
                <button
                  type="button"
                  className="ef-pill-pager__btn"
                  disabled={spotIdx === spotList.length - 1}
                  onClick={() => setSpotIdx((i) => Math.min(spotList.length - 1, i + 1))}
                  aria-label="下一則"
                >
                  &gt;
                </button>
              </div>
              <button
                type="button"
                className="ef-btn ef-btn--tactical ef-btn--sm"
                onClick={() => setActiveArticle(activeSpot)}
              >
                閱讀全文詳情
              </button>
            </div>
          </div>
        </section>

        {/* B. Hong Kong Observatory Live Weather & Site Safety Warning Panel */}
        <aside className="plt-weather-card" aria-label="香港天文台即時天氣預報">
          <div className="ef-chromabar" />
          <div className="plt-weather-card__head">
            <div>
              <div className="ef-mono" style={{ fontSize: '0.72rem', color: '#8a8f98', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>HKO OPEN DATA // 香港天文台即時預報</span>
                <span
                  style={{
                    padding: '1px 6px',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    background: weather.source === 'hko-live' ? 'var(--ef-nominal)' : 'rgba(255,250,0,0.16)',
                    color: weather.source === 'hko-live' ? '#191919' : 'var(--ef-signal)',
                  }}
                >
                  {weather.source === 'hko-live' ? 'LIVE 即時' : '離線快取'}
                </span>
              </div>
              <div className="plt-row" style={{ marginTop: 6, alignItems: 'baseline' }}>
                <span className="plt-weather-card__temp">{weather.temperature}°C</span>
                <span style={{ fontSize: '0.85rem', color: '#c4c7ce' }}>京士柏 / 天文台總部</span>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <CloudSun size={28} color="var(--ef-signal)" />
              <div className="ef-mono" style={{ fontSize: 'var(--ef-text-xs)', color: 'var(--ef-ink-muted)', marginTop: 4 }}>
                {weather.updatedAt}
              </div>
            </div>
          </div>

          <div className="plt-weather-card__body">
            <div className="plt-row" style={{ justifyContent: 'space-between', fontSize: 'var(--ef-text-sm)', color: '#c4c7ce' }}>
              <span className="plt-row" style={{ gap: 5 }}><Droplets size={14} color="var(--ef-chroma-mint)" /> 相對濕度 {weather.humidity}%</span>
              <span className="plt-row" style={{ gap: 5 }}><Sun size={14} color="var(--ef-signal)" /> 紫外線指數 {weather.uvIndex}</span>
              <span className="plt-row" style={{ gap: 5 }}><Wind size={14} color="var(--ef-protocol)" /> 偏北風 4–5 級</span>
            </div>

            {weather.warnings.length > 0 ? (
              weather.warnings.map((w) => (
                <div key={w.code} className={`plt-weather-warn ${w.level === 'danger' ? 'plt-weather-warn--danger' : ''}`}>
                  <div className="plt-row" style={{ gap: 6, fontWeight: 700, color: 'var(--ef-signal)', marginBottom: 3 }}>
                    <AlertTriangle size={14} />
                    <span>{w.name}</span>
                  </div>
                  <div style={{ color: '#e5e5e5', fontSize: 'var(--ef-text-xs)', lineHeight: 1.45 }}>{w.actionNote}</div>
                </div>
              ))
            ) : (
              <div className="plt-weather-warn" style={{ borderLeftColor: 'var(--ef-nominal)' }}>
                <div style={{ fontWeight: 700, color: 'var(--ef-nominal)', fontSize: 'var(--ef-text-xs)' }}>
                  目前無生效惡劣天氣警告
                </div>
                <div style={{ color: '#c4c7ce', fontSize: 'var(--ef-text-xs)', marginTop: 2 }}>
                  各區吊運、大口徑鑽孔樁及高空作業可按常規安全指引進行。
                </div>
              </div>
            )}

            <p style={{ margin: 0, fontSize: 'var(--ef-text-xs)', color: '#b4b8c2', lineHeight: 1.55 }}>
              {weather.generalSituation}
            </p>

            <div className="plt-weather-days">
              {weather.forecast.map((day) => (
                <div key={day.date} className="plt-weather-day">
                  <div className="ef-mono" style={{ color: 'var(--ef-signal)', fontWeight: 700 }}>{day.date}</div>
                  <div style={{ color: '#8a8f98', fontSize: '0.7rem' }}>{day.week}</div>
                  <div className="ef-mono" style={{ margin: '4px 0', fontWeight: 700 }}>
                    {day.tempMin}–{day.tempMax}°
                  </div>
                  <div style={{ color: '#c4c7ce', fontSize: '0.68rem' }}>{day.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Shifting-Text Subtabs + Bulletin Card Grid */}
      <section className="plt-stack">
        <div className="ef-subtabs" role="tablist" aria-label="消息分類篩選">
          {(['all', '部門公告', '安全警惕'] as const).map((tab, idx) => (
            <React.Fragment key={tab}>
              {idx > 0 && <span className="ef-subtabs__divider" aria-hidden="true" />}
              <button
                type="button"
                role="tab"
                aria-selected={catTab === tab}
                className={`ef-subtab ${catTab === tab ? 'is-active' : ''}`}
                onClick={() => setCatTab(tab)}
              >
                <span className="ef-subtab__label">{tab === 'all' ? '全部資訊' : tab}</span>
                <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="plt-grid-3">
          {visibleBulletins.map((item) => (
            <button
              key={item.id}
              type="button"
              className="ef-news-card"
              onClick={() => setActiveArticle(item)}
            >
              <div
                className="ef-news-card__thumb"
                style={{
                  aspectRatio: '16 / 7',
                  backgroundColor: 'var(--ef-capsule-bg)',
                  backgroundImage:
                    item.category === '安全警惕'
                      ? 'repeating-linear-gradient(-45deg, transparent 0 10px, rgba(255, 250, 0, 0.05) 10px 12px)'
                      : 'repeating-linear-gradient(-45deg, transparent 0 10px, rgba(255, 255, 255, 0.04) 10px 12px)',
                }}
              >
                <div style={{ position: 'relative', zIndex: 2, width: '100%' }}>
                  <div style={{ width: 42, height: 4, background: item.accent, marginBottom: 8 }} />
                  <div className="ef-mono" style={{ color: '#ffffff', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{item.enTag}</span>
                    <span>{item.companies.join(' / ')}</span>
                  </div>
                </div>
              </div>
              <div className="ef-news-card__body">
                <div className="ef-news-card__meta">
                  <span
                    className="ef-news-card__cat"
                    style={item.category === '安全警惕' ? { backgroundColor: 'var(--ef-signal)', color: '#191919' } : undefined}
                  >
                    {item.category === '安全警惕' && <ShieldAlert size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />}
                    {item.category}
                  </span>
                  <span className="ef-mono">{item.date}</span>
                  <span style={{ marginLeft: 'auto', fontWeight: 700, color: item.priority === '緊急' ? 'var(--ef-danger)' : 'var(--ef-ink-muted)' }}>
                    {item.priority}
                  </span>
                </div>
                <strong style={{ fontSize: 'var(--ef-text-body)', lineHeight: 1.4 }}>{item.title}</strong>
                <p style={{ margin: 0, fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)', lineHeight: 1.5 }}>
                  {item.summary}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Article Reader Modal */}
      {activeArticle && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveArticle(null);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(620px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div className="plt-row">
                <span className="ef-news-card__cat">{activeArticle.category}</span>
                <span className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-muted)' }}>
                  {activeArticle.date} · {activeArticle.companies.join(' / ')}
                </span>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setActiveArticle(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <h3 style={{ margin: 0, fontSize: '1.2rem', lineHeight: 1.35 }}>{activeArticle.title}</h3>
              <div className="ef-kv" style={{ alignSelf: 'flex-start' }}>
                <span className="ef-kv__key">發佈人</span>
                <span className="ef-kv__val">{activeArticle.author}</span>
              </div>
              <p style={{ margin: 0, color: 'var(--ef-ink-secondary)', lineHeight: 1.75 }}>{activeArticle.content}</p>
            </div>
            <div className="ef-modal__footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ color: 'var(--ef-danger)' }}
                onClick={() => {
                  const id = activeArticle.id;
                  setActiveArticle(null);
                  deleteBulletin(id);
                }}
              >
                <Trash2 size={14} /> 刪除此公告
              </button>
              <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={() => setActiveArticle(null)}>
                已閱確認
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compose Bulletin UI Modal (Wired in Stage 2A) */}
      {composeOpen && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setComposeOpen(false);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(580px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ DISPATCH // NEW BULLETIN ]</div>
                <strong>發佈部門公告 / 安全警惕</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setComposeOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="plt-grid-2">
                <div className="ef-field">
                  <label className="ef-label">類別</label>
                  <EfFilterSelect<'部門公告' | '安全警惕'>
                    ariaLabel="公告類別"
                    hideIcon
                    fullWidth
                    value={composeCat}
                    onChange={setComposeCat}
                    options={[
                      { value: '部門公告', label: '部門公告' },
                      { value: '安全警惕', label: '安全警惕' },
                    ]}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">急迫程度</label>
                  <EfFilterSelect<'一般' | '重要' | '緊急'>
                    ariaLabel="急迫程度"
                    hideIcon
                    fullWidth
                    value={composePriority}
                    onChange={setComposePriority}
                    options={[
                      { value: '一般', label: '一般' },
                      { value: '重要', label: '重要' },
                      { value: '緊急', label: '緊急' },
                    ]}
                  />
                </div>
              </div>
              <div className="ef-field">
                <label className="ef-label">適用公司（複選）</label>
                <div className="plt-row" style={{ gap: 16 }}>
                  {ALL_COMPANIES.map((c) => (
                    <label key={c} className="plt-row" style={{ gap: 6, cursor: 'pointer', fontSize: 'var(--ef-text-sm)' }}>
                      <input
                        type="checkbox"
                        className="ef-checkbox"
                        checked={composeCompanies.includes(c)}
                        onChange={() => toggleCompany(c)}
                      />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="ef-field">
                <label className="ef-label">標題 *</label>
                <input
                  className="ef-input"
                  value={composeTitle}
                  onChange={(e) => setComposeTitle(e.target.value)}
                  placeholder="例如：八號風球前地盤履帶吊機收臂固定指引"
                />
              </div>
              <div className="ef-field">
                <label className="ef-label">詳細內容與執行要求 *</label>
                <textarea
                  className="ef-input"
                  rows={4}
                  value={composeContent}
                  onChange={(e) => setComposeContent(e.target.value)}
                  placeholder="輸入適用地盤、機種與安全檢查步驟..."
                />
              </div>
            </div>
            <div className="ef-modal__footer">
              <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setComposeOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--tactical ef-btn--sm"
                onClick={handlePublish}
              >
                確認發佈
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
