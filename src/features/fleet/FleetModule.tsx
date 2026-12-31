import React, { useEffect, useMemo, useState } from 'react';
import { Cog, Edit3, LayoutGrid, Layers, Plus, Search, Table2 } from 'lucide-react';
import { CATEGORY_META } from '../../data/machineCatalog';
import { usePlatform } from '../../context/PlatformContext';
import type { EngineeringCategory, MachineAsset, MachineStatus, MachineTypeDef } from '../../types/domain';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import { MachineDetailPage } from './MachineDetailPage';
import { MachineFormModal } from './MachineFormModal';
import { MachineTypeFormModal } from './MachineTypeFormModal';

const PAGE_SIZE = 20;

export const FleetModule: React.FC = () => {
  const { machines, machineTypes, companyFilter, setRoute, intent, clearIntent } = usePlatform();

  const [fleetScope, setFleetScope] = useState<'all' | 'by-type'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [categoryFilter, setCategoryFilter] = useState<'全部' | EngineeringCategory>('全部');
  const [selectedTypeId, setSelectedTypeId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'全部' | MachineStatus>('全部');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'code' | 'totalHours'>('code');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [activeMachineId, setActiveMachineId] = useState<string | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MachineAsset | null>(null);
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<MachineTypeDef | null>(null);

  useEffect(() => {
    if (intent.fleetMachineId) {
      setActiveMachineId(intent.fleetMachineId);
      clearIntent('fleetMachineId');
    }
  }, [intent.fleetMachineId, clearIntent]);

  const activeMachine = useMemo(
    () => (activeMachineId ? machines.find((m) => m.id === activeMachineId) || null : null),
    [machines, activeMachineId]
  );

  const companyMachines = useMemo(
    () => (companyFilter === '全部' ? machines : machines.filter((m) => m.company === companyFilter)),
    [machines, companyFilter]
  );

  const countsByType = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of companyMachines) {
      map[m.typeId] = (map[m.typeId] || 0) + 1;
    }
    return map;
  }, [companyMachines]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companyMachines
      .filter((m) => {
        if (categoryFilter !== '全部' && m.category !== categoryFilter) return false;
        if (selectedTypeId !== 'all' && m.typeId !== selectedTypeId) return false;
        if (statusFilter !== '全部' && m.status !== statusFilter) return false;
        if (
          q &&
          !m.code.toLowerCase().includes(q) &&
          !m.typeName.toLowerCase().includes(q) &&
          !m.typeCode.toLowerCase().includes(q) &&
          !m.brand.toLowerCase().includes(q) &&
          !m.model.toLowerCase().includes(q) &&
          !m.siteName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'totalHours') {
          return sortAsc ? a.totalHours - b.totalHours : b.totalHours - a.totalHours;
        }
        return sortAsc ? a.code.localeCompare(b.code) : b.code.localeCompare(a.code);
      });
  }, [companyMachines, categoryFilter, selectedTypeId, statusFilter, query, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const visibleCatalog = useMemo(
    () => (categoryFilter === '全部' ? machineTypes : machineTypes.filter((t) => t.category === categoryFilter)),
    [machineTypes, categoryFilter]
  );

  const catCounts = useMemo(
    () => ({
      BP: machineTypes.filter((t) => t.category === 'BP').length,
      DTH: machineTypes.filter((t) => t.category === 'DTH').length,
      SI: machineTypes.filter((t) => t.category === 'SI').length,
      General: machineTypes.filter((t) => t.category === 'General').length,
    }),
    [machineTypes]
  );

  const toggleSort = (key: 'code' | 'totalHours') => {
    if (sortBy === key) setSortAsc((s) => !s);
    else {
      setSortBy(key);
      setSortAsc(key === 'code');
    }
  };

  if (activeMachine) {
    return (
      <MachineDetailPage
        machine={activeMachine}
        onBack={() => setActiveMachineId(null)}
        onNavigateEngine={() => {
          setActiveMachineId(null);
          setRoute('engines');
        }}
      />
    );
  }

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">02 // HEAVY PLANT FLEET</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">機械總覽名冊</h1>
          </div>
          <p className="plt-page-head__desc">
            共 {companyMachines.length.toLocaleString()} 台大型機械 · 涵蓋 {machineTypes.length} 類機種（BP {catCounts.BP} / DTH {catCounts.DTH} / SI {catCounts.SI} / General {catCounts.General}），點擊任一設備開啟 4 分頁單機詳細檔案
          </p>
        </div>
        <div className="plt-row">
          <div className="ef-segmented" role="tablist" aria-label="名冊視圖範圍">
            <button
              type="button"
              className={`ef-segmented__item ${fleetScope === 'all' ? 'is-active' : ''}`}
              onClick={() => {
                setFleetScope('all');
                setSelectedTypeId('all');
                setPage(1);
              }}
            >
              全機隊檢視
            </button>
            <button
              type="button"
              className={`ef-segmented__item ${fleetScope === 'by-type' ? 'is-active' : ''}`}
              onClick={() => setFleetScope('by-type')}
            >
              <Layers size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
              按 {machineTypes.length} 機種分類
            </button>
          </div>
          <button
            type="button"
            className="ef-btn ef-btn--striped ef-btn--sm"
            onClick={() => setRoute('engines')}
          >
            <Cog size={14} /> 引擎管理（子功能）
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--light ef-btn--sm"
            onClick={() => {
              setEditingType(null);
              setTypeModalOpen(true);
            }}
          >
            <Plus size={14} /> 新增機種
          </button>
          <button
            type="button"
            className="ef-btn ef-btn--tactical ef-btn--sm"
            onClick={() => {
              setEditingMachine(null);
              setFormModalOpen(true);
            }}
          >
            <Plus size={14} /> 新增機械
          </button>
        </div>
      </div>

      {/* Engineering Category Shifting-Text Tabs */}
      <div className="plt-row" style={{ justifyContent: 'space-between' }}>
        <div className="ef-subtabs" role="tablist" aria-label="四大工程類別篩選">
          {(['全部', 'BP', 'DTH', 'SI', 'General'] as const).map((cat, idx) => (
            <React.Fragment key={cat}>
              {idx > 0 && <span className="ef-subtabs__divider" aria-hidden="true" />}
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === cat}
                className={`ef-subtab ${categoryFilter === cat ? 'is-active' : ''}`}
                style={{ minWidth: 96, padding: '0 20px' }}
                onClick={() => {
                  setCategoryFilter(cat);
                  setSelectedTypeId('all');
                  setPage(1);
                }}
              >
                <span className="ef-subtab__label">
                  {cat === '全部' ? '全部類別' : CATEGORY_META[cat].fullLabel}
                </span>
                <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="ef-segmented" role="tablist" aria-label="顯示模式切換">
          <button
            type="button"
            className={`ef-segmented__item ${viewMode === 'table' ? 'is-active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <Table2 size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} /> 數據表格
          </button>
          <button
            type="button"
            className={`ef-segmented__item ${viewMode === 'cards' ? 'is-active' : ''}`}
            onClick={() => setViewMode('cards')}
          >
            <LayoutGrid size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} /> 設備摘要卡
          </button>
        </div>
      </div>

      {/* Expandable Machine-Type Catalog Selector when in 'by-type' Scope */}
      {fleetScope === 'by-type' && (
        <section className="ef-panel" style={{ padding: 14 }}>
          <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <strong>選擇機種分類（{visibleCatalog.length} 類 · 點擊卡片篩選，點右側圖示編輯機種）</strong>
            <div className="plt-row" style={{ gap: 8 }}>
              {selectedTypeId !== 'all' && (
                <button type="button" className="ef-btn ef-btn--ghost ef-btn--sm" onClick={() => setSelectedTypeId('all')}>
                  清除機種篩選
                </button>
              )}
              <button
                type="button"
                className="ef-btn ef-btn--signal ef-btn--sm"
                style={{ minHeight: 30, padding: '0 10px', fontSize: '0.76rem' }}
                onClick={() => {
                  setEditingType(null);
                  setTypeModalOpen(true);
                }}
              >
                <Plus size={13} /> 新增機種
              </button>
            </div>
          </div>
          <div className="plt-type-rail">
            {visibleCatalog.map((t) => (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                className={`plt-type-tile ${selectedTypeId === t.id ? 'is-active' : ''}`}
                onClick={() => {
                  setSelectedTypeId(selectedTypeId === t.id ? 'all' : t.id);
                  setPage(1);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedTypeId(selectedTypeId === t.id ? 'all' : t.id);
                    setPage(1);
                  }
                }}
              >
                <div className="plt-row" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <span className={`plt-cat-tag plt-cat-tag--${t.category}`}>{t.displayCode}</span>
                  <div className="plt-row" style={{ gap: 4 }}>
                    <span className="ef-mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      {countsByType[t.id] || 0} 台
                    </span>
                    <button
                      type="button"
                      className="ef-btn ef-btn--ghost ef-btn--sm"
                      style={{ minHeight: 22, padding: '0 4px', color: 'var(--ef-ink-secondary)' }}
                      title={`編輯機種：${t.displayCode} ${t.name}`}
                      aria-label={`編輯機種 ${t.displayCode} ${t.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingType(t);
                        setTypeModalOpen(true);
                      }}
                    >
                      <Edit3 size={12} />
                    </button>
                  </div>
                </div>
                <strong style={{ fontSize: '0.84rem' }}>{t.name}</strong>
                <span className="ef-mono" style={{ fontSize: '0.68rem', color: 'var(--ef-ink-muted)' }}>
                  {t.usesHyphen ? `例 ${t.code}-01` : `例 ${t.code}01`}
                  {t.supportsEngine ? ' · 可掛引擎' : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Status Toolbar */}
      <div>
        <div className="ef-table-toolbar">
          <div className="plt-row" style={{ flex: 1, minWidth: 260 }}>
            <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: 380 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
              <input
                type="search"
                className="ef-input"
                style={{ minHeight: 38, padding: '6px 12px 6px 34px', fontSize: 'var(--ef-text-sm)' }}
                placeholder="搜尋機號 (AC01 / SD-01)、機種、廠商、型號或地盤..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <EfFilterSelect<'全部' | MachineStatus>
              ariaLabel="運作狀態篩選"
              prefix="狀態"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
              options={[
                { value: '全部', label: '全部運作狀態' },
                { value: '服役中', label: '服役中', meta: 'ACTIVE' },
                { value: '維修中', label: '維修中', meta: 'REPAIR' },
                { value: '報廢', label: '報廢', meta: 'SCRAP' },
              ]}
            />
          </div>
          <span className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
            符合 {filtered.length.toLocaleString()} / {companyMachines.length.toLocaleString()} 台機械
          </span>
        </div>

        {/* Mode 1: High-Density Endfield Data Table */}
        {viewMode === 'table' ? (
          <div className="ef-table-wrap">
            <table className="ef-table">
              <thead>
                <tr>
                  <th
                    className={`is-sortable ${sortBy === 'code' ? 'is-sorted' : ''}`}
                    aria-sort={sortBy === 'code' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                    onClick={() => toggleSort('code')}
                  >
                    <span className="ef-sort-wrap">
                      <span>機械編號</span>
                      <span className="ef-sort-icons"><span className="ef-sort-icons__up">▲</span><span className="ef-sort-icons__down">▼</span></span>
                    </span>
                  </th>
                  <th>機種</th>
                  <th>廠商</th>
                  <th>型號</th>
                  <th>所屬公司</th>
                  <th>工程類別</th>
                  <th>目前位置</th>
                  <th
                    className={`is-highlight is-sortable ${sortBy === 'totalHours' ? 'is-sorted' : ''}`}
                    aria-sort={sortBy === 'totalHours' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                    onClick={() => toggleSort('totalHours')}
                  >
                    <span className="ef-sort-wrap">
                      <span>累計機鐘</span>
                      <span className="ef-sort-icons"><span className="ef-sort-icons__up">▲</span><span className="ef-sort-icons__down">▼</span></span>
                    </span>
                  </th>
                  <th>運作狀態</th>
                  <th>證書合規燈號</th>
                  <th>管理</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((m) => (
                  <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => setActiveMachineId(m.id)}>
                    <td className="ef-mono" style={{ fontWeight: 700 }}>
                      {m.code}
                      {m.mountedEngineCode && (
                        <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--ef-ink-muted)', fontWeight: 500 }}>
                          引擎 {m.mountedEngineCode}
                        </span>
                      )}
                    </td>
                    <td>
                      <strong>{m.typeName}</strong>
                      <span className="ef-mono" style={{ marginLeft: 5, fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                        ({m.typeCode})
                      </span>
                    </td>
                    <td className="plt-nowrap"><strong>{m.brand}</strong></td>
                    <td className="ef-mono">{m.model}</td>
                    <td><span className="plt-company-pill">{m.company}</span></td>
                    <td>
                      <span className={`plt-cat-tag plt-cat-tag--${m.category}`}>
                        {CATEGORY_META[m.category].code}
                      </span>
                    </td>
                    <td>{m.siteName}</td>
                    <td className="ef-mono" style={{ fontWeight: 700 }}>
                      {m.supportsMeter ? `${m.totalHours.toLocaleString()} hr` : '—'}
                    </td>
                    <td>
                      <span className={`ef-status ${m.status === '維修中' ? 'ef-status--hazard' : m.status === '報廢' ? 'ef-status--danger' : ''}`}>
                        <span className="ef-status__dot" />
                        <span>{m.status}</span>
                      </span>
                    </td>
                    <td>
                      <span className={`plt-light ${m.compliance === '合規' ? 'plt-light--ok' : m.compliance === '即將到期' ? 'plt-light--warn' : 'plt-light--expired'}`}>
                        <span className="plt-light__dot" />
                        <span>{m.compliance}</span>
                      </span>
                    </td>
                    <td className="plt-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="ef-btn ef-btn--light ef-btn--sm"
                        style={{ minHeight: 28, padding: '0 10px 0 20px', fontSize: '0.74rem' }}
                        onClick={() => {
                          setEditingMachine(m);
                          setFormModalOpen(true);
                        }}
                      >
                        <Edit3 size={12} /> 編輯
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          /* Mode 2: Authentic Endfield Dossier Summary Cards */
          <div className="plt-dossier-grid">
            {pageRows.map((m) => {
              const cardStatusCls =
                m.status === '報廢' || m.compliance === '已過期'
                  ? 'ef-data-card--danger'
                  : m.status === '維修中' || m.compliance === '即將到期'
                    ? 'ef-data-card--hazard'
                    : '';
              return (
                <article
                  key={m.id}
                  className={`ef-data-card ${cardStatusCls}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setActiveMachineId(m.id)}
                >
                  <div className="ef-data-card__head">
                    <span className="ef-data-card__code">
                      {m.code}
                      <span style={{ opacity: 0.7, fontWeight: 500 }}>· {m.company}</span>
                    </span>
                    <span className="ef-data-card__state">{m.status}</span>
                  </div>
                  <div className="ef-data-card__body">
                    <div className="ef-data-card__title-row">
                      <div>
                        <h3 className="ef-data-card__title">{m.typeName} · {m.brand} {m.model}</h3>
                        <div className="ef-data-card__sector">// {m.siteName} · {CATEGORY_META[m.category].fullLabel}</div>
                      </div>
                      <span className={`plt-light ${m.compliance === '合規' ? 'plt-light--ok' : m.compliance === '即將到期' ? 'plt-light--warn' : 'plt-light--expired'}`}>
                        <span className="plt-light__dot" />
                        {m.compliance}
                      </span>
                    </div>
                    <div className="ef-chromabar" style={{ width: 84 }} />
                    <div className="ef-data-card__grid">
                      <div className="ef-data-card__cell">
                        <span className="ef-data-card__cell-k">累計機鐘</span>
                        <span className="ef-data-card__cell-v">{m.supportsMeter ? `${m.totalHours.toLocaleString()}h` : '不適用'}</span>
                      </div>
                      <div className="ef-data-card__cell">
                        <span className="ef-data-card__cell-k">掛載引擎</span>
                        <span className="ef-data-card__cell-v">{m.mountedEngineCode || (m.supportsEngine ? '空槽' : '無槽')}</span>
                      </div>
                      <div className="ef-data-card__cell">
                        <span className="ef-data-card__cell-k">出廠年份</span>
                        <span className="ef-data-card__cell-v">{m.year}</span>
                      </div>
                    </div>
                    <div className="plt-row" style={{ justifyContent: 'flex-end', marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="ef-btn ef-btn--light ef-btn--sm"
                        style={{ minHeight: 28, padding: '0 10px 0 20px', fontSize: '0.74rem' }}
                        onClick={() => {
                          setEditingMachine(m);
                          setFormModalOpen(true);
                        }}
                      >
                        <Edit3 size={12} /> 編輯機械
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        <div className="ef-table-footer">
          <span className="ef-mono" style={{ color: 'var(--ef-ink-secondary)' }}>
            PAGE {String(safePage).padStart(2, '0')} / {String(totalPages).padStart(2, '0')} · 每頁 {PAGE_SIZE} 筆
          </span>
          <div className="plt-row">
            <button
              type="button"
              className="ef-circle-btn"
              style={{ width: 34, height: 34 }}
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="上一頁"
            >
              &lt;
            </button>
            <button
              type="button"
              className="ef-circle-btn"
              style={{ width: 34, height: 34 }}
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="下一頁"
            >
              &gt;
            </button>
          </div>
        </div>
      </div>

      <MachineFormModal
        open={formModalOpen}
        machine={editingMachine}
        defaultTypeId={selectedTypeId !== 'all' ? selectedTypeId : undefined}
        onClose={() => {
          setFormModalOpen(false);
          setEditingMachine(null);
        }}
        onSaved={(saved) => {
          if (!editingMachine) {
            setCategoryFilter('全部');
            setSelectedTypeId('all');
            setStatusFilter('全部');
            setQuery(saved.code);
            setPage(1);
          }
        }}
      />

      <MachineTypeFormModal
        open={typeModalOpen}
        machineType={editingType}
        defaultCategory={categoryFilter !== '全部' ? categoryFilter : 'BP'}
        onClose={() => {
          setTypeModalOpen(false);
          setEditingType(null);
        }}
        onSaved={(saved) => {
          setFleetScope('by-type');
          setCategoryFilter(saved.category);
          setSelectedTypeId(saved.id);
          setPage(1);
        }}
        onDeleted={(deletedId) => {
          if (selectedTypeId === deletedId) setSelectedTypeId('all');
        }}
      />
    </div>
  );
};
