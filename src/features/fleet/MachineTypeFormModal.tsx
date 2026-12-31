import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { CATEGORY_META } from '../../data/machineCatalog';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type { BlueprintArchetype, EngineeringCategory, MachineTypeDef } from '../../types/domain';

interface Props {
  open: boolean;
  machineType: MachineTypeDef | null; // null = create, non-null = edit
  defaultCategory?: EngineeringCategory;
  onClose: () => void;
  onSaved?: (saved: MachineTypeDef) => void;
  onDeleted?: (typeId: string) => void;
}

const ARCHETYPE_OPTIONS: { value: BlueprintArchetype; label: string; meta: string }[] = [
  { value: 'drill-rig', label: '大型鑽機 / 磨樁機', meta: 'DRILL RIG' },
  { value: 'crane', label: '履帶吊機 / 服務吊機', meta: 'CRANE' },
  { value: 'compressor', label: '風機 / 空氣壓縮機', meta: 'COMPRESSOR' },
  { value: 'generator', label: '柴油 / 汽油發電機 / 電焊機', meta: 'GENERATOR' },
  { value: 'powerpack', label: '液壓動力站 (HPU)', meta: 'POWERPACK' },
  { value: 'excavator', label: '挖掘機', meta: 'EXCAVATOR' },
  { value: 'hammer', label: '打樁錘 / 震動錘 / 植樁機', meta: 'HAMMER' },
  { value: 'loader', label: '滑移裝載機 / 高空台 / 運載車', meta: 'LOADER' },
  { value: 'si-drill', label: '探土岩芯 / 定向鑽機', meta: 'SI DRILL' },
  { value: 'pump', label: '泥漿泵 / 氣泡泵 / 水泵 / 攪拌機', meta: 'PUMP' },
  { value: 'ess', label: '電池儲能系統 (BESS)', meta: 'ESS' },
  { value: 'engine', label: '獨立柴油引擎', meta: 'ENGINE' },
];

export const MachineTypeFormModal: React.FC<Props> = ({
  open,
  machineType,
  defaultCategory,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const { machineTypes, machines, addMachineType, updateMachineType, deleteMachineType, pushToast } = usePlatform();

  const isEdit = Boolean(machineType);

  const [category, setCategory] = useState<EngineeringCategory>('BP');
  const [code, setCode] = useState('');
  const [displayCode, setDisplayCode] = useState('');
  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState<BlueprintArchetype>('drill-rig');
  const [usesHyphen, setUsesHyphen] = useState(false);
  const [supportsEngine, setSupportsEngine] = useState(true);
  const [supportsMeter, setSupportsMeter] = useState(true);
  const [defaultModelsText, setDefaultModelsText] = useState('');
  const [specKeys, setSpecKeys] = useState<string[]>(['額定功率', '工作重量', '最大負荷']);
  const [newSpecKey, setNewSpecKey] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setNewSpecKey('');

    if (machineType) {
      setCategory(machineType.category);
      setCode(machineType.code);
      setDisplayCode(machineType.displayCode);
      setName(machineType.name);
      setArchetype(machineType.archetype);
      setUsesHyphen(machineType.usesHyphen);
      setSupportsEngine(machineType.supportsEngine);
      setSupportsMeter(machineType.supportsMeter);
      setDefaultModelsText(machineType.defaultModels.join('\n'));
      setSpecKeys(machineType.specKeys.length > 0 ? [...machineType.specKeys] : ['額定功率']);
    } else {
      const initCat = defaultCategory || 'BP';
      setCategory(initCat);
      setCode('');
      setDisplayCode('');
      setName('');
      setArchetype(initCat === 'SI' ? 'si-drill' : initCat === 'DTH' ? 'hammer' : 'drill-rig');
      setUsesHyphen(initCat === 'SI');
      setSupportsEngine(initCat !== 'General');
      setSupportsMeter(true);
      setDefaultModelsText('');
      setSpecKeys(['額定功率', '工作重量', '主要作業能力', '噪音 / 排放等級']);
    }
  }, [open, machineType, defaultCategory]);

  const inUseCount = useMemo(
    () => (machineType ? machines.filter((m) => m.typeId === machineType.id).length : 0),
    [machineType, machines]
  );

  const duplicateCode = useMemo(() => {
    const clean = code.trim().toUpperCase();
    if (!clean) return false;
    return machineTypes.some(
      (t) => t.id !== machineType?.id && t.category === category && t.code.toUpperCase() === clean
    );
  }, [code, category, machineTypes, machineType?.id]);

  if (!open) return null;

  const handleCategoryChange = (nextCat: EngineeringCategory) => {
    setCategory(nextCat);
    if (!isEdit) {
      setUsesHyphen(nextCat === 'SI');
    }
  };

  const handleAddSpecKey = () => {
    const trimmed = newSpecKey.trim();
    if (!trimmed) return;
    if (specKeys.includes(trimmed)) {
      pushToast(`規格欄位「${trimmed}」已存在`, 'protocol');
      return;
    }
    setSpecKeys((prev) => [...prev, trimmed]);
    setNewSpecKey('');
  };

  const handleSubmit = () => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      pushToast('請填寫機種代碼（例如 BG、CR、SD）', 'danger');
      return;
    }
    if (!name.trim()) {
      pushToast('請填寫機種中文名稱', 'danger');
      return;
    }
    if (duplicateCode) {
      pushToast(`類別 ${category} 已存在代碼「${cleanCode}」`, 'danger');
      return;
    }

    const parsedModels = defaultModelsText
      .split(/[\r\n,，]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanedSpecs = specKeys.map((s) => s.trim()).filter(Boolean);
    const finalDisplayCode = displayCode.trim() || cleanCode;

    if (machineType) {
      const patch: Partial<MachineTypeDef> = {
        category,
        code: cleanCode,
        displayCode: finalDisplayCode,
        name: name.trim(),
        archetype,
        usesHyphen,
        supportsEngine,
        supportsMeter,
        defaultModels: parsedModels,
        specKeys: cleanedSpecs.length > 0 ? cleanedSpecs : ['主要規格'],
      };
      updateMachineType(machineType.id, patch);
      onSaved?.({ ...machineType, ...patch });
      onClose();
    } else {
      const created = addMachineType({
        code: cleanCode,
        displayCode: finalDisplayCode,
        name: name.trim(),
        category,
        usesHyphen,
        supportsEngine,
        supportsMeter,
        archetype,
        defaultModels: parsedModels.length > 0 ? parsedModels : [`${cleanCode} 標準型`],
        specKeys: cleanedSpecs.length > 0 ? cleanedSpecs : ['額定功率', '工作重量'],
      });
      if (created) {
        onSaved?.(created);
        onClose();
      }
    }
  };

  const exampleCode = `${code.trim().toUpperCase() || 'XX'}${usesHyphen ? '-01' : '01'}`;

  return (
    <div
      className="ef-modal-backdrop is-open"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? `編輯機種 ${machineType?.name}` : '新增機種分類'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ef-modal" style={{ width: 'min(700px, 96vw)' }}>
        <div className="ef-chromabar" />
        <div className="ef-modal__header">
          <div>
            <div className="ef-modal__code">
              [ MACHINE TYPE CATALOG // {isEdit ? `EDIT ${machineType?.displayCode}` : 'NEW CATEGORY TYPE'} ]
            </div>
            <strong>{isEdit ? `編輯機種設定：${machineType?.displayCode} · ${machineType?.name}` : '新增機械機種分類'}</strong>
          </div>
          <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="關閉">
            <X size={16} />
          </button>
        </div>

        <div className="ef-modal__body plt-stack" style={{ gap: 14 }}>
          <div className="plt-grid-2" style={{ gap: 12 }}>
            <div className="ef-field">
              <label className="ef-label">所屬四大工程類別 *</label>
              <EfFilterSelect<EngineeringCategory>
                ariaLabel="工程類別"
                hideIcon
                fullWidth
                value={category}
                onChange={handleCategoryChange}
                options={(['BP', 'DTH', 'SI', 'General'] as EngineeringCategory[]).map((c) => ({
                  value: c,
                  label: CATEGORY_META[c].fullLabel,
                  meta: c === 'SI' ? '預設連字號' : '無連字號',
                }))}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">
                <span>機種代碼 (前綴) *</span>
                <span className="ef-label__meta" style={duplicateCode ? { color: 'var(--ef-danger)' } : undefined}>
                  {duplicateCode ? '此類別代碼重複' : `編號範例：${exampleCode}`}
                </span>
              </label>
              <input
                className={`ef-input ef-mono ${duplicateCode ? 'is-error' : ''}`}
                value={code}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                  setCode(v);
                }}
                placeholder="例如：BG、CR、EVGE"
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">機種中文名稱 *</label>
              <input
                className="ef-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：旋挖鑽機、履帶式吊機"
              />
            </div>

            <div className="ef-field">
              <label className="ef-label">
                <span>顯示代碼（選填）</span>
                <span className="ef-label__meta">留空則同機種代碼</span>
              </label>
              <input
                className="ef-input ef-mono"
                value={displayCode}
                onChange={(e) => setDisplayCode(e.target.value)}
                placeholder={code || '例如：VH / VHPP'}
              />
            </div>

            <div className="ef-field" style={{ gridColumn: '1 / -1' }}>
              <label className="ef-label">無相片時顯示之工業線稿藍圖外型</label>
              <EfFilterSelect<BlueprintArchetype>
                ariaLabel="線稿藍圖外型"
                hideIcon
                fullWidth
                value={archetype}
                onChange={setArchetype}
                options={ARCHETYPE_OPTIONS}
              />
            </div>
          </div>

          {/* Numbering & Capability Switches */}
          <div className="ef-panel plt-row" style={{ padding: 12, gap: 18 }}>
            <label className="ef-switch ef-switch--sm">
              <input type="checkbox" checked={usesHyphen} onChange={(e) => setUsesHyphen(e.target.checked)} />
              <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
              <span>編號含連字號（例：{exampleCode}）</span>
            </label>
            <label className="ef-switch ef-switch--sm">
              <input type="checkbox" checked={supportsEngine} onChange={(e) => setSupportsEngine(e.target.checked)} />
              <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
              <span>可掛載獨立引擎</span>
            </label>
            <label className="ef-switch ef-switch--sm">
              <input type="checkbox" checked={supportsMeter} onChange={(e) => setSupportsMeter(e.target.checked)} />
              <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
              <span>可記錄累計機鐘</span>
            </label>
          </div>

          {/* Spec Keys Template */}
          <div className="ef-panel plt-stack" style={{ padding: 12, gap: 8 }}>
            <div className="plt-row" style={{ justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '0.84rem' }}>機種專屬技術規格欄位範本（{specKeys.length} 項）</strong>
              <span className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-muted)' }}>
                新增機械時自動套用
              </span>
            </div>
            <div className="plt-row" style={{ gap: 6 }}>
              {specKeys.map((k, idx) => (
                <span
                  key={`${k}-${idx}`}
                  className="ef-news-card__cat"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px' }}
                >
                  <span>{k}</span>
                  <button
                    type="button"
                    style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'inherit', lineHeight: 1 }}
                    onClick={() => setSpecKeys((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`移除規格 ${k}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="plt-row" style={{ gap: 6 }}>
              <input
                className="ef-input"
                style={{ flex: 1, minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                value={newSpecKey}
                onChange={(e) => setNewSpecKey(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSpecKey();
                  }
                }}
                placeholder="輸入新規格欄位名稱（例如：最大鑽深、電池總容量）..."
              />
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                style={{ minHeight: 34, padding: '0 10px 0 20px', fontSize: '0.76rem' }}
                onClick={handleAddSpecKey}
              >
                <Plus size={13} /> 加入欄位
              </button>
            </div>
          </div>

          {/* Default Models Presets */}
          <div className="ef-field">
            <label className="ef-label">
              <span>常見原廠型號清單（每行一個或以逗號分隔，供新增機械快速選取）</span>
            </label>
            <textarea
              className="ef-input"
              rows={3}
              value={defaultModelsText}
              onChange={(e) => setDefaultModelsText(e.target.value)}
              placeholder={'例如：\nBauer BG 45\nSoilmec SR-125\nSany SR415'}
            />
          </div>
        </div>

        <div className="ef-modal__footer" style={{ justifyContent: 'space-between' }}>
          {isEdit && machineType ? (
            inUseCount > 0 ? (
              <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
                現有 {inUseCount} 台機械使用此機種（儲存將自動同步更新）
              </span>
            ) : confirmDelete ? (
              <div className="plt-row" style={{ gap: 8 }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--ef-danger)', fontWeight: 700 }}>
                  確定刪除「{machineType.displayCode}」？
                </span>
                <button
                  type="button"
                  className="ef-btn ef-btn--danger ef-btn--sm"
                  onClick={() => {
                    const id = machineType.id;
                    if (deleteMachineType(id)) {
                      onDeleted?.(id);
                      onClose();
                    }
                  }}
                >
                  確認刪除
                </button>
                <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setConfirmDelete(false)}>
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
                <Trash2 size={14} /> 刪除此機種
              </button>
            )
          ) : (
            <span className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
              新增後即時同步至機械總覽與地圖篩選器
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
              {isEdit ? '儲存機種變更' : '確認新增機種'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
