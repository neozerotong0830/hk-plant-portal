import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Box,
  Building2,
  ChevronDown,
  ChevronRight,
  Cog,
  FileText,
  Grid3x3,
  MapPin,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Truck,
  UserCheck,
  Users,
  Wrench,
  Zap,
  Hammer,
  X,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import type { CompanyFilter, NavRoute } from '../../types/domain';
import { TechDrawingViewerModal } from '../drawings/TechDrawingViewerModal';

interface NavEntry {
  id: NavRoute;
  num: string;
  label: string;
  en: string;
  icon: React.ReactNode;
  tag?: string;
  children?: { id: NavRoute; label: string; icon: React.ReactNode }[];
}

const NAV_ENTRIES: NavEntry[] = [
  { id: 'news', num: '01', label: '消息', en: 'NEWS & WEATHER', icon: <Bell size={18} /> },
  {
    id: 'fleet',
    num: '02',
    label: '機械總覽',
    en: 'HEAVY PLANT FLEET',
    icon: <Truck size={18} />,
    children: [{ id: 'engines', label: '引擎管理', icon: <Cog size={15} /> }],
  },
  { id: 'tools', num: '03', label: '地盤工具總覽', en: 'SITE TOOLS', icon: <Hammer size={18} />, tag: '預留' },
  { id: 'electrical', num: '04', label: '電器總覽', en: 'ELECTRICAL', icon: <Zap size={18} />, tag: '預留' },
  { id: 'map', num: '05', label: '設備分佈', en: 'HK DEPLOYMENT MAP', icon: <MapPin size={18} /> },
  { id: 'warehouse', num: '06', label: '物資倉務', en: 'WAREHOUSE', icon: <Box size={18} />, tag: '預留' },
  { id: 'maintenance', num: '07', label: '維修及機鐘紀錄', en: 'MAINTENANCE & METER', icon: <Wrench size={18} /> },
  { id: 'documents', num: '08', label: '文件管理', en: 'CERTS & DRAWINGS', icon: <FileText size={18} /> },
  {
    id: 'organization',
    num: '09',
    label: '部門組織',
    en: 'ORGANIZATION',
    icon: <Network size={18} />,
    children: [{ id: 'staff', label: '人員管理', icon: <Users size={15} /> }],
  },
];

const ROUTE_TITLES: Record<NavRoute, { zh: string; en: string }> = {
  news: { zh: '消息', en: '01 // NEWS · SAFETY · HKO WEATHER' },
  fleet: { zh: '機械總覽', en: '02 // HEAVY PLANT FLEET (35 TYPES)' },
  engines: { zh: '引擎管理', en: '02-A // DIESEL ENGINE POOL & HOST SYNC' },
  tools: { zh: '地盤工具總覽', en: '03 // SITE TOOLS EXTENSION' },
  electrical: { zh: '電器總覽', en: '04 // ELECTRICAL ASSETS EXTENSION' },
  map: { zh: '設備分佈', en: '05 // HK LANDSD MAP · GEOFENCE · HW-EG01G' },
  warehouse: { zh: '物資倉務', en: '06 // MATERIAL WAREHOUSE EXTENSION' },
  maintenance: { zh: '維修及機鐘紀錄', en: '07 // MAINTENANCE ORDERS & METER LOGS' },
  documents: { zh: '文件管理', en: '08 // STATUTORY CERTS & TECH DRAWINGS' },
  organization: { zh: '部門組織', en: '09 // INTERACTIVE ORG CHART CANVAS' },
  staff: { zh: '人員管理', en: '09-A // STAFF DIRECTORY & ACCOUNTS' },
};

const COMPANIES: CompanyFilter[] = ['全部', '建榮', '鑽達', '永峰'];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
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
    machines,
    staff,
    previewDrawing,
    setPreviewDrawing,
    toasts,
    dismissToast,
    pushToast,
  } = usePlatform();

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    fleet: true,
    organization: true,
  });
  const [opMenuOpen, setOpMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const opWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (opWrapRef.current && !opWrapRef.current.contains(e.target as Node)) {
        setOpMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpMenuOpen(false);
        setMobileMoreOpen(false);
        setPreviewDrawing(null);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [setPreviewDrawing]);

  const featuredOperators = staff.slice(0, 8);
  const meta =
    route === 'fleet'
      ? { zh: ROUTE_TITLES.fleet.zh, en: `02 // HEAVY PLANT FLEET (35 TYPES · ${machines.length} UNITS)` }
      : ROUTE_TITLES[route];

  return (
    <>
      {/* Desktop Expandable Left Vertical Navigation Rail (76px -> 256px) */}
      <aside className={`ef-rail ${railPinned ? 'is-pinned' : ''}`} aria-label="機械部主導覽">
        <div className="ef-rail__top">
          <button
            type="button"
            className="ef-rail__brand"
            onClick={() => setRoute('news')}
            title="返回消息總覽"
          >
            <span className="ef-rail__logo" aria-hidden="true">機</span>
            <span className="ef-rail__brand-meta">
              <span className="ef-rail__brand-title">機械部運維平台</span>
              <span className="ef-rail__brand-sub">建榮 · 鑽達 · 永峰</span>
            </span>
          </button>

          <div className="ef-rail__scroll">
            <ul className="ef-rail__nav">
              {NAV_ENTRIES.map((entry) => {
                const isDirectActive = route === entry.id;
                const hasActiveChild = entry.children?.some((c) => c.id === route);
                const isExpanded = expandedGroups[entry.id];
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className={`ef-rail__item-btn ${isDirectActive ? 'is-active' : ''}`}
                      onClick={() => {
                        setRoute(entry.id);
                        if (entry.children && !isExpanded) {
                          setExpandedGroups((p) => ({ ...p, [entry.id]: true }));
                        }
                      }}
                    >
                      <span className="ef-rail__icon">
                        <span className="ef-rail__num">{entry.num}</span>
                        {entry.icon}
                      </span>
                      <span className="ef-rail__label">
                        <span>{entry.label}</span>
                        {entry.tag ? (
                          <span className="ef-rail__tag">{entry.tag}</span>
                        ) : entry.children ? (
                          <span
                            role="presentation"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedGroups((p) => ({ ...p, [entry.id]: !p[entry.id] }));
                            }}
                            style={{ display: 'inline-flex', padding: 2 }}
                          >
                            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </span>
                        ) : null}
                      </span>
                    </button>

                    {entry.children && (isExpanded || hasActiveChild) && (
                      <div className="ef-rail__sublist">
                        {entry.children.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            className={`ef-rail__item-btn ef-rail__item-btn--sub ${route === sub.id ? 'is-active' : ''}`}
                            onClick={() => setRoute(sub.id)}
                            title={sub.label}
                          >
                            <span className="ef-rail__icon" style={{ width: 40 }}>
                              {sub.icon}
                            </span>
                            <span className="ef-rail__label">
                              <span>{sub.label}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Bottom Utility Capsule Pill (Endfield signature morph) */}
        <div className="ef-rail__bottom">
          <div className="ef-rail__util" aria-label="快捷系統工具">
            <button
              type="button"
              className="ef-rail__util-btn"
              onClick={() => {
                const next = theme === 'light' ? 'dark' : 'light';
                setTheme(next);
                pushToast(next === 'light' ? '已切換至高明度純白主調' : '已切換至暗黑影院模式', 'signal');
              }}
              title="切換白／黑極性"
            >
              <span className="ef-rail__util-ico">{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</span>
              <span className="ef-rail__label">{theme === 'light' ? '切換暗黑模式' : '切換純白主調'}</span>
            </button>

            <button
              type="button"
              className="ef-rail__util-btn"
              onClick={() => {
                setGridOn((g) => !g);
                pushToast(!gridOn ? '已顯示 32px 工程藍圖網格' : '已隱藏背景工程網格', 'protocol');
              }}
              title="切換工程網格"
            >
              <span className="ef-rail__util-ico"><Grid3x3 size={16} /></span>
              <span className="ef-rail__label">{gridOn ? '隱藏工程網格' : '顯示工程網格'}</span>
            </button>

            <button
              type="button"
              className="ef-rail__util-btn"
              onClick={() => setRailPinned((p) => !p)}
              title="釘選或收合側欄"
            >
              <span className="ef-rail__util-ico">
                {railPinned ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
              </span>
              <span className="ef-rail__label">{railPinned ? '解除側欄釘選' : '釘選展開側欄'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className={`plt-shell ${railPinned ? 'is-rail-pinned' : ''}`}>
        <div className="plt-topbar-sticky">
          <header className="plt-topbar">
          <div className="plt-topbar__left">
            <span className="plt-topbar__title">{meta.zh}</span>
            <span className="plt-topbar__crumb">{meta.en}</span>
          </div>

          <div className="plt-topbar__right">
            {/* Unified Company Quick Filter (No isolated workspace switch) */}
            <div className="ef-segmented plt-company-seg plt-company-seg-desktop" role="tablist" aria-label="公司快篩">
              {COMPANIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={companyFilter === c}
                  className={`ef-segmented__item ${companyFilter === c ? 'is-active' : ''}`}
                  onClick={() => setCompanyFilter(c)}
                >
                  {c === '全部' ? '三間公司' : c}
                </button>
              ))}
            </div>

            {/* Active Operator Quick Switcher (Linked to Staff Accounts) */}
            <div className="ef-popover-wrap" ref={opWrapRef}>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 34, padding: '0 12px 0 24px' }}
                onClick={() => setOpMenuOpen((o) => !o)}
                aria-expanded={opMenuOpen}
              >
                <UserCheck size={14} />
                <span>{currentOperator.name}</span>
                <span className="ef-mono plt-topbar__role" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                  {currentOperator.role}
                </span>
              </button>
              <div
                className={`ef-popover ${opMenuOpen ? 'is-open' : ''}`}
                style={{ left: 'auto', right: 0, minWidth: 268 }}
                role="menu"
                aria-hidden={!opMenuOpen}
              >
                <div style={{ padding: '6px 10px', borderBottom: '1px solid var(--ef-border-subtle)', fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
                  切換當前操作員（測試維修主管審核／個人參與紀錄）
                </div>
                {featuredOperators.map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    role="menuitem"
                    className={`ef-popover__item ${op.id === currentOperator.id ? 'is-active' : ''}`}
                    onClick={() => {
                      setCurrentOperatorId(op.id);
                      setOpMenuOpen(false);
                      pushToast(`已切換操作員：${op.name}（${op.role}）`, 'protocol');
                    }}
                  >
                    <span>
                      {op.name}
                      <span style={{ marginLeft: 6, fontWeight: 400, color: 'var(--ef-ink-muted)', fontSize: '0.75rem' }}>
                        {op.title}
                      </span>
                    </span>
                    <span className="ef-mono" style={{ fontSize: '0.72rem' }}>{op.role}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Polarity Switch */}
            <div className="ef-segmented plt-company-seg" role="tablist" aria-label="色彩極性">
              <button
                type="button"
                className={`ef-segmented__item ${theme === 'light' ? 'is-active' : ''}`}
                onClick={() => setTheme('light')}
                title="純白主調"
              >
                白
              </button>
              <button
                type="button"
                className={`ef-segmented__item ${theme === 'dark' ? 'is-active' : ''}`}
                onClick={() => setTheme('dark')}
                title="暗黑影院"
              >
                黑
              </button>
            </div>
          </div>
          </header>

          <div className="ef-chromabar" aria-hidden="true" />
        </div>

        <main className={route === 'map' ? 'plt-main plt-main--fullbleed' : 'plt-main'}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (<768px) */}
      <nav className="plt-mobile-nav" aria-label="行動端主導覽">
        <button
          type="button"
          className={`plt-mobile-nav__btn ${route === 'news' ? 'is-active' : ''}`}
          onClick={() => setRoute('news')}
        >
          <Bell size={18} />
          <span>消息</span>
        </button>
        <button
          type="button"
          className={`plt-mobile-nav__btn ${route === 'fleet' || route === 'engines' ? 'is-active' : ''}`}
          onClick={() => setRoute('fleet')}
        >
          <Truck size={18} />
          <span>機械</span>
        </button>
        <button
          type="button"
          className={`plt-mobile-nav__btn ${route === 'map' ? 'is-active' : ''}`}
          onClick={() => setRoute('map')}
        >
          <MapPin size={18} />
          <span>分佈</span>
        </button>
        <button
          type="button"
          className={`plt-mobile-nav__btn ${route === 'maintenance' ? 'is-active' : ''}`}
          onClick={() => setRoute('maintenance')}
        >
          <Wrench size={18} />
          <span>維修</span>
        </button>
        <button
          type="button"
          className={`plt-mobile-nav__btn ${mobileMoreOpen ? 'is-active' : ''}`}
          onClick={() => setMobileMoreOpen(true)}
        >
          <Menu size={18} />
          <span>全部</span>
        </button>
      </nav>

      {/* Mobile Bottom Action Sheet for All 9+2 Modules & Company Filter */}
      {mobileMoreOpen && (
        <div
          className="ef-drawer-backdrop is-open"
          role="dialog"
          aria-modal="true"
          aria-label="全部模組導覽"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMoreOpen(false);
          }}
        >
          <div className="ef-drawer">
            <div className="ef-modal__header">
              <div className="plt-row">
                <Building2 size={16} />
                <strong>機械部全模組導覽（建榮 · 鑽達 · 永峰）</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setMobileMoreOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div>
                <div className="ef-label" style={{ marginBottom: 6 }}>公司快速篩選</div>
                <div className="ef-segmented" style={{ width: '100%' }}>
                  {COMPANIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      style={{ flex: 1 }}
                      className={`ef-segmented__item ${companyFilter === c ? 'is-active' : ''}`}
                      onClick={() => setCompanyFilter(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="plt-grid-2" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {(Object.keys(ROUTE_TITLES) as NavRoute[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`ef-card-action ${route === r ? 'is-active' : ''}`}
                    style={{ padding: '10px 12px' }}
                    onClick={() => {
                      setRoute(r);
                      setMobileMoreOpen(false);
                    }}
                  >
                    <strong style={{ fontSize: '0.86rem' }}>{ROUTE_TITLES[r].zh}</strong>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global HD Technical Drawing Viewer Modal */}
      <TechDrawingViewerModal drawing={previewDrawing} onClose={() => setPreviewDrawing(null)} />

      {/* Endfield Toast Stack */}
      <div className="ef-toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`ef-toast ef-toast--${t.type}`}>
            <span className="ef-toast__bar" />
            <span style={{ fontSize: 'var(--ef-text-sm)' }}>{t.message}</span>
            <button
              type="button"
              className="ef-btn ef-btn--ghost ef-btn--sm"
              style={{ color: '#ffffff', minHeight: 26, padding: '0 6px' }}
              onClick={() => dismissToast(t.id)}
              aria-label="關閉通知"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </>
  );
};
