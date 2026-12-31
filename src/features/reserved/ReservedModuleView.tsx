import React from 'react';
import { ArrowRight, Box, Hammer, Wrench, Zap } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';

interface Props {
  kind: 'tools' | 'electrical' | 'warehouse';
}

const CONFIG = {
  tools: {
    enLabel: '03 // SITE TOOLS INVENTORY',
    code: 'MODULE 03 // EXTENSION RESERVED',
    title: '地盤工具總覽',
    subtitle: '預留擴充項目 — 規劃支援 50+ 類型、1,300+ 台套管、鑽斗、衝擊器、抽水泵與吊具全週期管理',
    icon: <Hammer size={22} />,
    schema: [
      { field: '工具分類編碼', desc: '支援 52 類地基專用鑽具、風動工具、液壓剪與索具分類' },
      { field: '地盤借還與盤點', desc: '按建榮／鑽達／永峰追蹤工具出入倉與地盤調撥紀錄' },
      { field: '法定吊具檢驗', desc: '串聯 Form 6 / Form 7 鋼纜卸扣每半年色碼檢驗提醒' },
      { field: '維修單連動', desc: '底層已預載 1,376 台工具名錄，現已可於「功能 7 維修紀錄」直接選取開單' },
    ],
  },
  electrical: {
    enLabel: '04 // ELECTRICAL ASSETS',
    code: 'MODULE 04 // EXTENSION RESERVED',
    title: '電器總覽',
    subtitle: '預留擴充項目 — 規劃管理地盤配電箱、110V 變壓器、漏電斷路器與定期 WR1/WR2 絕緣測試',
    icon: <Zap size={22} />,
    schema: [
      { field: '配電與電器檔案', desc: '涵蓋配電總掣櫃、降壓變壓器、防爆燈塔及工業抽濕機' },
      { field: '漏電與絕緣測試', desc: '記錄註冊電業工程人員定期絕緣電阻及 RCD 跳閘測試結果' },
      { field: '地盤用電負荷追蹤', desc: '對接柴油發電機（GE）與儲能系統（ES）分配迴路清單' },
      { field: '維修單連動', desc: '底層已預載 128 件電器名錄，現已可於「功能 7 維修紀錄」直接開立檢修單' },
    ],
  },
  warehouse: {
    enLabel: '06 // SPARE PARTS & WAREHOUSE',
    code: 'MODULE 06 // EXTENSION RESERVED',
    title: '物資倉務',
    subtitle: '預留擴充項目 — 規劃藍地總廠備件庫存、濾芯／油封安全庫存警戒與維修領料扣帳整合',
    icon: <Box size={22} />,
    schema: [
      { field: '多倉儲位管理', desc: '藍地總廠主倉、液壓油管房、引擎備件架與流動維修車庫存' },
      { field: '安全庫存預警', desc: '機油格、柴油格、350 bar 油管與鋼纜低於水位自動補貨提示' },
      { field: '工單領料對接', desc: '與功能 7「更換零件明細」自動扣減庫存並歸集單機維修成本' },
      { field: '採購與供應商對照', desc: '原廠件號（OEM P/N）與副廠代用件互換索引及入庫驗收' },
    ],
  },
};

export const ReservedModuleView: React.FC<Props> = ({ kind }) => {
  const { auxiliaryAssets, setRoute, companyFilter } = usePlatform();
  const cfg = CONFIG[kind];

  const scopedTools = auxiliaryAssets.filter(
    (a) => a.kind === '地盤工具' && (companyFilter === '全部' || a.company === companyFilter)
  );
  const scopedElec = auxiliaryAssets.filter(
    (a) => a.kind === '電器' && (companyFilter === '全部' || a.company === companyFilter)
  );

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">{cfg.enLabel}</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">{cfg.title}</h1>
          </div>
          <p className="plt-page-head__desc">{cfg.subtitle}</p>
        </div>
        <div className="plt-row">
          <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={() => setRoute('maintenance')}>
            <Wrench size={14} /> 前往維修紀錄（已支援選取）
          </button>
          <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setRoute('fleet')}>
            返回機械總覽 <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Endfield Architectural Reserved Banner */}
      <div className="ef-panel" style={{ borderLeft: '6px solid var(--ef-signal)', position: 'relative', overflow: 'hidden' }}>
        <div className="plt-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div className="plt-stack" style={{ maxWidth: 680 }}>
            <div className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-muted)' }}>
              {cfg.code}
            </div>
            <div className="plt-row">
              <span
                style={{
                  width: 42,
                  height: 42,
                  display: 'grid',
                  placeItems: 'center',
                  backgroundColor: '#191919',
                  color: '#fffa00',
                }}
              >
                {cfg.icon}
              </span>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{cfg.title} — 擴充模組接口已預留</h2>
                <div style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>
                  系統架構與資料模型已完成對接規劃，可於後續版本無縫啟用完整獨立介面
                </div>
              </div>
            </div>
          </div>

          <div className="ef-kv ef-kv--yellow">
            <span className="ef-kv__key">目前狀態</span>
            <span className="ef-kv__val">預留擴充項目</span>
          </div>
        </div>

        <div className="ef-chromabar" style={{ marginTop: 18, marginBottom: 18 }} />

        <div className="plt-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="plt-kpi-card plt-kpi-card--signal">
            <span className="plt-kpi-card__label">底層已就緒名錄筆數</span>
            <span className="plt-kpi-card__value">
              {kind === 'tools'
                ? `${scopedTools.length.toLocaleString()} 台`
                : kind === 'electrical'
                  ? `${scopedElec.length.toLocaleString()} 件`
                  : '240+ SKU'}
            </span>
            <span className="plt-kpi-card__sub">支援跨公司（建榮 · 鑽達 · 永峰）關聯</span>
          </div>
          <div className="plt-kpi-card">
            <span className="plt-kpi-card__label">規劃分類維度</span>
            <span className="plt-kpi-card__value">
              {kind === 'tools' ? '52 類工具' : kind === 'electrical' ? '8 類電氣裝置' : '4 區倉儲位'}
            </span>
            <span className="plt-kpi-card__sub">與機械總覽沿用統一編號與權限框架</span>
          </div>
          <div className="plt-kpi-card plt-kpi-card--nominal">
            <span className="plt-kpi-card__label">現有跨模組連動</span>
            <span className="plt-kpi-card__value">維修紀錄已接通</span>
            <span className="plt-kpi-card__sub">功能 7 可即時檢索並歸集維修工時</span>
          </div>
        </div>
      </div>

      {/* Planned Data Schema Grid */}
      <div className="plt-grid-2">
        {cfg.schema.map((item, idx) => (
          <div key={item.field} className="ef-panel" style={{ padding: 18 }}>
            <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>{item.field}</strong>
              <span className="ef-mono" style={{ fontSize: '0.75rem', color: 'var(--ef-ink-muted)' }}>
                SPEC 0{idx + 1}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
