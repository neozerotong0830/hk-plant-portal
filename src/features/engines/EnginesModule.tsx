import React, { useMemo, useState } from 'react';
import { ArrowLeft, LayoutGrid, Link2, Search, Table2, X } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type { EngineAsset, EngineStatus } from '../../types/domain';
import { EngineDetailDrawer } from './EngineDetailDrawer';

const PAGE_SIZE = 18;

export const EnginesModule: React.FC = () => {
  const { engines, machines, companyFilter, setRoute, mountEngine, dismountEngine, updateEngineStatus } = usePlatform();

  const [statusFilter, setStatusFilter] = useState<'全部' | EngineStatus>('全部');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [activeEngineId, setActiveEngineId] = useState<string | null>(null);
  const [mountTargetEngineId, setMountTargetEngineId] = useState<string | null>(null);
  const [selectedHostId, setSelectedHostId] = useState<string>('');
  const [mountNote, setMountNote] = useState<string>('');

  const activeEngine = useMemo(
    () => (activeEngineId ? engines.find((e) => e.id === activeEngineId) || null : null),
    [engines, activeEngineId]
  );

  const mountTargetEngine = useMemo(
    () => (mountTargetEngineId ? engines.find((e) => e.id === mountTargetEngineId) || null : null),
    [engines, mountTargetEngineId]
  );

  const scopedEngines = useMemo(
    () => (companyFilter === '全部' ? engines : engines.filter((e) => e.company === companyFilter)),
    [engines, companyFilter]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedEngines.filter((e) => {
      if (statusFilter !== '全部' && e.status !== statusFilter) return false;
      if (
        q &&
        !e.code.toLowerCase().includes(q) &&
        !e.brand.toLowerCase().includes(q) &&
        !e.model.toLowerCase().includes(q) &&
        !(e.hostMachineCode || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedEngines, statusFilter, query]);

  const eligibleHosts = useMemo(
    () => machines.filter((m) => m.supportsEngine && !m.mountedEngineId && m.status !== '報廢').slice(0, 80),
    [machines]
  );

  const openMountModalFor = (eng: EngineAsset) => {
    setMountTargetEngineId(eng.id);
    setSelectedHostId(eligibleHosts[0]?.id || '');
    setMountNote('');
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const mountedCount = scopedEngines.filter((e) => e.status === '已掛載').length;
  const standbyCount = scopedEngines.filter((e) => e.status === '庫存待命').length;
  const repairCount = scopedEngines.filter((e) => e.status === '維修中').length;

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">02-A // DIESEL ENGINE REGISTRY</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">引擎管理（機械總覽子功能）</h1>
          </div>
          <p className="plt-page-head__desc">
            獨立追蹤柴油引擎庫存待命、掛載至可裝引擎機械及拆卸回庫；宿主機械打卡機鐘時自動同步累加引擎總時數並寫入履歷
          </p>
        </div>
        <div className="plt-row">
          <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setRoute('fleet')}>
            <ArrowLeft size={14} /> 返回機械總覽
          </button>
          <div className="ef-segmented">
            <button type="button" className={`ef-segmented__item ${viewMode === 'table' ? 'is-active' : ''}`} onClick={() => setViewMode('table')}>
              <Table2 size={14} style={{ marginRight: 4, verticalAlign: '-2px' }} /> 數據表格
            </button>
            <button type="button" className={`ef-segmented__item ${viewMode === 'cards' ? 'is-active' : ''}`} onClick={() => setViewMode('cards')}>
              <LayoutGrid size={14} style={{ marginRight: 4, verticalAlign: '-2px' }} /> 引擎摘要卡
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="plt-kpi-grid">
        <div className="plt-kpi-card plt-kpi-card--signal">
          <span className="plt-kpi-card__label">在冊引擎總數</span>
          <span className="plt-kpi-card__value">{scopedEngines.length}</span>
          <span className="plt-kpi-card__sub">CAT / Cummins / Hino / Isuzu</span>
        </div>
        <div className="plt-kpi-card plt-kpi-card--nominal">
          <span className="plt-kpi-card__label">已掛載服役中</span>
          <span className="plt-kpi-card__value">{mountedCount}</span>
          <span className="plt-kpi-card__sub">隨宿主機鐘自動同步累計</span>
        </div>
        <div className="plt-kpi-card">
          <span className="plt-kpi-card__label">庫存待命（可調撥）</span>
          <span className="plt-kpi-card__value">{standbyCount}</span>
          <span className="plt-kpi-card__sub">藍地總廠引擎倉試車合格</span>
        </div>
        <div className="plt-kpi-card plt-kpi-card--hazard">
          <span className="plt-kpi-card__label">拆檢 / 維修中</span>
          <span className="plt-kpi-card__value">{repairCount}</span>
          <span className="plt-kpi-card__sub">大修車間及外部校泵</span>
        </div>
      </div>

      {/* Status Tabs + Search */}
      <div className="ef-subtabs" role="tablist">
        {(['全部', '已掛載', '庫存待命', '維修中'] as const).map((st, idx) => (
          <React.Fragment key={st}>
            {idx > 0 && <span className="ef-subtabs__divider" aria-hidden="true" />}
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === st}
              className={`ef-subtab ${statusFilter === st ? 'is-active' : ''}`}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
            >
              <span className="ef-subtab__label">{st === '全部' ? '全部引擎' : st}</span>
              <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
            </button>
          </React.Fragment>
        ))}
      </div>

      <div>
        <div className="ef-table-toolbar">
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 340 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
            <input
              type="search"
              className="ef-input"
              style={{ minHeight: 38, padding: '6px 12px 6px 34px', fontSize: 'var(--ef-text-sm)' }}
              placeholder="搜尋引擎編號、廠商、型號或宿主機號..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <span className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
            共 {filtered.length} 台引擎
          </span>
        </div>

        {viewMode === 'table' ? (
          <div className="ef-table-wrap">
            <table className="ef-table">
              <thead>
                <tr>
                  <th>引擎編號</th>
                  <th>廠商</th>
                  <th>型號</th>
                  <th>功率 / 排放標準</th>
                  <th>所屬公司</th>
                  <th>目前狀態</th>
                  <th>宿主機械</th>
                  <th className="is-highlight">累計機鐘</th>
                  <th>快捷調撥</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((e) => (
                  <tr key={e.id} style={{ cursor: 'pointer' }} onClick={() => setActiveEngineId(e.id)}>
                    <td className="ef-mono" style={{ fontWeight: 700 }}>{e.code}</td>
                    <td className="plt-nowrap"><strong>{e.brand}</strong></td>
                    <td className="ef-mono">{e.model}</td>
                    <td>
                      <span className="ef-mono" style={{ fontWeight: 700 }}>{e.powerKw} kW</span>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>{e.emissionTier}</div>
                    </td>
                    <td><span className="plt-company-pill">{e.company}</span></td>
                    <td>
                      <span className={`ef-status ${e.status === '維修中' ? 'ef-status--hazard' : ''}`}>
                        <span className="ef-status__dot" style={e.status === '庫存待命' ? { backgroundColor: 'var(--ef-protocol)' } : undefined} />
                        <span>{e.status}</span>
                      </span>
                    </td>
                    <td className="ef-mono" style={{ fontWeight: 700 }}>
                      {e.hostMachineCode || <span style={{ color: 'var(--ef-ink-muted)', fontWeight: 400 }}>藍地總廠待命</span>}
                    </td>
                    <td className="ef-mono" style={{ fontWeight: 700 }}>{e.totalHours.toLocaleString()} hr</td>
                    <td onClick={(ev) => ev.stopPropagation()}>
                      {e.status === '庫存待命' ? (
                        <button
                          type="button"
                          className="ef-btn ef-btn--signal ef-btn--sm"
                          style={{ minHeight: 30, padding: '0 10px', fontSize: '0.76rem' }}
                          onClick={() => openMountModalFor(e)}
                        >
                          <Link2 size={13} /> 掛載上機
                        </button>
                      ) : e.hostMachineCode ? (
                        <button
                          type="button"
                          className="ef-btn ef-btn--light ef-btn--sm"
                          style={{ minHeight: 30, padding: '0 10px 0 22px', fontSize: '0.76rem' }}
                          onClick={() => dismountEngine(e.id)}
                        >
                          拆卸回庫
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ef-btn ef-btn--light ef-btn--sm"
                          style={{ minHeight: 30, padding: '0 10px 0 22px', fontSize: '0.76rem' }}
                          onClick={() => updateEngineStatus(e.id, '庫存待命')}
                        >
                          檢修完成待命
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="plt-dossier-grid">
            {pageRows.map((e) => (
              <article key={e.id} className={`ef-data-card ${e.status === '維修中' ? 'ef-data-card--hazard' : ''}`} style={{ cursor: 'pointer' }} onClick={() => setActiveEngineId(e.id)}>
                <div className="ef-data-card__head">
                  <span className="ef-data-card__code">{e.code} · {e.company}</span>
                  <span className="ef-data-card__state">{e.status}</span>
                </div>
                <div className="ef-data-card__body">
                  <h3 className="ef-data-card__title">{e.brand} {e.model}</h3>
                  <div className="ef-data-card__sector">// {e.location} · {e.emissionTier}</div>
                  <div className="ef-data-card__grid">
                    <div className="ef-data-card__cell"><span className="ef-data-card__cell-k">功率</span><span className="ef-data-card__cell-v">{e.powerKw} kW</span></div>
                    <div className="ef-data-card__cell"><span className="ef-data-card__cell-k">宿主</span><span className="ef-data-card__cell-v">{e.hostMachineCode || '待命'}</span></div>
                    <div className="ef-data-card__cell"><span className="ef-data-card__cell-k">機鐘</span><span className="ef-data-card__cell-v">{e.totalHours.toLocaleString()}h</span></div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="ef-table-footer">
          <span className="ef-mono" style={{ color: 'var(--ef-ink-secondary)' }}>
            PAGE {String(safePage).padStart(2, '0')} / {String(totalPages).padStart(2, '0')}
          </span>
          <div className="plt-row">
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>&lt;</button>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>&gt;</button>
          </div>
        </div>
      </div>

      <EngineDetailDrawer
        engine={activeEngine}
        onClose={() => setActiveEngineId(null)}
        onOpenMountModal={openMountModalFor}
      />

      {/* Mount Engine Modal UI */}
      {mountTargetEngine && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMountTargetEngineId(null);
          }}
        >
          <div className="ef-modal">
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ ENGINE MOUNT // {mountTargetEngine.code} ]</div>
                <strong>掛載引擎至可裝引擎的機械</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setMountTargetEngineId(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="ef-kv ef-kv--yellow">
                <span className="ef-kv__key">待掛載引擎</span>
                <span className="ef-kv__val">{mountTargetEngine.code} · {mountTargetEngine.brand} {mountTargetEngine.model}</span>
              </div>
              <div className="ef-field">
                <label className="ef-label">選擇目標宿主機械（已自動濾除不支援或已有引擎之機械）</label>
                <EfFilterSelect
                  ariaLabel="選擇目標宿主機械"
                  hideIcon
                  fullWidth
                  value={selectedHostId || eligibleHosts[0]?.id || ''}
                  onChange={setSelectedHostId}
                  options={eligibleHosts.map((m) => ({
                    value: m.id,
                    label: `${m.code} — ${m.typeName} ${m.model}`,
                    meta: `${m.company} · ${m.siteName}`,
                  }))}
                />
              </div>
              <div className="ef-field">
                <label className="ef-label">裝機備註</label>
                <input
                  className="ef-input"
                  value={mountNote}
                  onChange={(e) => setMountNote(e.target.value)}
                  placeholder="例如：於藍地車間完成對中及負載試機"
                />
              </div>
            </div>
            <div className="ef-modal__footer">
              <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setMountTargetEngineId(null)}>取消</button>
              <button
                type="button"
                className="ef-btn ef-btn--tactical ef-btn--sm"
                onClick={() => {
                  const hostId = selectedHostId || eligibleHosts[0]?.id;
                  if (hostId && mountEngine(mountTargetEngine.id, hostId, mountNote)) {
                    setMountTargetEngineId(null);
                  }
                }}
              >
                確認掛載上機
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
