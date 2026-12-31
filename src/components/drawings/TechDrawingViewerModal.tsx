import React, { useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, X, Download } from 'lucide-react';
import type { TechnicalDrawing } from '../../types/domain';

interface Props {
  drawing: TechnicalDrawing | null;
  onClose: () => void;
}

export const TechDrawingViewerModal: React.FC<Props> = ({ drawing, onClose }) => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  if (!drawing) return null;

  const resetView = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const renderSchematicSvg = () => {
    const isHydraulic = drawing.category === '油路圖';
    const isElectrical = drawing.category === '電路圖';
    const accent = isHydraulic ? '#fffa00' : isElectrical ? '#00ffa2' : '#00d4ff';

    return (
      <svg viewBox="0 0 920 560" width="880" height="535" style={{ background: '#0e1014', border: '1px solid #35373c' }}>
        <defs>
          <pattern id="dwgGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="920" height="560" fill="url(#dwgGrid)" />
        <rect x="20" y="20" width="880" height="520" fill="none" stroke="#8a8f98" strokeWidth="1.5" />

        {/* Engineering Title Block */}
        <rect x="590" y="458" width="310" height="82" fill="#131315" stroke="#8a8f98" strokeWidth="1.2" />
        <line x1="590" y1="486" x2="900" y2="486" stroke="#35373c" />
        <line x1="590" y1="514" x2="900" y2="514" stroke="#35373c" />
        <text x="602" y="476" fill={accent} fontFamily="JetBrains Mono, monospace" fontSize="12" fontWeight="700">
          {drawing.docCode} // {drawing.category}
        </text>
        <text x="602" y="504" fill="#ffffff" fontFamily="Noto Sans TC, sans-serif" fontSize="12">
          {drawing.model} ({drawing.version})
        </text>
        <text x="602" y="531" fill="#8a8f98" fontFamily="JetBrains Mono, monospace" fontSize="10.5">
          UPDATED {drawing.updatedAt} · {drawing.pages} PAGES · HK PLANT DEPT
        </text>

        {/* Schematic Content */}
        {isHydraulic ? (
          <g stroke="#e5e5e5" strokeWidth="2" fill="none">
            <rect x="70" y="340" width="160" height="90" />
            <text x="150" y="390" textAnchor="middle" fill="#ffffff" stroke="none" fontSize="13">主液壓油箱 680L</text>
            <circle cx="310" cy="365" r="34" stroke={accent} />
            <polygon points="310,336 322,354 298,354" fill={accent} stroke="none" />
            <text x="310" y="418" textAnchor="middle" fill={accent} stroke="none" fontSize="12">主柱塞泵 P1 (350 bar)</text>
            <line x1="230" y1="365" x2="276" y2="365" />
            <polyline points="310,331 310,165 440,165" stroke={accent} strokeWidth="2.5" />
            <rect x="440" y="120" width="170" height="90" stroke="#00ffa2" />
            <text x="525" y="158" textAnchor="middle" fill="#00ffa2" stroke="none" fontSize="13">電液比例換向閥組</text>
            <text x="525" y="180" textAnchor="middle" fill="#8a8f98" stroke="none" fontSize="11">4WEH22 · 24V DC</text>
            <polyline points="610,145 730,145 730,220" stroke={accent} strokeWidth="2.5" />
            <polyline points="610,185 690,185 690,220" stroke="#00d4ff" strokeWidth="2" strokeDasharray="6 4" />
            <rect x="665" y="220" width="90" height="145" />
            <line x1="665" y1="286" x2="755" y2="286" stroke={accent} strokeWidth="3" />
            <text x="710" y="388" textAnchor="middle" fill="#ffffff" stroke="none" fontSize="12">主驅動液壓缸 / 馬達</text>
            <rect x="355" y="235" width="76" height="44" stroke="#ff453a" />
            <text x="393" y="261" textAnchor="middle" fill="#ff453a" stroke="none" fontSize="11">溢流閥 360B</text>
            <line x1="310" y1="257" x2="355" y2="257" stroke="#ff453a" />
          </g>
        ) : isElectrical ? (
          <g stroke="#e5e5e5" strokeWidth="2" fill="none">
            <line x1="70" y1="90" x2="840" y2="90" stroke="#fffa00" strokeWidth="2.5" />
            <line x1="70" y1="420" x2="540" y2="420" stroke="#00d4ff" strokeWidth="2.5" />
            <text x="80" y="78" fill="#fffa00" stroke="none" fontSize="12">+24V DC 主控制匯流排 (BUS-A)</text>
            <text x="80" y="440" fill="#00d4ff" stroke="none" fontSize="12">0V GND 公共迴路</text>
            {[160, 320, 480, 660].map((x, idx) => (
              <g key={x}>
                <line x1={x} y1="90" x2={x} y2="165" />
                <rect x={x - 42} y="165" width="84" height="58" stroke={idx === 1 ? '#00ffa2' : '#e5e5e5'} />
                <text x={x} y="198" textAnchor="middle" fill="#ffffff" stroke="none" fontSize="11.5">
                  {['急停迴路 K1', 'SLI 控制器', '比例閥驅動', 'CAN-BUS 節點'][idx]}
                </text>
                <line x1={x} y1="223" x2={x} y2={idx < 3 ? 420 : 340} strokeDasharray={idx === 3 ? '5 4' : undefined} />
                <circle cx={x} cy="290" r="14" stroke={accent} />
                <text x={x} y="294" textAnchor="middle" fill={accent} stroke="none" fontSize="10">R{idx + 1}</text>
              </g>
            ))}
          </g>
        ) : (
          <g stroke="#e5e5e5" strokeWidth="1.6" fill="none">
            <rect x="70" y="68" width="380" height="360" />
            <text x="90" y="98" fill={accent} stroke="none" fontSize="14" fontWeight="700">
              {drawing.category === '目錄' ? '總成爆炸圖與零件編號對照表' : '標準操作與保養週期圖解'}
            </text>
            <circle cx="260" cy="245" r="88" stroke={accent} strokeDasharray="8 4" />
            <rect x="198" y="185" width="124" height="120" />
            <circle cx="260" cy="245" r="34" stroke="#ffffff" />
            <line x1="260" y1="157" x2="380" y2="132" stroke={accent} />
            <text x="386" y="136" fill="#ffffff" stroke="none" fontSize="11">ITEM 01 · 主軸承總成</text>
            <line x1="322" y1="245" x2="380" y2="245" stroke={accent} />
            <text x="386" y="249" fill="#ffffff" stroke="none" fontSize="11">ITEM 02 · 壓力感測器</text>
            <rect x="490" y="68" width="370" height="350" stroke="#35373c" />
            <text x="510" y="102" fill="#fffa00" stroke="none" fontSize="13" fontWeight="700">零件及標準參數節錄</text>
            {[
              ['ITEM 01', '主液壓泵總成', 'P/N 708-2L-00420', 'QTY 1'],
              ['ITEM 02', '高壓油封修理包', 'P/N 707-99-58210', 'QTY 2'],
              ['ITEM 03', '主濾芯 (10 Micron)', 'P/N 207-60-71182', 'QTY 4'],
              ['ITEM 04', '安全閥校驗組件', 'P/N 723-40-56301', 'QTY 1'],
              ['ITEM 05', '冷卻器溫控感應器', 'P/N 7861-93-3320', 'QTY 2'],
            ].map((row, idx) => (
              <g key={row[0]}>
                <line x1="504" y1={122 + idx * 52} x2="846" y2={122 + idx * 52} stroke="#26272c" />
                <text x="510" y={148 + idx * 52} fill="#fffa00" stroke="none" fontFamily="JetBrains Mono, monospace" fontSize="11">{row[0]}</text>
                <text x="585" y={148 + idx * 52} fill="#ffffff" stroke="none" fontSize="12">{row[1]}</text>
                <text x="720" y={148 + idx * 52} fill="#8a8f98" stroke="none" fontFamily="JetBrains Mono, monospace" fontSize="10.5">{row[2]}</text>
              </g>
            ))}
          </g>
        )}
      </svg>
    );
  };

  return (
    <div
      className="ef-modal-backdrop is-open"
      role="dialog"
      aria-modal="true"
      aria-label={drawing.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ef-modal ef-modal--cinema" style={{ width: 'min(1060px, 96vw)' }}>
        <div className="ef-chromabar" />
        <div className="ef-modal__header">
          <div className="plt-row">
            <span className="ef-cinema-tag">{drawing.category}</span>
            <span className="ef-mono" style={{ color: 'var(--ef-signal-play)', fontSize: 'var(--ef-text-sm)' }}>
              {drawing.docCode}
            </span>
            <strong>{drawing.title}</strong>
          </div>
          <div className="plt-row">
            <span className="ef-mono" style={{ fontSize: '0.78rem', color: '#c4c7ce' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))} aria-label="縮小">
              <ZoomOut size={16} />
            </button>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))} aria-label="放大">
              <ZoomIn size={16} />
            </button>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={resetView} aria-label="重設視角">
              <RotateCcw size={15} />
            </button>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="關閉預覽">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="ef-modal__body" style={{ padding: 14 }}>
          <div
            className="plt-drawing-stage"
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) => Math.max(0.5, Math.min(4, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2)))));
            }}
            onMouseDown={(e) => {
              setDragging(true);
              setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
            }}
            onMouseMove={(e) => {
              if (!dragging) return;
              setOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
            }}
            onMouseUp={() => setDragging(false)}
            onMouseLeave={() => setDragging(false)}
          >
            {drawing.fileType === 'pdf' && drawing.fileUrl ? (
              <iframe src={drawing.fileUrl} title={drawing.title} style={{ width: '100%', height: '100%', border: 'none' }} />
            ) : (
              <div
                style={{
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                  transition: dragging ? 'none' : 'transform 140ms var(--ef-ease-mech)',
                }}
              >
                {drawing.fileType === 'image' && drawing.fileUrl ? (
                  <img src={drawing.fileUrl} alt={drawing.title} style={{ maxWidth: '860px', maxHeight: '520px', display: 'block' }} />
                ) : (
                  renderSchematicSvg()
                )}
              </div>
            )}
          </div>
        </div>

        <div className="ef-modal__footer" style={{ backgroundColor: '#101010', borderTopColor: '#26272c', justifyContent: 'space-between' }}>
          <span className="ef-mono" style={{ fontSize: '0.78rem', color: '#8a8f98' }}>
            滾輪縮放 · 拖曳平移 · 適用機型：{drawing.model}（關聯機號：{drawing.relatedAssetCodes.join(', ') || '全系列'}）
          </span>
          <button
            type="button"
            className="ef-btn ef-btn--signal ef-btn--sm"
            onClick={() => window.print()}
          >
            <Download size={14} /> 列印 / 匯出圖紙
          </button>
        </div>
      </div>
    </div>
  );
};
