import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, UserPlus, X } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { EfFilterSelect } from '../../components/ui/EfFilterSelect';
import type { CompanyFilter, StaffMember, StaffRole } from '../../types/domain';

export const StaffModule: React.FC = () => {
  const { staff, setRoute, saveStaffMember, toggleStaffAccountActive, pushToast } = usePlatform();

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'全部' | StaffRole>('全部');
  const [teamFilter, setTeamFilter] = useState('全部');
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Controlled modal fields
  const [formEmpNo, setFormEmpNo] = useState('');
  const [formName, setFormName] = useState('');
  const [formEnName, setFormEnName] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formTeam, setFormTeam] = useState('大機維修組');
  const [formCompanyScope, setFormCompanyScope] = useState<CompanyFilter>('全部');
  const [formSiteAssigned, setFormSiteAssigned] = useState('藍地總廠');
  const [formPhone, setFormPhone] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formManagerId, setFormManagerId] = useState<string>('st-03');
  const [formRole, setFormRole] = useState<StaffRole>('前線技工');
  const [formActive, setFormActive] = useState<boolean>(true);
  const [formCerts, setFormCerts] = useState<string>('');

  const openEditStaff = (s: StaffMember) => {
    setFormEmpNo(s.empNo);
    setFormName(s.name);
    setFormEnName(s.enName);
    setFormTitle(s.title);
    setFormTeam(s.team);
    setFormCompanyScope(s.companyScope);
    setFormSiteAssigned(s.siteAssigned);
    setFormPhone(s.phone);
    setFormUsername(s.username);
    setFormManagerId(s.managerId || '');
    setFormRole(s.role);
    setFormActive(s.accountActive);
    setFormCerts(s.certifications.join('、'));
    setEditingStaff(s);
    setCreateOpen(false);
  };

  const openCreateStaff = () => {
    const nextNum = String(staff.length + 1).padStart(3, '0');
    setFormEmpNo(`PM-${nextNum}`);
    setFormName('');
    setFormEnName('');
    setFormTitle('重型機械技工');
    setFormTeam('大機維修組');
    setFormCompanyScope('全部');
    setFormSiteAssigned('藍地總廠');
    setFormPhone('9123 4567');
    setFormUsername(`pm${nextNum}`);
    setFormManagerId('st-03');
    setFormRole('前線技工');
    setFormActive(true);
    setFormCerts('平安卡、重型機械維修證書');
    setEditingStaff(null);
    setCreateOpen(true);
  };

  const handleSaveStaff = () => {
    if (!formName.trim() || !formUsername.trim()) {
      pushToast('請填寫中文姓名與登入帳號', 'danger');
      return;
    }
    const certs = formCerts
      .split(/[、,，]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    saveStaffMember({
      id: editingStaff?.id,
      empNo: formEmpNo.trim() || `PM-${String(staff.length + 1).padStart(3, '0')}`,
      name: formName.trim(),
      enName: formEnName.trim() || formUsername.trim().toUpperCase(),
      title: formTitle.trim() || '機械部技術員',
      team: formTeam.trim() || '大機維修組',
      companyScope: formCompanyScope,
      role: formRole,
      managerId: formManagerId ? formManagerId : null,
      phone: formPhone.trim() || '9000 0000',
      email: editingStaff?.email || `${formUsername.trim().toLowerCase()}@hkplant.hk`,
      username: formUsername.trim().toLowerCase(),
      accountActive: formActive,
      certifications: certs.length > 0 ? certs : ['平安卡'],
      siteAssigned: formSiteAssigned.trim() || '藍地總廠',
    });
    setEditingStaff(null);
    setCreateOpen(false);
  };

  const teams = useMemo(() => ['全部', ...Array.from(new Set(staff.map((s) => s.team)))], [staff]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter !== '全部' && s.role !== roleFilter) return false;
      if (teamFilter !== '全部' && s.team !== teamFilter) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.empNo.toLowerCase().includes(q) &&
        !s.title.toLowerCase().includes(q) &&
        !s.username.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [staff, roleFilter, teamFilter, query]);

  const managerName = (id: string | null) => staff.find((s) => s.id === id)?.name || '—（部門最高主管）';

  return (
    <div className="plt-stack">
      <div className="plt-page-head">
        <div className="plt-page-head__left">
          <div className="ef-section-title">
            <div className="ef-section-title__en-row">
              <span className="ef-section-title__arrowbox"><span className="ef-section-title__arrow">↘</span></span>
              <span className="ef-section-title__en">09-A // PERSONNEL &amp; ACCOUNTS</span>
            </div>
            <h1 className="ef-section-title__zh plt-page-head__title">人員管理（部門組織子功能）</h1>
          </div>
          <p className="plt-page-head__desc">
            管理機械部 {staff.length} 名人員資料、專業證照、匯報主管與平台帳號權限；異動將即時連動組織圖畫布及維修審核名單
          </p>
        </div>
        <div className="plt-row">
          <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => setRoute('organization')}>
            <ArrowLeft size={14} /> 返回組織圖畫布
          </button>
          <button type="button" className="ef-btn ef-btn--tactical ef-btn--sm" onClick={openCreateStaff}>
            <UserPlus size={14} /> 新增人員及帳號
          </button>
        </div>
      </div>

      <div>
        <div className="ef-table-toolbar">
          <div className="plt-row" style={{ flex: 1 }}>
            <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 300 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ef-ink-muted)' }} />
              <input
                type="search"
                className="ef-input"
                style={{ minHeight: 38, padding: '6px 12px 6px 34px', fontSize: 'var(--ef-text-sm)' }}
                placeholder="搜尋姓名、工號、職位或帳號..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <EfFilterSelect
              ariaLabel="組別篩選"
              prefix="組別"
              value={teamFilter}
              onChange={setTeamFilter}
              minMenuWidth={210}
              options={teams.map((t) => ({ value: t, label: t === '全部' ? '全部組別' : t }))}
            />
            <EfFilterSelect<'全部' | StaffRole>
              ariaLabel="系統角色篩選"
              prefix="權限"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: '全部', label: '全部系統角色' },
                { value: '部門主管', label: '部門主管' },
                { value: '維修主管', label: '維修主管' },
                { value: '工程師', label: '工程師' },
                { value: '前線技工', label: '前線技工' },
                { value: '行政文員', label: '行政文員' },
              ]}
            />
          </div>
          <span className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', color: 'var(--ef-ink-secondary)' }}>
            共 {filtered.length} 名人員
          </span>
        </div>

        <div className="ef-table-wrap">
          <table className="ef-table">
            <thead>
              <tr>
                <th>工號</th>
                <th>姓名 / 職位</th>
                <th>組別 / 匯報主管</th>
                <th>駐場位置</th>
                <th>聯絡電話</th>
                <th className="is-highlight">登入帳號 / 權限角色</th>
                <th>帳號狀態</th>
                <th>管理</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td className="ef-mono" style={{ fontWeight: 700 }}>{s.empNo}</td>
                  <td>
                    <strong>{s.name}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--ef-ink-muted)' }}>{s.title}</div>
                  </td>
                  <td>
                    <div>{s.team}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ef-ink-muted)' }}>匯報：{managerName(s.managerId)}</div>
                  </td>
                  <td>{s.siteAssigned}</td>
                  <td className="ef-mono">{s.phone}</td>
                  <td>
                    <span className="ef-mono" style={{ fontWeight: 700 }}>{s.username}</span>
                    <span className="ef-news-card__cat" style={{ marginLeft: 8 }}>{s.role}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      title="點擊切換帳號啟用狀態"
                      onClick={() => toggleStaffAccountActive(s.id)}
                    >
                      <span className={`ef-status ${s.accountActive ? '' : 'ef-status--danger'}`}>
                        <span className="ef-status__dot" />
                        <span>{s.accountActive ? '啟用中' : '已停用'}</span>
                      </span>
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ef-btn ef-btn--light ef-btn--sm"
                      style={{ minHeight: 28, padding: '0 10px 0 22px', fontSize: '0.74rem' }}
                      onClick={() => openEditStaff(s)}
                    >
                      編輯帳號
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Staff & Account Modal UI */}
      {(editingStaff || createOpen) && (
        <div
          className="ef-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditingStaff(null);
              setCreateOpen(false);
            }
          }}
        >
          <div className="ef-modal" style={{ width: 'min(580px, 96vw)' }}>
            <div className="ef-chromabar" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code">[ STAFF ACCOUNT // {editingStaff?.empNo || 'NEW'} ]</div>
                <strong>{editingStaff ? `編輯人員與帳號：${editingStaff.name}` : '新增機械部人員及平台帳號'}</strong>
              </div>
              <button type="button" className="ef-circle-btn" style={{ width: 34, height: 34 }} onClick={() => { setEditingStaff(null); setCreateOpen(false); }}>
                <X size={16} />
              </button>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="plt-grid-2">
                <div className="ef-field">
                  <label className="ef-label">中文姓名 *</label>
                  <input className="ef-input" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="例如：陳大文" />
                </div>
                <div className="ef-field">
                  <label className="ef-label">工號 / 英文名</label>
                  <div className="plt-row" style={{ gap: 6 }}>
                    <input className="ef-input ef-mono" style={{ flex: 0.8 }} value={formEmpNo} onChange={(e) => setFormEmpNo(e.target.value)} />
                    <input className="ef-input" style={{ flex: 1.2 }} value={formEnName} onChange={(e) => setFormEnName(e.target.value)} placeholder="Chan Tai Man" />
                  </div>
                </div>
                <div className="ef-field">
                  <label className="ef-label">職位名稱</label>
                  <input className="ef-input" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="例如：重型機械技工" />
                </div>
                <div className="ef-field">
                  <label className="ef-label">所屬組別</label>
                  <input className="ef-input" value={formTeam} onChange={(e) => setFormTeam(e.target.value)} />
                </div>
                <div className="ef-field">
                  <label className="ef-label">直屬匯報主管（即時連動組織圖）</label>
                  <EfFilterSelect
                    ariaLabel="直屬匯報主管"
                    hideIcon
                    fullWidth
                    value={formManagerId}
                    onChange={setFormManagerId}
                    options={[
                      { value: '', label: '— 無（部門最高主管）' },
                      ...staff
                        .filter((m) => m.id !== editingStaff?.id)
                        .slice(0, 24)
                        .map((m) => ({
                          value: m.id,
                          label: m.name,
                          meta: `${m.title} · ${m.team}`,
                        })),
                    ]}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">負責公司 / 駐場位置</label>
                  <div className="plt-row" style={{ gap: 6 }}>
                    <div style={{ width: 96 }}>
                      <EfFilterSelect<CompanyFilter>
                        ariaLabel="負責公司範圍"
                        hideIcon
                        fullWidth
                        value={formCompanyScope}
                        onChange={setFormCompanyScope}
                        options={[
                          { value: '全部', label: '三間公司' },
                          { value: '建榮', label: '建榮' },
                          { value: '鑽達', label: '鑽達' },
                          { value: '永峰', label: '永峰' },
                        ]}
                      />
                    </div>
                    <input className="ef-input" style={{ flex: 1 }} value={formSiteAssigned} onChange={(e) => setFormSiteAssigned(e.target.value)} />
                  </div>
                </div>
                <div className="ef-field">
                  <label className="ef-label">登入帳號 *</label>
                  <input className="ef-input ef-mono" value={formUsername} onChange={(e) => setFormUsername(e.target.value)} placeholder="pm057" />
                </div>
                <div className="ef-field">
                  <label className="ef-label">系統權限角色</label>
                  <EfFilterSelect<StaffRole>
                    ariaLabel="系統權限角色"
                    hideIcon
                    fullWidth
                    value={formRole}
                    onChange={setFormRole}
                    options={[
                      { value: '部門主管', label: '部門主管', meta: '全權限＋審核' },
                      { value: '維修主管', label: '維修主管', meta: '可審核維修單' },
                      { value: '工程師', label: '工程師', meta: '證書與圖紙' },
                      { value: '前線技工', label: '前線技工', meta: '維修與機鐘' },
                      { value: '行政文員', label: '行政文員', meta: '公告與文控' },
                    ]}
                  />
                </div>
                <div className="ef-field">
                  <label className="ef-label">聯絡電話</label>
                  <input className="ef-input ef-mono" value={formPhone} onChange={(e) => setFormPhone(e.target.value)} />
                </div>
                <div className="ef-field">
                  <label className="ef-label">持有專業證照（頓號或逗號分隔）</label>
                  <input className="ef-input" value={formCerts} onChange={(e) => setFormCerts(e.target.value)} />
                </div>
              </div>
              <label className="ef-switch">
                <input type="checkbox" checked={formActive} onChange={(e) => setFormActive(e.target.checked)} />
                <span className="ef-switch__track"><span className="ef-switch__thumb" /></span>
                <span>啟用此人員之系統登入帳號</span>
              </label>
            </div>
            <div className="ef-modal__footer">
              <button type="button" className="ef-btn ef-btn--light ef-btn--sm" onClick={() => { setEditingStaff(null); setCreateOpen(false); }}>取消</button>
              <button
                type="button"
                className="ef-btn ef-btn--tactical ef-btn--sm"
                onClick={handleSaveStaff}
              >
                儲存人員設定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
