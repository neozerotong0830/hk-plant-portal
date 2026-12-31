import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Gauge,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type {
  CompanyName,
  MaintenanceRecord,
  MaintenanceStatus,
  MaintenanceTargetType,
  ReplacedPart,
} from '../../types/domain';
import { calculateMeterUpdate } from '../../utils/meterCalc';
import { splitWorkHours } from '../../utils/workHours';

const PAGE_SIZE = 16;

interface StagingMeterRow {
  machineId: string;
  code: string;
  name: string;
  siteName: string;
  prevGauge: number;
  currentTotalHours: number;
  mountedEngineCode: string | null;
  newGaugeInput: string;
  oldResidualInput: string;
}

export const MaintenanceModule: React.FC = () => {
  const {
    maintenanceRecords,
    meterLogs,
    machines,
    engines,
    auxiliaryAssets,
    sites,
    staff,
    companyFilter,
    currentOperator,
    intent,
    clearIntent,
    saveMaintenanceRecord,
    resumeMaintenanceRecord,
    reviewMaintenanceRecord,
    recordMeterReadings,
    pushToast,
  } = usePlatform();

  const [activeTab, setActiveTab] = useState<'repair' | 'meter'>('repair');

  // Tab 01 filters
  const [targetFilter, setTargetFilter] = useState<'全部' | MaintenanceTargetType>('全部');
  const [statusFilter, setStatusFilter] = useState<'全部' | MaintenanceStatus>('全部');
  const [onlyMine, setOnlyMine] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  // New / Draft Work Order Modal state
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [newOrderTargetType, setNewOrderTargetType] = useState<MaintenanceTargetType>('機械');
  const [newTargetCode, setNewTargetCode] = useState('CC01');
  const [newFaultSummary, setNewFaultSummary] = useState('');
  const [newWorkDesc, setNewWorkDesc] = useState('');
  const [newStartTime, setNewStartTime] = useState('2026-12-30T21:00');
  const [newEndTime, setNewEndTime] = useState('2026-12-31T09:30');
  const [selectedTechIds, setSelectedTechIds] = useState<string[]>(() => {
    const techs = staff.filter((s) => s.role === '前線技工').slice(0, 2).map((s) => s.id);
    return techs.length > 0 ? techs : [currentOperator.id];
  });
  const [newParts, setNewParts] = useState<ReplacedPart[]>([
    { id: 'pt-init-1', partNo: 'HYD-HOSE-350', partName: '350 bar 四層鋼絲液壓油管', qty: 2, unit: '條' },
  ]);

  // Resume ("續做") Modal state
  const [resumeRecordId, setResumeRecordId] = useState<string | null>(null);
  const [resumeStart, setResumeStart] = useState('2026-12-31T08:30');
  const [resumeEnd, setResumeEnd] = useState('2026-12-31T19:30');
  const [resumeNote, setResumeNote] = useState('');
  const [resumePartNo, setResumePartNo] = useState('');
  const [resumePartName, setResumePartName] = useState('');
  const [resumePartQty, setResumePartQty] = useState('1');

  // Supervisor Review Modal state
  const [reviewRecordId, setReviewRecordId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [restoreActiveOnApprove, setRestoreActiveOnApprove] = useState(true);

  const resumeRecord = useMemo(
    () => (resumeRecordId ? maintenanceRecords.find((r) => r.id === resumeRecordId) || null : null),
    [maintenanceRecords, resumeRecordId]
  );
  const reviewRecord = useMemo(
    () => (reviewRecordId ? maintenanceRecords.find((r) => r.id === reviewRecordId) || null : null),
    [maintenanceRecords, reviewRecordId]
  );

  // Tab 02 Meter Clock-in state
  const [siteBatchId, setSiteBatchId] = useState(sites[0]?.id || '');
  const [singleSearch, setSingleSearch] = useState('');
  const [stagingRows, setStagingRows] = useState<StagingMeterRow[]>(() =>
    machines
      .filter((m) => m.supportsMeter && m.siteId === sites[0]?.id)
      .slice(0, 5)
      .map((m, idx) => ({
        machineId: m.id,
        code: m.code,
        name: `${m.typeName} · ${m.model}`,
        siteName: m.siteName,
        prevGauge: m.lastGaugeReading,
        currentTotalHours: m.totalHours,
        mountedEngineCode: m.mountedEngineCode,
        newGaugeInput: idx === 2 ? String(42) : String(m.lastGaugeReading + 12),
        oldResidualInput: '',
      }))
  );

  // Consume cross-module intents (from MachineDetailPage / EngineDetailDrawer)
  useEffect(() => {
    if (intent.maintenanceTab) {
      setActiveTab(intent.maintenanceTab === 'meter' ? 'meter' : 'repair');
      clearIntent('maintenanceTab');
    }
    if (intent.newWorkOrderTarget) {
      setActiveTab('repair');
      setNewOrderTargetType(intent.newWorkOrderTarget.targetType);
      setNewTargetCode(intent.newWorkOrderTarget.targetCode);
      setNewFaultSummary('');
      setNewWorkDesc('');
      setNewOrderOpen(true);
      clearIntent('newWorkOrderTarget');
    }
    if (intent.meterTargetMachineId) {
      const target = machines.find((m) => m.id === intent.meterTargetMachineId && m.supportsMeter);
      setActiveTab('meter');
      if (target) {
        setStagingRows((prev) => {
          if (prev.some((r) => r.machineId === target.id)) return prev;
          return [
            {
              machineId: target.id,
              code: target.code,
              name: `${target.typeName} · ${target.model}`,
              siteName: target.siteName,
              prevGauge: target.lastGaugeReading,
              currentTotalHours: target.totalHours,
              mountedEngineCode: target.mountedEngineCode,
              newGaugeInput: '',
              oldResidualInput: '',
            },
            ...prev,
          ];
        });
      }
      clearIntent('meterTargetMachineId');
    }
  }, [intent, machines, clearIntent]);

  // Live split calculation previews
  const newOrderSplit = useMemo(() => splitWorkHours(newStartTime, newEndTime), [newStartTime, newEndTime]);
  const resumeSplit = useMemo(() => splitWorkHours(resumeStart, resumeEnd), [resumeStart, resumeEnd]);

  // Eligible asset catalog for New Order target autocomplete
  const targetOptions = useMemo(() => {
    if (newOrderTargetType === '機械') {
      return machines.map((m) => ({
        code: m.code,
        name: `${m.typeName} · ${m.model}`,
        company: m.company,
        siteName: m.siteName,
      }));
    }
    if (newOrderTargetType === '引擎') {
      return engines.map((e) => ({
        code: e.code,
        name: `${e.brand} ${e.model}`,
        company: e.company,
        siteName: e.location,
      }));
    }
    return auxiliaryAssets
      .filter((a) => a.kind === newOrderTargetType)
      .map((a) => ({
        code: a.code,
        name: `${a.categoryName} · ${a.name}`,
        company: a.company,
        siteName: a.siteName,
      }));
  }, [newOrderTargetType, machines, engines, auxiliaryAssets]);

  const matchedTarget = useMemo(
    () => targetOptions.find((t) => t.code.toUpperCase() === newTargetCode.trim().toUpperCase()) || null,
    [targetOptions, newTargetCode]
  );

  const technicianPool = useMemo(
    () => staff.filter((s) => s.accountActive && (s.role === '前線技工' || s.role === '維修主管' || s.role === '工程師')),
    [staff]
  );

  const toggleTechId = (id: string) => {
    setSelectedTechIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const handleSaveNewOrder = (status: MaintenanceStatus) => {
    const code = newTargetCode.trim().toUpperCase();
    if (!code) {
      pushToast('請輸入維修對象編號', 'danger');
      return;
    }
    if (!newFaultSummary.trim()) {
      pushToast('請填寫故障現象與維修摘要', 'danger');
      return;
    }
    if (newOrderSplit.totalHours <= 0 && status !== '草稿') {
      pushToast('收工時間必須晚於開工時間', 'danger');
      return;
    }
    const chosenStaff = staff.filter((s) => selectedTechIds.includes(s.id));
    const techIds = chosenStaff.length > 0 ? chosenStaff.map((s) => s.id) : [currentOperator.id];
    const techNames = chosenStaff.length > 0 ? chosenStaff.map((s) => s.name) : [currentOperator.name];
    const cleanParts = newParts.filter((p) => p.partNo.trim() || p.partName.trim());

    saveMaintenanceRecord({
      targetType: newOrderTargetType,
      targetCode: matchedTarget?.code || code,
      targetName: matchedTarget?.name || `${newOrderTargetType} ${code}`,
      company: (matchedTarget?.company || (companyFilter === '全部' ? '建榮' : companyFilter)) as CompanyName,
      siteName: matchedTarget?.siteName || sites[0]?.shortName || '藍地總廠',
      faultSummary: newFaultSummary.trim(),
      workDescription: newWorkDesc.trim() || newFaultSummary.trim(),
      status,
      sessions: [
        {
          id: `ses-${Date.now()}`,
          startTime: newStartTime,
          endTime: newEndTime,
          regularHours: newOrderSplit.regularHours,
          overtimeHours: newOrderSplit.overtimeHours,
          note: '初次開單施工時段',
        },
      ],
      totalRegularHours: newOrderSplit.regularHours,
      totalOvertimeHours: newOrderSplit.overtimeHours,
      technicianIds: techIds,
      technicianNames: techNames,
      parts: cleanParts,
    });
    setNewOrderOpen(false);
    setNewFaultSummary('');
    setNewWorkDesc('');
  };

  const handleSubmitResume = (submitForReview: boolean) => {
    if (!resumeRecord) return;
    if (resumeSplit.totalHours <= 0) {
      pushToast('續做完成時間必須晚於開始時間', 'danger');
      return;
    }
    const extraParts: ReplacedPart[] =
      resumePartNo.trim() || resumePartName.trim()
        ? [
            {
              id: `pt-${Date.now()}`,
              partNo: resumePartNo.trim() || 'SPARE-MISC',
              partName: resumePartName.trim() || '續做更換耗材',
              qty: Math.max(1, Number(resumePartQty) || 1),
              unit: '件',
            },
          ]
        : [];
    resumeMaintenanceRecord(
      resumeRecord.id,
      {
        id: `ses-${Date.now()}`,
        startTime: resumeStart,
        endTime: resumeEnd,
        regularHours: resumeSplit.regularHours,
        overtimeHours: resumeSplit.overtimeHours,
        note: resumeNote.trim() || '續做施工時段',
      },
      extraParts,
      resumeNote,
      submitForReview
    );
    setResumeRecordId(null);
    setResumeNote('');
    setResumePartNo('');
    setResumePartName('');
    setResumePartQty('1');
  };

  const handleSubmitMeterBatch = () => {
    const ready = stagingRows
      .filter((r) => r.newGaugeInput.trim() !== '' && Number.isFinite(Number(r.newGaugeInput)) && Number(r.newGaugeInput) >= 0)
      .map((r) => ({
        machineId: r.machineId,
        newGauge: Number(r.newGaugeInput),
        oldGaugeFinalResidual: r.oldResidualInput.trim() !== '' ? Math.max(0, Number(r.oldResidualInput) || 0) : 0,
      }));

    if (ready.length === 0) {
      pushToast('請至少為一台機械輸入有效的新錶讀數', 'danger');
      return;
    }

    const res = recordMeterReadings(ready);
    if (res.recordedCount > 0) {
      // Refresh staging rows prevGauge/totalHours to updated values and clear submitted inputs
      const submittedMap = new Map(ready.map((x) => [x.machineId, x]));
      setStagingRows((prev) =>
        prev.map((row) => {
          const item = submittedMap.get(row.machineId);
          if (!item) return row;
          const calc = calculateMeterUpdate({
            prevGauge: row.prevGauge,
            currentTotalHours: row.currentTotalHours,
            newGauge: item.newGauge,
            oldGaugeFinalResidual: item.oldGaugeFinalResidual,
          });
          return {
            ...row,
            prevGauge: calc.newGaugeNormalized,
            currentTotalHours: calc.totalHoursAfter,
            newGaugeInput: '',
            oldResidualInput: '',
          };
        })
      );
      pushToast(
        `已完成 ${res.recordedCount} 台機鐘打卡${res.replacedCount > 0 ? `（自動判定換新錶 ${res.replacedCount} 台）` : ''}${res.syncedEngineCount > 0 ? `，已同步累加 ${res.syncedEngineCount} 台掛載引擎機鐘` : ''}`,
        'signal'
      );
    }
  };

  const scopedMaint = useMemo(
    () => (companyFilter === '全部' ? maintenanceRecords : maintenanceRecords.filter((r) => r.company === companyFilter)),
    [maintenanceRecords, companyFilter]
  );

  const filteredMaint = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedMaint.filter((r) => {
      if (targetFilter !== '全部' && r.targetType !== targetFilter) return false;
      if (statusFilter !== '全部' && r.status !== statusFilter) return false;
      if (onlyMine && !r.technicianIds.includes(currentOperator.id)) return false;
      if (dateFrom && r.createdAt.slice(0, 10) < dateFrom) return false;
      if (
        q &&
        !r.ticketNo.toLowerCase().includes(q) &&
        !r.targetCode.toLowerCase().includes(q) &&
        !r.faultSummary.toLowerCase().includes(q) &&
        !r.siteName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedMaint, targetFilter, statusFilter, onlyMine, dateFrom, query, currentOperator.id]);

  const totalPages = Math.max(1, Math.ceil(filteredMaint.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredMaint.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const draftCount = scopedMaint.filter((r) => r.status === '草稿').length;
  const ongoingCount = scopedMaint.filter((r) => r.status === '進行中').length;
  const pendingCount = scopedMaint.filter((r) => r.status === '待審核').length;
  const canApprove = currentOperator.role === '維修主管' || currentOperator.role === '部門主管';

  const loadSiteBatchPreview = () => {
    const siteMachines = machines
      .filter((m) => m.supportsMeter && m.siteId === siteBatchId && (companyFilter === '全部' || m.company === companyFilter))
      .slice(0, 40);
    setStagingRows(
      siteMachines.map((m) => ({
        machineId: m.id,
        code: m.code,
        name: `${m.typeName} · ${m.model}`,
        siteName: m.siteName,
        prevGauge: m.lastGaugeReading,
        currentTotalHours: m.totalHours,
        mountedEngineCode: m.mountedEngineCode,
        newGaugeInput: '',
        oldResidualInput: '',
      }))
    );
    const sObj = sites.find((s) => s.id === siteBatchId);
    pushToast(`已載入地盤「${sObj?.code} ${sObj?.shortName}」共 ${siteMachines.length} 台可記機鐘機械`, 'signal');
  };

  const addSingleMachineToStaging = (code: string) => {
    const found = machines.find((m) => m.code.toLowerCase() === code.trim().toLowerCase() && m.supportsMeter);
    if (!found) {
      pushToast('找不到相符且支援機鐘打卡的機械編號', 'danger');
      return;
    }
    if (stagingRows.some((r) => r.machineId === found.id)) {
      pushToast(`${found.code} 已在打卡清單中`, 'protocol');
      return;
    }
    setStagingRows((prev) => [
      {
        machineId: found.id,
        code: found.code,
        name: `${found.typeName} · ${found.model}`,
        siteName: found.siteName,
        prevGauge: found.lastGaugeReading,
        currentTotalHours: found.totalHours,
        mountedEngineCode: found.mountedEngineCode,
        newGaugeInput: '',
        oldResidualInput: '',
      },
      ...prev,
    ]);
    setSingleSearch('');
  };

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">07 // MAINTENANCE &amp; METER LOGS</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">維修及機鐘紀錄</h1>
          </div>
          <p className="plt-page-head__desc">
            承載 {scopedMaint.length.toLocaleString()} 筆歷史維修紀錄（08:00–18:00 跨日正班／加班自動拆算、續做與維修主管審核）及地盤批次機鐘打卡同步
          </p>
        </div>
        <div className="plt-row">
          {activeTab === 'repair' && (
            <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={() => setNewOrderOpen(true)}>
              <Plus size={14} /> 新增維修工單 / 草稿
            </button>
          )}
        </div>
      </div>

      {/* Endfield Shifting-Text 2-Tab Switcher */}
      <div className="ef-subtabs" role="tablist" aria-label="維修與機鐘分頁">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'repair'}
          className={`ef-subtab ${activeTab === 'repair' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('repair')}
        >
          <span className="ef-subtab__label">
            <Wrench size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            分頁 01 · 維修紀錄（{scopedMaint.length.toLocaleString()}）
          </span>
          <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
        </button>
        <span className="ef-subtabs__divider" aria-hidden="true" />
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'meter'}
          className={`ef-subtab ${activeTab === 'meter' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('meter')}
        >
          <span className="ef-subtab__label">
            <Gauge size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            分頁 02 · 機鐘打卡（同步引擎）
          </span>
          <span className="ef-subtab__badge" aria-hidden="true">&gt;</span>
        </button>
      </div>

      {/* ===================== TAB 01: 維修紀錄 ===================== */}
      {activeTab === 'repair' && (
        <>
          <div className="plt-kpi-grid">
            <div className="plt-kpi-card">
              <span className="plt-kpi-card__label">草稿暫存</span>
              <span className="plt-kpi-card__value">{draftCount}</span>
              <span className="plt-kpi-card__sub">可隨時繼續補填零件與工時</span>
            </div>
            <div className="plt-kpi-card plt-kpi-card--signal">
              <span className="plt-kpi-card__label">未結案（進行中 / 可續做）</span>
              <span className="plt-kpi-card__value">{ongoingCount}</span>
              <span className="plt-kpi-card__sub">支援跨日多段施工續做累計</span>
            </div>
            <div className="plt-kpi-card plt-kpi-card--hazard">
              <span className="plt-kpi-card__label">待維修主管審核</span>
              <span className="plt-kpi-card__value">{pendingCount}</span>
              <span className="plt-kpi-card__sub">
                當前身份：{currentOperator.name}（{canApprove ? '具審核權限' : '僅檢視'}）
              </span>
            </div>
            <div className="plt-kpi-card plt-kpi-card--nominal">
              <span className="plt-kpi-card__label">總維修檔案量</span>
              <span className="plt-kpi-card__value">{scopedMaint.length.toLocaleString()}</span>
              <span className="plt-kpi-card__sub">機械 / 引擎 / 地盤工具 / 電器</span>
            </div>
          </div>

          <div>
            <div className="ef-table-toolbar">
              <div className="plt-row" style={{ flex: 1 }}>
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 280 }}>
                  <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
                  <input
                    type="search"
                    className="ef-input"
                    style={{ minHeight: 38, padding: '6px 12px 6px 34px', fontSize: 'var(--ef-text-sm)' }}
                    placeholder="搜尋工單號、機號、故障摘要..."
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <EfFilterSelect<'全部' | MaintenanceTargetType>
                  ariaLabel="對象類型篩選"
                  prefix="對象"
                  value={targetFilter}
                  onChange={(v) => {
                    setTargetFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: '全部', label: '全部對象類型' },
                    { value: '機械', label: '機械' },
                    { value: '引擎', label: '引擎' },
                    { value: '地盤工具', label: '地盤工具' },
                    { value: '電器', label: '電器' },
                  ]}
                />
                <EfFilterSelect<'全部' | MaintenanceStatus>
                  ariaLabel="工單狀態篩選"
                  prefix="工單"
                  value={statusFilter}
                  onChange={(v) => {
                    setStatusFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: '全部', label: '全部工單狀態' },
                    { value: '草稿', label: '草稿' },
                    { value: '進行中', label: '進行中（可續做）' },
                    { value: '待審核', label: '待審核' },
                    { value: '已審核', label: '已審核' },
                    { value: '退回補件', label: '退回補件' },
                  ]}
                />
                <input
                  type="date"
                  className="ef-input ef-mono"
                  style={{ width: 'auto', minHeight: 38, padding: '6px 10px', fontSize: 'var(--ef-text-sm)' }}
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  title="起始日期"
                />
                <label className="ef-switch" style={{ minHeight: 38 }}>
                  <input type="checkbox" checked={onlyMine} onChange={(e) => { setOnlyMine(e.target.checked); setPage(1); }} />
                  <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>個人參與紀錄 ({currentOperator.name})</span>
                </label>
              </div>
              <span className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
                符合 {filteredMaint.length.toLocaleString()} 筆
              </span>
            </div>

            <div className="ef-table-wrap">
              <table className="ef-table">
                <thead>
                  <tr>
                    <th>工單編號</th>
                    <th>對象與編號</th>
                    <th>所屬公司 / 地盤</th>
                    <th>故障摘要與零件</th>
                    <th className="is-highlight">正班 / 加班工時</th>
                    <th>參與技工</th>
                    <th>工單狀態</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => (
                    <tr key={r.id}>
                      <td className="ef-mono" style={{ fontWeight: 700 }}>
                        {r.ticketNo}
                        <div style={{ fontSize: '0.7rem', color: 'var(--ef-ink-muted)', fontWeight: 400 }}>{r.createdAt}</div>
                      </td>
                      <td>
                        <span className="ef-news-card__cat" style={{ marginRight: 6 }}>{r.targetType}</span>
                        <strong className="ef-mono">{r.targetCode}</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>{r.targetName}</div>
                      </td>
                      <td>
                        <span className="plt-company-pill">{r.company}</span>
                        <div style={{ fontSize: '0.74rem', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>{r.siteName}</div>
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        <div style={{ fontWeight: 600 }}>{r.faultSummary}</div>
                        {r.parts.length > 0 && (
                          <div style={{ fontSize: '0.73rem', color: 'var(--ef-ink-muted)', marginTop: 2 }}>
                            零件：{r.parts.map((p) => `${p.partName}×${p.qty}`).join('、')}
                          </div>
                        )}
                      </td>
                      <td className="ef-mono">
                        <strong>正 {r.totalRegularHours}h</strong>
                        <span style={{ marginLeft: 6, color: r.totalOvertimeHours > 0 ? 'var(--ef-hazard)' : 'var(--ef-ink-muted)', fontWeight: 700 }}>
                          加 {r.totalOvertimeHours}h
                        </span>
                        <div style={{ fontSize: '0.68rem', color: 'var(--ef-ink-muted)' }}>{r.sessions.length} 段施工</div>
                      </td>
                      <td className="plt-nowrap" style={{ fontSize: '0.8rem' }}>{r.technicianNames.join('、')}</td>
                      <td className="plt-nowrap">
                        <span className={`ef-status ${r.status === '待審核' || r.status === '進行中' ? 'ef-status--hazard' : r.status === '退回補件' ? 'ef-status--danger' : ''}`}>
                          <span className="ef-status__dot" style={r.status === '草稿' ? { backgroundColor: '#808080' } : undefined} />
                          <span>{r.status}</span>
                        </span>
                      </td>
                      <td>
                        <div className="plt-row" style={{ gap: 6 }}>
                          {(r.status === '進行中' || r.status === '草稿' || r.status === '退回補件') && (
                            <button
                              type="button"
                              className="ef-btn ef-btn--light ef-btn--sm"
                              style={{ minHeight: 28, padding: '0 9px 0 20px', fontSize: '0.74rem' }}
                              onClick={() => {
                                setResumeRecordId(r.id);
                                setResumeNote('');
                              }}
                            >
                              <PlayCircle size={12} /> 續做
                            </button>
                          )}
                          {r.status === '待審核' && (
                            <button
                              type="button"
                              className="ef-btn ef-btn--signal ef-btn--sm"
                              style={{ minHeight: 28, padding: '0 9px', fontSize: '0.74rem' }}
                              onClick={() => {
                                setReviewRecordId(r.id);
                                setReviewNote('');
                              }}
                            >
                              <UserCheck size={12} /> 主管審核
                            </button>
                          )}
                          {r.status === '已審核' && (
                            <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                              {r.reviewedBy} 核准
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ef-table-footer">
              <span className="ef-mono">PAGE {String(safePage).padStart(2, '0')} / {String(totalPages).padStart(2, '0')}</span>
              <div className="plt-row">
                <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>&lt;</button>
                <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>&gt;</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===================== TAB 02: 機鐘打卡 ===================== */}
      {activeTab === 'meter' && (
        <div className="plt-stack">
          <div className="ef-panel plt-stack" style={{ padding: 16 }}>
            <div className="plt-row" style={{ justifyContent: 'space-between' }}>
              <div>
                <strong style={{ fontSize: '1rem' }}>批次及單台機鐘打卡工作台</strong>
                <div style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>
                  支援單台加入或按地盤一鍵批次載入；當新錶讀數低於上次錶面時，系統自動判定「換新錶」並安全累加總機鐘，同時自動同步累加掛載引擎機鐘
                </div>
              </div>
              <button
                type="button"
                className="ef-btn ef-btn--signal ef-btn--sm"
                onClick={handleSubmitMeterBatch}
              >
                <CheckCircle2 size={14} /> 提交全部機鐘打卡（{stagingRows.filter((r) => r.newGaugeInput.trim() !== '').length} / {stagingRows.length} 台）
              </button>
            </div>

            <div className="plt-row" style={{ gap: 12, paddingTop: 6, borderTop: '1px solid var(--ef-border-subtle)' }}>
              {/* Batch Load by Site */}
              <div className="plt-row" style={{ flex: '1 1 320px' }}>
                <EfFilterSelect
                  ariaLabel="選擇批次載入地盤"
                  prefix="地盤"
                  value={siteBatchId}
                  onChange={setSiteBatchId}
                  fullWidth
                  minMenuWidth={300}
                  options={sites.map((s) => ({
                    value: s.id,
                    label: `${s.code} ${s.shortName} — ${s.name}`,
                    meta: s.district,
                  }))}
                />
                <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={loadSiteBatchPreview}>
                  按地盤一鍵批次載入
                </button>
              </div>

              {/* Single Add */}
              <div className="plt-row" style={{ flex: '1 1 260px' }}>
                <input
                  list="meter-machine-codes"
                  className="ef-input ef-mono"
                  style={{ flex: 1, minHeight: 40, padding: '6px 12px', fontSize: 'var(--ef-text-sm)' }}
                  placeholder="輸入單台機號加入（如 CC01、SD-01）..."
                  value={singleSearch}
                  onChange={(e) => setSingleSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addSingleMachineToStaging(singleSearch);
                  }}
                />
                <datalist id="meter-machine-codes">
                  {machines.filter((m) => m.supportsMeter).slice(0, 120).map((m) => (
                    <option key={m.id} value={m.code}>{m.typeName} · {m.siteName}</option>
                  ))}
                </datalist>
                <button
                  type="button"
                  className="ef-btn ef-btn--light ef-btn--sm"
                  onClick={() => addSingleMachineToStaging(singleSearch)}
                >
                  加入單台
                </button>
              </div>
            </div>

            <div className="ef-table-wrap">
              <table className="ef-table">
                <thead>
                  <tr>
                    <th>機械編號</th>
                    <th>機種與型號</th>
                    <th>地盤</th>
                    <th>上次錶面讀數</th>
                    <th className="is-highlight">本次輸入錶面讀數</th>
                    <th>系統自動判定 / 增量</th>
                    <th>連動引擎同步</th>
                    <th>移除</th>
                  </tr>
                </thead>
                <tbody>
                  {stagingRows.map((row) => {
                    const hasVal = row.newGaugeInput.trim() !== '';
                    const calc = hasVal
                      ? calculateMeterUpdate({
                          prevGauge: row.prevGauge,
                          currentTotalHours: row.currentTotalHours,
                          newGauge: Number(row.newGaugeInput),
                          oldGaugeFinalResidual: Number(row.oldResidualInput) || 0,
                        })
                      : null;
                    const isReplaced = Boolean(calc?.valid && calc.isGaugeReplaced);
                    const delta = calc?.valid ? calc.deltaHours : 0;
                    return (
                      <tr key={row.machineId}>
                        <td className="ef-mono" style={{ fontWeight: 700 }}>{row.code}</td>
                        <td>{row.name}</td>
                        <td className="plt-nowrap">{row.siteName}</td>
                        <td className="ef-mono">
                          {row.prevGauge.toLocaleString()} hr
                          <div style={{ fontSize: '0.68rem', color: 'var(--ef-ink-muted)' }}>累計 {row.currentTotalHours.toLocaleString()}h</div>
                        </td>
                        <td>
                          <input
                            type="number"
                            className={`ef-input ef-mono ${isReplaced ? 'is-error' : ''}`}
                            style={{ minHeight: 34, padding: '4px 10px', maxWidth: 140 }}
                            placeholder="輸入讀數"
                            value={row.newGaugeInput}
                            onChange={(e) =>
                              setStagingRows((prev) =>
                                prev.map((r) => (r.machineId === row.machineId ? { ...r, newGaugeInput: e.target.value } : r))
                              )
                            }
                          />
                          {isReplaced && (
                            <input
                              type="number"
                              className="ef-input ef-mono"
                              style={{ minHeight: 26, padding: '2px 8px', maxWidth: 140, marginTop: 4, fontSize: '0.72rem' }}
                              placeholder="舊錶尾數 (選填)"
                              value={row.oldResidualInput}
                              onChange={(e) =>
                                setStagingRows((prev) =>
                                  prev.map((r) => (r.machineId === row.machineId ? { ...r, oldResidualInput: e.target.value } : r))
                                )
                              }
                            />
                          )}
                        </td>
                        <td>
                          {!calc ? (
                            <span style={{ color: 'var(--ef-ink-muted)', fontSize: '0.78rem' }}>待輸入讀數</span>
                          ) : !calc.valid ? (
                            <span style={{ color: 'var(--ef-danger)', fontSize: '0.78rem' }}>{calc.error}</span>
                          ) : isReplaced ? (
                            <div style={{ color: 'var(--ef-danger)', fontWeight: 700, fontSize: '0.8rem' }}>
                              <span className="plt-row" style={{ gap: 5 }}>
                                <AlertTriangle size={14} /> 自動判定「換新錶」 · +{delta} hr
                              </span>
                              <div className="ef-mono" style={{ fontSize: '0.7rem', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>
                                累加後總機鐘：{calc.totalHoursAfter.toLocaleString()} hr
                              </div>
                            </div>
                          ) : (
                            <div>
                              <span className="ef-mono" style={{ color: 'var(--ef-nominal)', fontWeight: 700 }}>
                                正常累計 +{delta} hr
                              </span>
                              <div className="ef-mono" style={{ fontSize: '0.7rem', color: 'var(--ef-ink-muted)' }}>
                                總計 {calc.totalHoursAfter.toLocaleString()} hr
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="ef-mono plt-nowrap" style={{ fontSize: '0.78rem' }}>
                          {row.mountedEngineCode ? (
                            <span style={{ display: 'inline-block', padding: '2px 7px', background: 'var(--ef-signal-soft)', border: '1px solid var(--ef-border-ink)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {row.mountedEngineCode} {delta > 0 ? `+${delta}h` : '同步待命'}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--ef-ink-muted)' }}>無掛載引擎</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ef-btn ef-btn--ghost ef-btn--sm"
                            onClick={() => setStagingRows((prev) => prev.filter((r) => r.machineId !== row.machineId))}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Meter Reading History */}
          <div>
            <div className="ef-table-toolbar">
              <strong>近期機鐘打卡與引擎同步紀錄（最新 15 筆）</strong>
              <span className="ef-mono" style={{ fontSize: '0.78rem', color: 'var(--ef-ink-muted)' }}>
                自動記錄「換新錶」標記與宿主同步履歷
              </span>
            </div>
            <div className="ef-table-wrap">
              <table className="ef-table ef-table--compact">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>機械編號</th>
                    <th>公司 / 地盤</th>
                    <th>上次讀數</th>
                    <th>新錶讀數</th>
                    <th className="is-highlight">增量</th>
                    <th>狀態 / 同步引擎</th>
                    <th>抄錶員</th>
                  </tr>
                </thead>
                <tbody>
                  {meterLogs.slice(0, 15).map((log) => (
                    <tr key={log.id}>
                      <td className="ef-mono">{log.date}</td>
                      <td className="ef-mono" style={{ fontWeight: 700 }}>{log.assetCode}</td>
                      <td>{log.company} · {log.siteName}</td>
                      <td className="ef-mono">{log.prevGauge.toLocaleString()}</td>
                      <td className="ef-mono" style={{ fontWeight: 700 }}>{log.newGauge.toLocaleString()}</td>
                      <td className="ef-mono" style={{ fontWeight: 700, color: 'var(--ef-nominal)' }}>+{log.deltaHours}h</td>
                      <td>
                        {log.isGaugeReplaced && (
                          <span className="ef-news-card__cat" style={{ background: 'var(--ef-danger)', color: '#fff', marginRight: 6 }}>
                            換新錶
                          </span>
                        )}
                        {log.syncedEngineCode ? (
                          <span className="ef-mono" style={{ fontSize: '0.74rem' }}>同步 {log.syncedEngineCode}</span>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>—</span>
                        )}
                      </td>
                      <td>{log.recordedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* New Maintenance Order Modal (Full 08:00-18:00 Split, Multi-Tech, Dynamic Parts, Draft/Ongoing/Submit) */}
      {newOrderOpen && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewOrderOpen(false);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(740px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ WORK ORDER // NEW MAINTENANCE ]</div>
                <strong>建立維修紀錄（支援草稿保存與跨日 08:00–18:00 工時自動拆算）</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setNewOrderOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="plt-grid-2">
                <div className="ef-field">
                  <label className="ef-label">維修對象類型</label>
                  <EfFilterSelect<MaintenanceTargetType>
                    ariaLabel="維修對象類型"
                    hideIcon
                    fullWidth
                    value={newOrderTargetType}
                    onChange={(v) => {
                      setNewOrderTargetType(v);
                      setNewTargetCode('');
                    }}
                    options={[
                      { value: '機械', label: `機械（${machines.length} 台）` },
                      { value: '引擎', label: `引擎（${engines.length} 台）` },
                      { value: '地盤工具', label: `地盤工具（${auxiliaryAssets.filter((a) => a.kind === '地盤工具').length} 台）` },
                      { value: '電器', label: `電器（${auxiliaryAssets.filter((a) => a.kind === '電器').length} 件）` },
                    ]}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">
                    <span>選擇設備編號 *</span>
                    <span className="ef-label__meta">{matchedTarget ? `${matchedTarget.company} · ${matchedTarget.siteName}` : '支援自動補全'}</span>
                  </label>
                  <input
                    list="wo-target-options"
                    className="ef-input ef-mono"
                    value={newTargetCode}
                    onChange={(e) => setNewTargetCode(e.target.value)}
                    placeholder="輸入機號／引擎／工具或電器編號..."
                  />
                  <datalist id="wo-target-options">
                    {targetOptions.slice(0, 160).map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.name} ({opt.company} · {opt.siteName})
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="ef-field">
                <label className="ef-label">故障現象與維修摘要 *</label>
                <input
                  className="ef-input"
                  value={newFaultSummary}
                  onChange={(e) => setNewFaultSummary(e.target.value)}
                  placeholder="例如：主捲揚液壓油封滲漏緊急搶修"
                />
              </div>

              <div className="ef-field">
                <label className="ef-label">檢修步驟與處理說明</label>
                <textarea
                  className="ef-input"
                  rows={2}
                  value={newWorkDesc}
                  onChange={(e) => setNewWorkDesc(e.target.value)}
                  placeholder="記錄拆檢結果、油壓測試數據或待料項目..."
                />
              </div>

              {/* Live 08:00-18:00 Auto Split Box */}
              <div className="ef-panel" style={{ padding: 12, borderLeft: '4px solid var(--ef-signal)' }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <strong className="plt-row" style={{ gap: 6 }}>
                    <Clock size={15} /> 施工時間段（自動依每日 08:00–18:00 拆算正班／加班）
                  </strong>
                  <span className="ef-mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: newOrderSplit.totalHours > 0 ? 'var(--ef-ink-primary)' : 'var(--ef-danger)' }}>
                    {newOrderSplit.totalHours > 0
                      ? `即時拆算：正班 ${newOrderSplit.regularHours}h · 加班 ${newOrderSplit.overtimeHours}h（共 ${newOrderSplit.totalHours}h）`
                      : '時間區間無效'}
                  </span>
                </div>
                <div className="plt-grid-2">
                  <div className="ef-field">
                    <label className="ef-label">開工時間</label>
                    <input
                      type="datetime-local"
                      className="ef-input ef-mono"
                      value={newStartTime}
                      onChange={(e) => setNewStartTime(e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label">收工時間</label>
                    <input
                      type="datetime-local"
                      className="ef-input ef-mono"
                      value={newEndTime}
                      onChange={(e) => setNewEndTime(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="ef-field">
                <label className="ef-label">複選參與技工（已選 {selectedTechIds.length} 人 · 連動人員管理）</label>
                <div className="plt-row" style={{ gap: 6, maxHeight: 92, overflowY: 'auto' }}>
                  {technicianPool.slice(0, 16).map((tech) => (
                    <label key={tech.id} className="plt-company-pill" style={{ cursor: 'pointer', gap: 6, padding: '5px 10px' }}>
                      <input
                        type="checkbox"
                        className="ef-checkbox"
                        checked={selectedTechIds.includes(tech.id)}
                        onChange={() => toggleTechId(tech.id)}
                      />
                      <span>{tech.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="ef-field">
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <label className="ef-label" style={{ margin: 0 }}>更換零件明細（{newParts.length} 項）</label>
                  <button
                    type="button"
                    className="ef-btn ef-btn--light ef-btn--sm"
                    style={{ minHeight: 26, padding: '0 8px 0 18px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setNewParts((prev) => [
                        ...prev,
                        { id: `pt-${Date.now()}`, partNo: '', partName: '', qty: 1, unit: '件' },
                      ])
                    }
                  >
                    <Plus size={12} /> 新增零件
                  </button>
                </div>
                <div className="plt-stack" style={{ gap: 6 }}>
                  {newParts.map((pt) => (
                    <div key={pt.id} className="plt-row" style={{ gap: 6 }}>
                      <input
                        className="ef-input ef-mono"
                        style={{ flex: 1, minHeight: 34 }}
                        value={pt.partNo}
                        onChange={(e) =>
                          setNewParts((prev) => prev.map((x) => (x.id === pt.id ? { ...x, partNo: e.target.value } : x)))
                        }
                        placeholder="零件編號"
                      />
                      <input
                        className="ef-input"
                        style={{ flex: 1.6, minHeight: 34 }}
                        value={pt.partName}
                        onChange={(e) =>
                          setNewParts((prev) => prev.map((x) => (x.id === pt.id ? { ...x, partName: e.target.value } : x)))
                        }
                        placeholder="零件名稱"
                      />
                      <input
                        type="number"
                        min={1}
                        className="ef-input ef-mono"
                        style={{ width: 76, minHeight: 34 }}
                        value={pt.qty}
                        onChange={(e) =>
                          setNewParts((prev) =>
                            prev.map((x) => (x.id === pt.id ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x))
                          )
                        }
                      />
                      <button
                        type="button"
                        className="ef-btn ef-btn--ghost ef-btn--sm"
                        style={{ minHeight: 32, padding: '0 6px', color: 'var(--ef-danger)' }}
                        onClick={() => setNewParts((prev) => prev.filter((x) => x.id !== pt.id))}
                        aria-label="移除零件"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="ef-modal__footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                onClick={() => handleSaveNewOrder('草稿')}
              >
                <FileEdit size={14} /> 保存為草稿
              </button>
              <div className="plt-row">
                <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => handleSaveNewOrder('進行中')}>
                  存為進行中（可續做）
                </button>
                <button
                  type="button"
                  className="ef-btn ef-btn--tactical ef-btn--sm"
                  onClick={() => handleSaveNewOrder('待審核')}
                >
                  提交送審
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resume ("續做") Modal */}
      {resumeRecord && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResumeRecordId(null);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(620px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ RESUME WORK // {resumeRecord.ticketNo} ]</div>
                <strong>未結案工單分次「續做」</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setResumeRecordId(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="ef-kv ef-kv--yellow">
                <span className="ef-kv__key">{resumeRecord.targetCode}</span>
                <span className="ef-kv__val">
                  {resumeRecord.faultSummary}（累計正 {resumeRecord.totalRegularHours}h / 加 {resumeRecord.totalOvertimeHours}h）
                </span>
              </div>
              <div className="ef-panel" style={{ padding: 10, borderLeft: '4px solid var(--ef-signal)' }}>
                <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <strong style={{ fontSize: '0.82rem' }}>新增續做時段（08:00–18:00 自動拆算）</strong>
                  <span className="ef-mono" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                    本次：正 {resumeSplit.regularHours}h · 加 {resumeSplit.overtimeHours}h
                  </span>
                </div>
                <div className="plt-grid-2">
                  <div className="ef-field">
                    <label className="ef-label">本次續做開始</label>
                    <input
                      type="datetime-local"
                      className="ef-input ef-mono"
                      value={resumeStart}
                      onChange={(e) => setResumeStart(e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label">本次續做完成</label>
                    <input
                      type="datetime-local"
                      className="ef-input ef-mono"
                      value={resumeEnd}
                      onChange={(e) => setResumeEnd(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="ef-field">
                <label className="ef-label">本次施工進度說明</label>
                <input
                  className="ef-input"
                  value={resumeNote}
                  onChange={(e) => setResumeNote(e.target.value)}
                  placeholder="例如：安裝新油泵後加注液壓油並完成壓力測試"
                />
              </div>
              <div className="ef-field">
                <label className="ef-label">追加更換零件（選填）</label>
                <div className="plt-row" style={{ gap: 6 }}>
                  <input
                    className="ef-input ef-mono"
                    style={{ flex: 1, minHeight: 34 }}
                    value={resumePartNo}
                    onChange={(e) => setResumePartNo(e.target.value)}
                    placeholder="零件編號"
                  />
                  <input
                    className="ef-input"
                    style={{ flex: 1.5, minHeight: 34 }}
                    value={resumePartName}
                    onChange={(e) => setResumePartName(e.target.value)}
                    placeholder="零件名稱"
                  />
                  <input
                    type="number"
                    min={1}
                    className="ef-input ef-mono"
                    style={{ width: 72, minHeight: 34 }}
                    value={resumePartQty}
                    onChange={(e) => setResumePartQty(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="ef-modal__footer" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setResumeRecordId(null)}>取消</button>
              <div className="plt-row">
                <button
                  type="button"
                  className="ef-btn ef-btn--light ef-btn--sm"
                  onClick={() => handleSubmitResume(false)}
                >
                  加入續做（仍進行中）
                </button>
                <button
                  type="button"
                  className="ef-btn ef-btn--tactical ef-btn--sm"
                  onClick={() => handleSubmitResume(true)}
                >
                  完工並提交主管審核
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Supervisor Review Modal */}
      {reviewRecord && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewRecordId(null);
          }}
        >
          <div className="ef-modal" style={{ width: 'min(620px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ SUPERVISOR AUDIT // {reviewRecord.ticketNo} ]</div>
                <strong>維修主管審核簽署</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setReviewRecordId(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              {!canApprove && (
                <div className="ef-alert ef-alert--danger">
                  <span className="ef-alert__bar" />
                  <div>
                    <strong>權限不足</strong>
                    <div style={{ fontSize: '0.8rem' }}>
                      目前操作員「{currentOperator.name}（{currentOperator.role}）」非維修主管，請於頂欄切換至維修主管或部門主管簽核。
                    </div>
                  </div>
                  <span />
                </div>
              )}
              <div className="ef-kv ef-kv--yellow">
                <span className="ef-kv__key">{reviewRecord.targetCode}</span>
                <span className="ef-kv__val">{reviewRecord.faultSummary}</span>
              </div>
              <div className="ef-kv">
                <span className="ef-kv__key">工時彙總</span>
                <span className="ef-kv__val ef-mono">
                  正班 {reviewRecord.totalRegularHours}h · 加班 {reviewRecord.totalOvertimeHours}h · {reviewRecord.sessions.length} 段施工 · 技工 {reviewRecord.technicianNames.join('、')}
                </span>
              </div>
              {reviewRecord.targetType === '機械' && (
                <label className="plt-row" style={{ gap: 8, cursor: 'pointer', fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    className="ef-checkbox"
                    checked={restoreActiveOnApprove}
                    onChange={(e) => setRestoreActiveOnApprove(e.target.checked)}
                  />
                  <span>核准結案後自動將機械 {reviewRecord.targetCode} 狀態恢復為「服役中」</span>
                </label>
              )}
              <div className="ef-field">
                <label className="ef-label">審核主管意見</label>
                <textarea
                  className="ef-input"
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="確認工時拆算、零件更換及現場試機合格..."
                />
              </div>
            </div>
            <div className="ef-modal__footer">
              <button
                type="button"
                className="ef-btn ef-btn--danger ef-btn--sm"
                disabled={!canApprove}
                onClick={() => {
                  if (reviewMaintenanceRecord(reviewRecord.id, '退回補件', reviewNote, false)) {
                    setReviewRecordId(null);
                  }
                }}
              >
                退回補件
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--signal ef-btn--sm"
                disabled={!canApprove}
                onClick={() => {
                  if (reviewMaintenanceRecord(reviewRecord.id, '已審核', reviewNote, restoreActiveOnApprove)) {
                    setReviewRecordId(null);
                  }
                }}
              >
                核准結案
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
