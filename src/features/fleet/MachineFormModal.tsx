import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { CATEGORY_META, formatMachineCode, splitBrandAndModel } from '../../data/machineCatalog';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type { CompanyName, MachineAsset, MachineStatus, MachineTypeDef } from '../../types/domain';

interface Props {
  open: boolean;
  machine: MachineAsset | null; // null = create mode, non-null = edit mode
  defaultTypeId?: string;
  onClose: () => void;
  onSaved?: (saved: MachineAsset) => void;
  onDeleted?: (machineId: string) => void;
}

interface SpecRow {
  id: string;
  key: string;
  value: string;
  isDefault: boolean;
}

function suggestNextCode(typeDef: MachineTypeDef, existingMachines: MachineAsset[]): string {
  let maxSeq = 0;
  const escaped = typeDef.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = typeDef.usesHyphen
    ? new RegExp(`^${escaped}-(\\d+)$`, 'i')
    : new RegExp(`^${escaped}(\\d+)$`, 'i');

  for (const m of existingMachines) {
    const match = m.code.match(re);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  let candidate = formatMachineCode(typeDef, maxSeq + 1);
  let seq = maxSeq + 1;
  const used = new Set(existingMachines.map((m) => m.code.toUpperCase()));
  while (used.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = formatMachineCode(typeDef, seq);
  }
  return candidate;
}

export const MachineFormModal: React.FC<Props> = ({
  open,
  machine,
  defaultTypeId,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const { machines, machineTypes, machineTypeMap, sites, companyFilter, addMachine, updateMachine, deleteMachine, pushToast } = usePlatform();

  const isEdit = Boolean(machine);

  const [typeId, setTypeId] = useState<string>(defaultTypeId || machineTypes[0]?.id || 'BP-AC');
  const [code, setCode] = useState('');
  const [company, setCompany] = useState<CompanyName>('建榮');
  const [siteId, setSiteId] = useState<string>(sites[0]?.id || '');
  const [status, setStatus] = useState<MachineStatus>('服役中');
  const [model, setModel] = useState('');
  const [brand, setBrand] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [supportsEngine, setSupportsEngine] = useState(true);
  const [supportsMeter, setSupportsMeter] = useState(true);
  const [totalHours, setTotalHours] = useState('0');
  const [lastGaugeReading, setLastGaugeReading] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [specRows, setSpecRows] = useState<SpecRow[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeType = machineTypeMap[typeId] || machineTypes[0];

  // Hydrate modal form whenever opened or target machine changes
  useEffect(() => {
    if (!open || !machineTypes.length) return;
    setConfirmDelete(false);

    if (machine) {
      const td = machineTypeMap[machine.typeId] || machineTypes[0];
      setTypeId(td.id);
      setCode(machine.code);
      setCompany(machine.company);
      setSiteId(machine.siteId || sites[0]?.id || '');
      setStatus(machine.status);
      setModel(machine.model);
      setBrand(machine.brand);
      setSerialNo(machine.serialNo);
      setYear(String(machine.year));
      setSupportsEngine(machine.supportsEngine);
      setSupportsMeter(machine.supportsMeter);
      setTotalHours(String(machine.totalHours));
      setLastGaugeReading(String(machine.lastGaugeReading));
      setRemarks(machine.remarks || '');

      const defaultKeys = new Set(td.specKeys);
      const entries = Object.entries(machine.specs || {});
      const rows: SpecRow[] = [];
      td.specKeys.forEach((k, idx) => {
        rows.push({
          id: `sp-def-${idx}`,
          key: k,
          value: machine.specs?.[k] ?? '',
          isDefault: true,
        });
      });
      entries.forEach(([k, v], idx) => {
        if (!defaultKeys.has(k)) {
          rows.push({ id: `sp-ext-${idx}`, key: k, value: v, isDefault: false });
        }
      });
      setSpecRows(rows);
    } else {
      const initTypeId =
        defaultTypeId && defaultTypeId !== 'all' && machineTypeMap[defaultTypeId]
          ? defaultTypeId
          : machineTypes[0].id;
      const td = machineTypeMap[initTypeId] || machineTypes[0];
      const nextCode = suggestNextCode(td, machines);
      const parsedDef = splitBrandAndModel(td.defaultModels[0] || '');
      setTypeId(td.id);
      setCode(nextCode);
      setCompany(companyFilter !== '全部' ? companyFilter : '建榮');
      setSiteId(sites[0]?.id || '');
      setStatus('服役中');
      setBrand(parsedDef.brand);
      setModel(parsedDef.model);
      setSerialNo(`${td.code}${new Date().getFullYear()}${String(Math.floor(1000 + Math.random() * 8999))}`);
      setYear(String(new Date().getFullYear()));
      setSupportsEngine(td.supportsEngine);
      setSupportsMeter(td.supportsMeter);
      setTotalHours('0');
      setLastGaugeReading('0');
      setRemarks('');
      setSpecRows(
        td.specKeys.map((k, idx) => ({
          id: `sp-new-${idx}`,
          key: k,
          value: '',
          isDefault: true,
        }))
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, machine?.id, defaultTypeId]);

  const handleTypeChange = (nextTypeId: string) => {
    setTypeId(nextTypeId);
    const td = machineTypeMap[nextTypeId] || machineTypes[0];
    if (!td) return;
    if (!isEdit) {
      setCode(suggestNextCode(td, machines));
      const parsedDef = splitBrandAndModel(td.defaultModels[0] || '');
      setBrand(parsedDef.brand);
      setModel(parsedDef.model);
      setSupportsEngine(td.supportsEngine);
      setSupportsMeter(td.supportsMeter);
    }
    // Rebuild spec rows preserving any already-entered values with matching keys
    setSpecRows((prev) => {
      const valMap = new Map(prev.map((r) => [r.key, r.value]));
      const nextDefaultKeys = new Set(td.specKeys);
      const customRows = prev.filter((r) => !r.isDefault && !nextDefaultKeys.has(r.key));
      return [
        ...td.specKeys.map((k, idx) => ({
          id: `sp-t-${idx}-${k}`,
          key: k,
          value: valMap.get(k) || '',
          isDefault: true,
        })),
        ...customRows,
      ];
    });
  };

  const brandSuggestions = useMemo(() => {
    const set = new Set<string>();
    activeType?.defaultModels.forEach((raw) => {
      const { brand: b } = splitBrandAndModel(raw);
      if (b) set.add(b);
    });
    machines.forEach((m) => {
      if (m.typeId === activeType?.id && m.brand) set.add(m.brand);
    });
    return Array.from(set);
  }, [activeType, machines]);

  const modelSuggestions = useMemo(() => {
    const set = new Set<string>();
    activeType?.defaultModels.forEach((raw) => {
      const { model: mod } = splitBrandAndModel(raw);
      if (mod) set.add(mod);
    });
    machines.forEach((m) => {
      if (m.typeId === activeType?.id && m.model) set.add(m.model);
    });
    return Array.from(set);
  }, [activeType, machines]);

  const duplicateCode = useMemo(() => {
    const clean = code.trim().toUpperCase();
    if (!clean) return false;
    return machines.some((m) => m.code.toUpperCase() === clean && m.id !== machine?.id);
  }, [code, machines, machine?.id]);

  if (!open) return null;

  const handleSubmit = () => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      pushToast('請填寫機械編號', 'danger');
      return;
    }
    if (duplicateCode) {
      pushToast(`機械編號「${cleanCode}」已存在，請修改為唯一編號`, 'danger');
      return;
    }
    if (!brand.trim()) {
      pushToast('請填寫機械廠商', 'danger');
      return;
    }
    if (!model.trim()) {
      pushToast('請填寫機械型號', 'danger');
      return;
    }

    const chosenSite = sites.find((s) => s.id === siteId) || sites[0];
    const parsedYear = Math.max(1980, Math.min(2035, Number(year) || new Date().getFullYear()));
    const parsedTotalHours = supportsMeter ? Math.max(0, Number(totalHours) || 0) : 0;
    const parsedGauge = supportsMeter ? Math.max(0, Number(lastGaugeReading) || parsedTotalHours) : 0;

    const specsObj: Record<string, string> = {};
    for (const row of specRows) {
      const k = row.key.trim();
      if (k) specsObj[k] = row.value.trim() || '—';
    }

    const derivedBrand = brand.trim();

    if (machine) {
      const siteChanged = chosenSite && chosenSite.id !== machine.siteId;
      const jitterLat = siteChanged ? Number((chosenSite.lat + (Math.random() - 0.5) * 0.0014).toFixed(6)) : machine.lat;
      const jitterLng = siteChanged ? Number((chosenSite.lng + (Math.random() - 0.5) * 0.0018).toFixed(6)) : machine.lng;

      const patch: Partial<MachineAsset> = {
        code: cleanCode,
        typeId: activeType.id,
        typeCode: activeType.displayCode,
        typeName: activeType.name,
        category: activeType.category,
        company,
        siteId: chosenSite?.id || machine.siteId,
        siteName: chosenSite?.shortName || machine.siteName,
        lat: jitterLat,
        lng: jitterLng,
        status,
        model: model.trim(),
        brand: derivedBrand,
        serialNo: serialNo.trim() || machine.serialNo,
        year: parsedYear,
        supportsEngine,
        supportsMeter,
        totalHours: parsedTotalHours,
        lastGaugeReading: parsedGauge,
        specs: specsObj,
        remarks: remarks.trim(),
      };
      updateMachine(machine.id, patch);
      pushToast(`已儲存機械 ${cleanCode} 資料變更`, 'signal');
      onSaved?.({ ...machine, ...patch });
      onClose();
    } else {
      const jitterLat = chosenSite ? Number((chosenSite.lat + (Math.random() - 0.5) * 0.0016).toFixed(6)) : 22.352;
      const jitterLng = chosenSite ? Number((chosenSite.lng + (Math.random() - 0.5) * 0.002).toFixed(6)) : 114.135;

      const created = addMachine({
        code: cleanCode,
        typeId: activeType.id,
        typeCode: activeType.displayCode,
        typeName: activeType.name,
        model: model.trim(),
        brand: derivedBrand,
        serialNo: serialNo.trim() || `${activeType.code}${parsedYear}0001`,
        year: parsedYear,
        company,
        category: activeType.category,
        siteId: chosenSite?.id || 'site-9',
        siteName: chosenSite?.shortName || '藍地總廠',
        lat: jitterLat,
        lng: jitterLng,
        totalHours: parsedTotalHours,
        lastGaugeReading: parsedGauge,
        supportsEngine,
        supportsMeter,
        mountedEngineId: null,
        mountedEngineCode: null,
        status,
        compliance: '合規',
        specs: specsObj,
        photos: [],
        remarks: remarks.trim(),
      });
      if (created) {
        onSaved?.(created);
        onClose();
      }
    }
  };

  return (
    <div
      className="ef-modal-backdrop is-open"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? `編輯機械 ${machine?.code}` : '新增機械資產'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ef-modal" style={{ width: 'min(780px, 96vw)' }}>
        <div className="ef-chromabar" />
        <div className="ef-modal__header">
          <div>
            <div className="ef-modal__code">
              [ HEAVY PLANT FLEET // {isEdit ? `EDIT ${machine?.code}` : 'REGISTER NEW ASSET'} ]
            </div>
            <strong>{isEdit ? `編輯機械檔案：${machine?.code} · ${machine?.typeName}` : '新增大型機械至資產名冊'}</strong>
          </div>
          <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="關閉">
            <X size={16} />
          </button>
        </div>

        <div className="ef-modal__body plt-stack" style={{ gap: 14 }}>
          {/* 1. Core Classification & Numbering */}
          <div className="plt-grid-2" style={{ gap: 12 }}>
            <div className="ef-field">
              <label className="ef-label">
                <span>機種分類（{machineTypes.length} 類）*</span>
                <span className="ef-label__meta">{CATEGORY_META[activeType.category].fullLabel}</span>
              </label>
              <EfFilterSelect
                ariaLabel="機種分類"
                hideIcon
                fullWidth
                minMenuWidth={300}
                value={typeId}
                onChange={handleTypeChange}
                options={machineTypes.map((t) => ({
                  value: t.id,
                  label: `${t.displayCode} — ${t.name}`,
                  meta: `${t.category}${t.usesHyphen ? ' · 含連字號' : ''}`,
                }))}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">
                <span>機械編號 *</span>
                <span className="ef-label__meta" style={duplicateCode ? { color: 'var(--ef-danger)' } : undefined}>
                  {duplicateCode
                    ? '編號重複'
                    : activeType.usesHyphen
                      ? `SI 規則：${activeType.code}-01`
                      : `規則：${activeType.code}01`}
                </span>
              </label>
              <input
                className={`ef-input ef-mono ${duplicateCode ? 'is-error' : ''}`}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={activeType.usesHyphen ? `${activeType.code}-01` : `${activeType.code}01`}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">所屬公司 *</label>
              <EfFilterSelect<CompanyName>
                ariaLabel="所屬公司"
                hideIcon
                fullWidth
                value={company}
                onChange={setCompany}
                options={[
                  { value: '建榮', label: '建榮' },
                  { value: '鑽達', label: '鑽達' },
                  { value: '永峰', label: '永峰' },
                ]}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">目前位置 / 地盤 *</label>
              <EfFilterSelect
                ariaLabel="目前位置地盤"
                hideIcon
                fullWidth
                minMenuWidth={280}
                value={siteId}
                onChange={setSiteId}
                options={sites.map((s) => ({
                  value: s.id,
                  label: `${s.code} ${s.shortName}`,
                  meta: `${s.district} · ${s.company}`,
                }))}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">廠商 *</label>
              <input
                list="machine-brand-presets"
                className="ef-input"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder={`例如：${brandSuggestions[0] || 'Caterpillar / Kobelco / Bauer'}`}
              />
              <datalist id="machine-brand-presets">
                {brandSuggestions.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div className="ef-field">
              <label className="ef-label">型號 *</label>
              <input
                list="machine-model-presets"
                className="ef-input ef-mono"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={`例如：${modelSuggestions[0] || '輸入機械型號'}`}
              />
              <datalist id="machine-model-presets">
                {modelSuggestions.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>

            <div className="ef-field">
              <label className="ef-label">運作狀態</label>
              <EfFilterSelect<MachineStatus>
                ariaLabel="運作狀態"
                hideIcon
                fullWidth
                value={status}
                onChange={setStatus}
                options={[
                  { value: '服役中', label: '服役中', meta: 'ACTIVE' },
                  { value: '維修中', label: '維修中', meta: 'REPAIR' },
                  { value: '報廢', label: '報廢', meta: 'SCRAP' },
                ]}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">機身序號 (S/N)</label>
              <input
                className="ef-input ef-mono"
                value={serialNo}
                onChange={(e) => setSerialNo(e.target.value)}
                placeholder="原廠機身編號"
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">出廠年份</label>
              <input
                type="number"
                min={1980}
                max={2035}
                className="ef-input ef-mono"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>
          </div>

          {/* 2. Engine Slot & Hour Meter Flags */}
          <div className="ef-panel plt-stack" style={{ padding: 12, gap: 10 }}>
            <div className="plt-row" style={{ gap: 22 }}>
              <label className="ef-switch ef-switch--sm">
                <input
                  type="checkbox"
                  checked={supportsEngine}
                  disabled={Boolean(machine?.mountedEngineId)}
                  onChange={(e) => setSupportsEngine(e.target.checked)}
                />
                <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                <span>
                  可掛載獨立引擎槽位
                  {machine?.mountedEngineCode ? `（目前掛載 ${machine.mountedEngineCode}）` : ''}
                </span>
              </label>
              <label className="ef-switch ef-switch--sm">
                <input
                  type="checkbox"
                  checked={supportsMeter}
                  onChange={(e) => setSupportsMeter(e.target.checked)}
                />
                <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                <span>可記錄累計機鐘</span>
              </label>
            </div>

            {supportsMeter && (
              <div className="plt-grid-2" style={{ gap: 10 }}>
                <div className="ef-field">
                  <label className="ef-label">累計機鐘 (hr)</label>
                  <input
                    type="number"
                    min={0}
                    className="ef-input ef-mono"
                    value={totalHours}
                    onChange={(e) => {
                      setTotalHours(e.target.value);
                      if (!isEdit) setLastGaugeReading(e.target.value);
                    }}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">目前錶面讀數 (hr)</label>
                  <input
                    type="number"
                    min={0}
                    className="ef-input ef-mono"
                    value={lastGaugeReading}
                    onChange={(e) => setLastGaugeReading(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 3. Dynamic Machine-Specific Technical Specifications */}
          <div className="ef-panel plt-stack" style={{ padding: 12, gap: 8 }}>
            <div className="plt-row" style={{ justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '0.84rem' }}>
                機種專屬技術規格（{activeType.name} · {activeType.displayCode}）
              </strong>
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 26, padding: '0 8px 0 18px', fontSize: '0.72rem' }}
                onClick={() =>
                  setSpecRows((prev) => [
                    ...prev,
                    { id: `sp-c-${Date.now()}`, key: '', value: '', isDefault: false },
                  ])
                }
              >
                <Plus size={12} /> 新增自訂規格
              </button>
            </div>

            <div className="plt-grid-2" style={{ gap: 8 }}>
              {specRows.map((row) => (
                <div key={row.id} className="plt-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                  {row.isDefault ? (
                    <span
                      style={{
                        minWidth: 112,
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: 'var(--ef-ink-secondary)',
                      }}
                    >
                      {row.key}
                    </span>
                  ) : (
                    <input
                      className="ef-input"
                      style={{ width: 118, minHeight: 34, padding: '4px 8px', fontSize: '0.78rem' }}
                      value={row.key}
                      onChange={(e) =>
                        setSpecRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r)))
                      }
                      placeholder="規格項目"
                    />
                  )}
                  <input
                    className="ef-input ef-mono"
                    style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: '0.78rem' }}
                    value={row.value}
                    onChange={(e) =>
                      setSpecRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))
                    }
                    placeholder="輸入實測或原廠參數..."
                  />
                  {!row.isDefault && (
                    <button
                      type="button"
                      className="ef-btn ef-btn--ghost ef-btn--sm"
                      style={{ minHeight: 30, padding: '0 6px', color: 'var(--ef-danger)' }}
                      onClick={() => setSpecRows((prev) => prev.filter((r) => r.id !== row.id))}
                      aria-label="移除自訂規格"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 4. Site / Operational Remarks */}
          <div className="ef-field">
            <label className="ef-label">設備備註 / 現場狀態說明</label>
            <textarea
              className="ef-input"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="例如：新購進場、已配發全套附屬工具或特定地盤專用配置..."
            />
          </div>
        </div>

        <div className="ef-modal__footer" style={{ justifyContent: 'space-between' }}>
          {isEdit && machine ? (
            confirmDelete ? (
              <div className="plt-row" style={{ gap: 8 }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--ef-danger)', fontWeight: 700 }}>
                  確定移除 {machine.code}？
                </span>
                <button
                  type="button"
                  className="ef-btn ef-btn--danger ef-btn--sm"
                  onClick={() => {
                    const id = machine.id;
                    deleteMachine(id);
                    onDeleted?.(id);
                    onClose();
                  }}
                >
                  確認刪除
                </button>
                <button
                  type="button"
                  className="ef-btn ef-btn--light ef-btn--sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ color: 'var(--ef-danger)' }}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} /> 刪除此機械
              </button>
            )
          ) : (
            <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
              新增後自動同步至地圖分佈與維修機鐘名錄
            </span>
          )}

          <div className="plt-row">
            <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="ef-btn ef-btn--tactical ef-btn--sm"
              disabled={duplicateCode}
              onClick={handleSubmit}
            >
              {isEdit ? '儲存機械變更' : '確認新增機械'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
