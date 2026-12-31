import React, { useMemo, useState } from 'react';
import { Phone, RotateCcw, Users, ZoomIn, ZoomOut } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type { StaffMember } from '../../types/domain';

interface LayoutNode {
  member: StaffMember;
  x: number;
  y: number;
  level: number;
}

export const OrganizationModule: React.FC = () => {
  const { staff, setRoute, maintenanceRecords } = usePlatform();

  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 30, y: 24 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState<string>('st-01');
  const [teamFilter, setTeamFilter] = useState<string>('全部');

  const teams = useMemo(() => ['全部', ...Array.from(new Set(staff.map((s) => s.team)))], [staff]);

  // Dynamically compute multi-tier org chart from live staff managerId links
  const { nodes, edges, canvasWidth, canvasHeight } = useMemo(() => {
    const visibleStaff =
      teamFilter === '全部'
        ? staff
        : staff.filter((s) => s.team === teamFilter || s.managerId === null || staff.some((c) => c.team === teamFilter && c.managerId === s.id));

    const idSet = new Set(visibleStaff.map((s) => s.id));
    const roots = visibleStaff.filter((s) => !s.managerId || !idSet.has(s.managerId));
    const childrenMap = new Map<string, StaffMember[]>();
    for (const s of visibleStaff) {
      if (s.managerId && idSet.has(s.managerId)) {
        const list = childrenMap.get(s.managerId) || [];
        list.push(s);
        childrenMap.set(s.managerId, list);
      }
    }

    // BFS up to 3 levels (or show all direct reports when team-filtered, max 28 nodes for crisp legibility)
    const levels: StaffMember[][] = [];
    const visited = new Set<string>();
    let frontier = roots;
    let depth = 0;
    const maxPerLevel = teamFilter === '全部' ? [2, 8, 12] : [2, 10, 16];

    while (frontier.length > 0 && depth < 3) {
      const slice = frontier.filter((m) => !visited.has(m.id)).slice(0, maxPerLevel[depth] ?? 10);
      if (slice.length === 0) break;
      slice.forEach((m) => visited.add(m.id));
      levels.push(slice);
      const next: StaffMember[] = [];
      for (const m of slice) {
        const kids = childrenMap.get(m.id) || [];
        // Keep supervisors/engineers/leads prioritized, plus newly added custom staff!
        const sortedKids = [...kids].sort((a, b) => {
          const aNew = a.id.startsWith('st-17') ? -1 : 0;
          const bNew = b.id.startsWith('st-17') ? -1 : 0;
          if (aNew !== bNew) return aNew - bNew;
          return (childrenMap.get(b.id)?.length || 0) - (childrenMap.get(a.id)?.length || 0);
        });
        next.push(...sortedKids);
      }
      frontier = next;
      depth += 1;
    }

    const colGap = 232;
    const maxRowCount = Math.max(1, ...levels.map((lv) => lv.length));
    const width = Math.max(1280, maxRowCount * colGap + 80);
    const height = Math.max(580, levels.length * 170 + 120);

    const laidOut: LayoutNode[] = [];
    levels.forEach((row, lvIdx) => {
      const rowWidth = row.length * colGap - 22;
      const startX = Math.max(30, Math.round((width - rowWidth) / 2));
      const y = 28 + lvIdx * 162;
      row.forEach((member, idx) => {
        laidOut.push({ member, x: startX + idx * colGap, y, level: lvIdx });
      });
    });

    const posMap = new Map(laidOut.map((n) => [n.member.id, n]));
    const edgeList: { id: string; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const node of laidOut) {
      if (node.member.managerId && posMap.has(node.member.managerId)) {
        const parent = posMap.get(node.member.managerId)!;
        edgeList.push({
          id: `${parent.member.id}-${node.member.id}`,
          x1: parent.x + 105,
          y1: parent.y + 92,
          x2: node.x + 105,
          y2: node.y,
        });
      }
    }

    return { nodes: laidOut, edges: edgeList, canvasWidth: width, canvasHeight: height };
  }, [staff, teamFilter]);

  const selectedMember = staff.find((s) => s.id === selectedId) || staff[0];
  const directReports = useMemo(() => staff.filter((s) => s.managerId === selectedMember.id), [staff, selectedMember.id]);
  const memberRepairCount = useMemo(
    () => maintenanceRecords.filter((r) => r.technicianIds.includes(selectedMember.id)).length,
    [maintenanceRecords, selectedMember.id]
  );

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">09 // DEPARTMENT ORGANIZATION</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">部門組織（互動式組織圖畫布）</h1>
          </div>
          <p className="plt-page-head__desc">
            可拖曳平移與縮放檢視機械部組織架構，即時連動「人員管理」共 {staff.length} 名部門人員資料與上下級匯報關係
          </p>
        </div>
        <div className="plt-row">
          <EfFilterSelect
            ariaLabel="組別架構篩選"
            prefix="組別"
            align="right"
            minMenuWidth={220}
            value={teamFilter}
            onChange={setTeamFilter}
            options={teams.map((t) => ({
              value: t,
              label: t === '全部' ? '顯示全部組別架構' : t,
            }))}
          />
          <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={() => setRoute('staff')}>
            <Users size={14} /> 前往人員管理（子功能）
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 330px', gap: 16 }} className="plt-org-grid-wrap">
        {/* Interactive Pan/Zoom Org Chart Canvas */}
        <div
          className="plt-org-viewport"
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(0.5, Math.min(1.6, Number((z + (e.deltaY < 0 ? 0.08 : -0.08)).toFixed(2)))));
          }}
          onMouseDown={(e) => {
            setDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
          }}
          onMouseMove={(e) => {
            if (!dragging) return;
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
        >
          <div
            style={{
              position: 'relative',
              width: canvasWidth,
              height: canvasHeight,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
            }}
          >
            {/* Orthogonal SVG Connectors */}
            <svg width={canvasWidth} height={canvasHeight} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              {edges.map((ed) => {
                const midY = (ed.y1 + ed.y2) / 2;
                return (
                  <path
                    key={ed.id}
                    d={`M ${ed.x1} ${ed.y1} L ${ed.x1} ${midY} L ${ed.x2} ${midY} L ${ed.x2} ${ed.y2}`}
                    fill="none"
                    className="plt-org-edge"
                  />
                );
              })}
            </svg>

            {/* Org Nodes */}
            {nodes.map(({ member, x, y, level }) => {
              const subCount = staff.filter((s) => s.managerId === member.id).length;
              return (
                <div
                  key={member.id}
                  className={`plt-org-node ${selectedId === member.id ? 'is-selected' : ''}`}
                  style={{
                    left: x,
                    top: y,
                    borderTopColor: level === 0 ? 'var(--ef-signal)' : level === 1 ? 'var(--ef-ink-primary)' : 'var(--ef-protocol)',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(member.id);
                  }}
                >
                  <div className="plt-row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="ef-mono" style={{ fontSize: '0.7rem', color: 'var(--ef-ink-muted)' }}>{member.empNo}</span>
                    <span className="ef-news-card__cat" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>{member.role}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                    {member.name}
                    <span style={{ marginLeft: 6, fontSize: '0.74rem', fontWeight: 500, color: 'var(--ef-ink-muted)' }}>{member.enName}</span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ef-ink-secondary)', marginTop: 2 }}>{member.title}</div>
                  <div className="ef-mono" style={{ fontSize: '0.72rem', color: 'var(--ef-ink-secondary)', marginTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{member.team}</span>
                    {subCount > 0 && <strong style={{ color: 'var(--ef-ink-primary)' }}>直屬 {subCount} 人</strong>}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="plt-org-controls">
            <span className="ef-mono" style={{ padding: '6px 10px', background: 'var(--ef-bg-elevated)', border: '1px solid var(--ef-border-ink)', fontSize: '0.76rem', fontWeight: 700 }}>
              {Math.round(zoom * 100)}%
            </span>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.12).toFixed(2))))} aria-label="放大">
              <ZoomIn size={16} />
            </button>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.12).toFixed(2))))} aria-label="縮小">
              <ZoomOut size={16} />
            </button>
            <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => { setZoom(0.88); setPan({ x: 30, y: 24 }); }} aria-label="重設畫布">
              <RotateCcw size={15} />
            </button>
          </div>
        </div>

        {/* Linked Staff Inspector Card */}
        <aside className="ef-panel plt-stack" style={{ padding: 18, alignSelf: 'start', borderTop: '4px solid var(--ef-signal)' }}>
          <div>
            <div className="ef-mono" style={{ fontSize: '0.74rem', color: 'var(--ef-ink-muted)' }}>
              [ STAFF NODE // {selectedMember.empNo} ]
            </div>
            <h2 style={{ margin: '4px 0 2px', fontSize: '1.25rem' }}>{selectedMember.name}</h2>
            <div style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
              {selectedMember.title} · {selectedMember.team}
            </div>
          </div>
          <div className="ef-chromabar" />

          <div className="plt-stack" style={{ gap: 8, fontSize: 'var(--ef-text-sm)' }}>
            <div className="ef-kv"><span className="ef-kv__key">權限角色</span><span className="ef-kv__val">{selectedMember.role}</span></div>
            <div className="ef-kv ef-kv--yellow"><span className="ef-kv__key">負責範圍</span><span className="ef-kv__val">{selectedMember.companyScope} · {selectedMember.siteAssigned}</span></div>
            <div className="plt-row" style={{ gap: 6 }}><Phone size={14} /><span className="ef-mono">{selectedMember.phone}</span></div>
            <div className="ef-mono" style={{ fontSize: '0.78rem', color: 'var(--ef-ink-secondary)' }}>帳號：{selectedMember.username}（{selectedMember.accountActive ? '啟用中' : '已停用'}）</div>
            <div className="ef-mono" style={{ fontSize: '0.78rem' }}>累計參與維修紀錄：<strong>{memberRepairCount}</strong> 宗</div>
          </div>

          <div>
            <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>持有專業證照</strong>
            <div className="plt-row" style={{ gap: 6 }}>
              {selectedMember.certifications.map((c) => (
                <span key={c} className="ef-news-card__cat">{c}</span>
              ))}
            </div>
          </div>

          <div>
            <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>直屬團隊成員（{directReports.length} 人）</strong>
            {directReports.length === 0 ? (
              <span className="ef-help">此職位無直屬下屬</span>
            ) : (
              <div className="plt-stack" style={{ gap: 6, maxHeight: 156, overflowY: 'auto' }}>
                {directReports.slice(0, 8).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    className="ef-card-action"
                    style={{ padding: '7px 10px' }}
                    onClick={() => setSelectedId(sub.id)}
                  >
                    <div className="plt-row" style={{ justifyContent: 'space-between' }}>
                      <strong style={{ fontSize: '0.82rem' }}>{sub.name}</strong>
                      <span className="ef-mono" style={{ fontSize: '0.7rem', color: 'var(--ef-ink-muted)' }}>{sub.empNo}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ef-ink-secondary)' }}>{sub.title}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" className="ef-btn ef-btn--light ef-btn--sm ef-btn--block" onClick={() => setRoute('staff')}>
            於「人員管理」編輯此帳號與匯報關係
          </button>
        </aside>
      </div>
    </div>
  );
};
