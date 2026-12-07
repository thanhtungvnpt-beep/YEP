import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Car,
  Check,
  Download,
  Flag,
  Gift,
  Lock,
  Plus,
  Search,
  Settings,
  Shield,
  Sliders,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AppBootstrapData,
  AuthState,
  EventRecord,
  GameConfig,
  Participant,
  Prize,
  RacerConfig,
} from '../../types';
import { apiClient, parseCsvOrTsv } from '../../services/apiClient';
import { AnimalAvatar } from '../../components/AnimalAvatar';
import {
  ANIMAL_PRESETS,
  KART_PALETTE,
  VEHICLE_TYPES,
  VIETNAMESE_DEPARTMENTS,
} from '../../utils/racerPresets';
import { formatClock } from '../../components/BroadcastHeader';

type AdminTab =
  | 'OVERVIEW'
  | 'EVENT'
  | 'PARTICIPANTS'
  | 'RACERS'
  | 'TRACK'
  | 'GAME_CONFIG'
  | 'PRIZES'
  | 'LOTTERY'
  | 'RESULTS'
  | 'AUDIT';

interface AdminControlCenterProps {
  data: AppBootstrapData;
  auth: AuthState;
  raceStatusLabel: string;
  onDataRefresh: () => Promise<void>;
  onRequestAuth: () => void;
  onGoToLottery: () => void;
}

export const AdminControlCenter: React.FC<AdminControlCenterProps> = ({
  data,
  auth,
  raceStatusLabel,
  onDataRefresh,
  onRequestAuth,
  onGoToLottery,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('OVERVIEW');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Event form
  const [eventDraft, setEventDraft] = useState<EventRecord>(data.event);
  // Game config form
  const [configDraft, setConfigDraft] = useState<GameConfig>(data.gameConfig);

  // Participants state
  const [partSearch, setPartSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [newEmpId, setNewEmpId] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newDept, setNewDept] = useState(VIETNAMESE_DEPARTMENTS[0]);
  const [newFactory, setNewFactory] = useState('Trụ sở Chính');
  const [csvInput, setCsvInput] = useState('');
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  // Prize create form
  const [newPrizeName, setNewPrizeName] = useState('');
  const [newPrizeTier, setNewPrizeTier] = useState<Prize['tier']>('CONSOLATION');
  const [newPrizeQty, setNewPrizeQty] = useState(1);
  const [newPrizeCond, setNewPrizeCond] = useState('Tất cả nhân viên tham gia');
  const [newPrizeAllowMulti, setNewPrizeAllowMulti] = useState(false);

  // Operator passcode update
  const [opPasscode, setOpPasscode] = useState('');

  const isAdmin = auth.role === 'ADMIN';
  const isOperatorOrAdmin = auth.role === 'ADMIN' || auth.role === 'OPERATOR';

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
  };

  const runAction = async (fn: () => Promise<void>, successText?: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      await onDataRefresh();
      if (successText) notify('ok', successText);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const departments = useMemo(() => {
    const s = new Set(data.participants.map((p) => p.department));
    return ['ALL', ...Array.from(s)];
  }, [data.participants]);

  const filteredParticipants = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    return data.participants.filter((p) => {
      if (deptFilter !== 'ALL' && p.department !== deptFilter) return false;
      if (!q) return true;
      return (
        p.employeeId.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        (p.racerId ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.participants, partSearch, deptFilter]);

  const stats = useMemo(() => {
    const eligible = data.participants.filter((p) => p.active && p.eligibleForLottery).length;
    const assigned = data.racers.filter((r) => r.participantId !== null).length;
    const totalPrizesQty = data.prizes.reduce((acc, p) => acc + p.quantity, 0);
    const awardedQty = data.prizes.reduce((acc, p) => acc + p.winnersCount, 0);
    return {
      totalParticipants: data.participants.length,
      eligible,
      assigned,
      totalPrizesQty,
      awardedQty,
    };
  }, [data]);

  const menuItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'OVERVIEW', label: '1. Tổng quan', icon: <Activity className="w-4 h-4" /> },
    { id: 'EVENT', label: '2. Quản lý sự kiện', icon: <Flag className="w-4 h-4" /> },
    { id: 'PARTICIPANTS', label: '3. Người tham gia', icon: <Users className="w-4 h-4" /> },
    { id: 'RACERS', label: '4. Nhân vật đua', icon: <Car className="w-4 h-4" /> },
    { id: 'TRACK', label: '5. Đường đua', icon: <Sliders className="w-4 h-4" /> },
    { id: 'GAME_CONFIG', label: '6. Cấu hình game', icon: <Settings className="w-4 h-4" /> },
    { id: 'PRIZES', label: '7. Giải thưởng', icon: <Trophy className="w-4 h-4" /> },
    { id: 'LOTTERY', label: '8. Bốc thăm', icon: <Gift className="w-4 h-4" /> },
    { id: 'RESULTS', label: '9. Kết quả', icon: <Award className="w-4 h-4" /> },
    { id: 'AUDIT', label: '10. Nhật ký hệ thống', icon: <Shield className="w-4 h-4" /> },
  ];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvInput(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const exportResultsCsv = () => {
    const header = 'MaNV,HoTen,PhongBan,GiaiThuong,MaRacer,TrangThai,ThoiGian,ChungNhanCSPRNG\n';
    const rows = data.lotteryResults
      .map(
        (r) =>
          `"${r.employeeId}","${r.fullName}","${r.department}","${r.prizeName}","${r.racerId ?? ''}","${
            r.isOfficial ? 'Chinh thuc' : 'Demo'
          }","${r.drawnAt}","${r.csprngSeedProof}"`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'crazy-race-pro-ket-qua.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-[#070d23] overflow-hidden">
      {/* Sidebar Menu */}
      <aside className="w-full md:w-64 shrink-0 bg-[#0a1333] border-b md:border-b-0 md:border-r border-sky-400/25 p-3 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto">
        {menuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              setFeedback(null);
            }}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id
                ? 'bg-sky-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* Access Guard Banner when not ADMIN */}
        {!isAdmin && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Bạn đang xem với quyền <strong>{auth.role}</strong>. Vui lòng đăng nhập quyền <strong>ADMIN</strong> để chỉnh sửa dữ liệu.
              </span>
            </div>
            <button
              type="button"
              onClick={onRequestAuth}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
            >
              Đăng nhập Quản trị
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                : 'bg-rose-950/60 border-rose-400/50 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 1. OVERVIEW */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-5">
            <h2 className="font-display font-bold text-xl text-white">Tổng quan Chương trình</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                { label: 'Tổng người tham gia', val: stats.totalParticipants, sub: 'Nhân viên trong danh sách' },
                { label: 'Người đủ điều kiện', val: stats.eligible, sub: 'Hợp lệ bốc thăm' },
                { label: 'Nhân vật đã gán', val: `${stats.assigned} / 50`, sub: 'Tay đua 3D sẵn sàng' },
                { label: 'Giải đã trao / Tổng', val: `${stats.awardedQty} / ${stats.totalPrizesQty}`, sub: `${data.prizes.length} hạng mục` },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4"
                >
                  <div className="text-xs text-sky-200/80">{card.label}</div>
                  <div className="font-display font-bold text-2xl text-amber-300 mt-1 tabular-nums">
                    {card.val}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{card.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4 space-y-2">
                <div className="text-xs font-bold text-sky-300 uppercase">Trạng thái Cuộc đua 3D</div>
                <div className="text-lg font-bold text-white">{raceStatusLabel}</div>
                <div className="text-xs text-slate-300">
                  Cấu hình hiện tại: {data.gameConfig.racerCount} tay đua · {data.gameConfig.laps} vòng · ~{data.gameConfig.targetDurationSec} giây
                </div>
              </div>
              <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4 space-y-2">
                <div className="text-xs font-bold text-amber-300 uppercase">Trạng thái Bốc thăm</div>
                <div className="text-lg font-bold text-white">
                  {data.lotteryDraws.some((d) => d.status === 'LOCKED')
                    ? 'Có phiên Snapshot đang khóa chờ quay'
                    : data.lotteryResults.length > 0
                    ? `Đã trao ${data.lotteryResults.length} giải chính thức`
                    : 'Sẵn sàng khởi tạo phiên bốc thăm'}
                </div>
                <button
                  type="button"
                  onClick={onGoToLottery}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  Mở Sân khấu Bốc thăm →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. EVENT MANAGEMENT */}
        {activeTab === 'EVENT' && (
          <div className="max-w-2xl space-y-4">
            <h2 className="font-display font-bold text-xl text-white">Quản lý Sự kiện</h2>
            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Tên sự kiện</label>
                <input
                  type="text"
                  value={eventDraft.name}
                  onChange={(e) => setEventDraft({ ...eventDraft, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Khẩu hiệu / Tiêu đề phụ</label>
                <input
                  type="text"
                  value={eventDraft.subtitle}
                  onChange={(e) => setEventDraft({ ...eventDraft, subtitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Ngày tổ chức</label>
                  <input
                    type="date"
                    value={eventDraft.date}
                    onChange={(e) => setEventDraft({ ...eventDraft, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Trạng thái</label>
                  <select
                    value={eventDraft.status}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, status: e.target.value as EventRecord['status'] })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="READY">READY</option>
                    <option value="LIVE">LIVE</option>
                    <option value="COMPLETED">COMPLETED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Địa điểm</label>
                <input
                  type="text"
                  value={eventDraft.location}
                  onChange={(e) => setEventDraft({ ...eventDraft, location: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white"
                />
              </div>
              <button
                type="button"
                disabled={!isAdmin || busy}
                onClick={() =>
                  runAction(
                    () => apiClient.updateEvent(eventDraft).then(() => undefined),
                    'Đã cập nhật thông tin sự kiện.'
                  )
                }
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Lưu thông tin sự kiện
              </button>
            </div>
          </div>
        )}

        {/* 3. PARTICIPANTS */}
        {activeTab === 'PARTICIPANTS' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-xl text-white">
                Quản lý Người tham gia ({data.participants.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={partSearch}
                    onChange={(e) => setPartSearch(e.target.value)}
                    placeholder="Tìm mã NV, họ tên..."
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-xs text-white"
                  />
                </div>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-xs text-white"
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d === 'ALL' ? 'Tất cả phòng ban' : d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Add single participant */}
            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Mã NV (duy nhất)</label>
                <input
                  type="text"
                  value={newEmpId}
                  onChange={(e) => setNewEmpId(e.target.value)}
                  placeholder="NV1051"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Họ và tên</label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Nguyễn Văn An"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Phòng ban</label>
                <input
                  type="text"
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Nhà máy / Đơn vị</label>
                <input
                  type="text"
                  value={newFactory}
                  onChange={(e) => setNewFactory(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-xs text-white"
                />
              </div>
              <button
                type="button"
                disabled={!isAdmin || busy || !newEmpId || !newFullName}
                onClick={() =>
                  runAction(async () => {
                    await apiClient.createParticipant({
                      employeeId: newEmpId,
                      fullName: newFullName,
                      department: newDept,
                      vendorOrFactory: newFactory,
                    });
                    setNewEmpId('');
                    setNewFullName('');
                  }, 'Đã thêm nhân viên mới.')
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-bold text-xs cursor-pointer h-[32px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm người</span>
              </button>
            </div>

            {/* Bulk Import CSV / Excel Copy-Paste */}
            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-sky-300">
                  Import nhanh từ CSV / Excel (Cột: Mã NV, Họ tên, Phòng ban, Nhà máy)
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Chọn file CSV</span>
                  <input type="file" accept=".csv,.tsv,.txt" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                rows={3}
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                placeholder={'NV2001, Trần Văn Bình, Kỹ thuật, Trụ sở Chính\nNV2002, Lê Thị Cúc, Sản xuất, Nhà máy A'}
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-sky-400/25 text-xs text-white font-mono"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceOnImport}
                    onChange={(e) => setReplaceOnImport(e.target.checked)}
                  />
                  <span>Thay thế toàn bộ danh sách hiện tại khi import</span>
                </label>
                <button
                  type="button"
                  disabled={!isAdmin || busy || !csvInput.trim()}
                  onClick={() => {
                    const parsed = parseCsvOrTsv(csvInput);
                    if (parsed.length === 0) {
                      notify('err', 'Không đọc được dòng dữ liệu hợp lệ nào.');
                      return;
                    }
                    runAction(async () => {
                      const res = await apiClient.importParticipants(parsed, replaceOnImport);
                      setCsvInput('');
                      notify('ok', `Import thành công ${res.inserted} người (bỏ qua ${res.skippedDuplicates} mã trùng).`);
                    });
                  }}
                  className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Import danh sách
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 overflow-hidden">
              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#091234] text-sky-300 sticky top-0">
                    <tr>
                      <th className="p-3">Mã NV</th>
                      <th className="p-3">Họ tên</th>
                      <th className="p-3">Phòng ban</th>
                      <th className="p-3">Đơn vị</th>
                      <th className="p-3">Racer ID</th>
                      <th className="p-3 text-center">Đủ ĐK Quay</th>
                      <th className="p-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/15">
                    {filteredParticipants.map((p: Participant) => (
                      <tr key={p.id} className="hover:bg-slate-900/40">
                        <td className="p-3 font-mono-num font-bold text-amber-300">{p.employeeId}</td>
                        <td className="p-3 font-semibold text-white">{p.fullName}</td>
                        <td className="p-3 text-slate-300">{p.department}</td>
                        <td className="p-3 text-slate-400">{p.vendorOrFactory}</td>
                        <td className="p-3 font-mono-num text-sky-300">{p.racerId ?? '—'}</td>
                        <td className="p-3 text-center">
                          <button
                            type="button"
                            disabled={!isAdmin || busy}
                            onClick={() =>
                              runAction(() =>
                                apiClient
                                  .updateParticipant(p.id, { eligibleForLottery: !p.eligibleForLottery })
                                  .then(() => undefined)
                              )
                            }
                            className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                              p.eligibleForLottery
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {p.eligibleForLottery ? 'Hợp lệ' : 'Loại trừ'}
                          </button>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            disabled={!isAdmin || busy}
                            onClick={() =>
                              runAction(
                                () => apiClient.deleteParticipant(p.id).then(() => undefined),
                                `Đã xóa ${p.employeeId}`
                              )
                            }
                            className="p-1 rounded text-rose-400 hover:bg-rose-950/60 disabled:opacity-40 cursor-pointer"
                            title="Xóa người tham gia"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4. RACERS MANAGEMENT */}
        {activeTab === 'RACERS' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-xl text-white">
                Nhân vật Đua & Phương tiện 3D ({data.racers.length})
              </h2>
              <button
                type="button"
                disabled={!isAdmin || busy}
                onClick={() =>
                  runAction(
                    () => apiClient.autoAssignRacers().then(() => undefined),
                    'Đã tự động gán 50 nhân viên vào 50 tay đua!'
                  )
                }
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Tự động gán 50 nhân viên
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {data.racers.map((r: RacerConfig) => (
                <div
                  key={r.racerId}
                  className="rounded-xl bg-[#0e1942] border border-sky-400/25 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center gap-3">
                    <AnimalAvatar animal={r.animal} primaryColor={r.primaryColor} size={42} />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-sm text-white truncate">
                        {r.racerId} · {r.displayName}
                      </div>
                      <div className="text-xs text-sky-300 truncate">{r.participantName}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <select
                      disabled={!isAdmin || busy}
                      value={r.animal}
                      onChange={(e) =>
                        runAction(() =>
                          apiClient.updateRacer(r.racerId, { animal: e.target.value as RacerConfig['animal'] }).then(() => undefined)
                        )
                      }
                      className="px-2 py-1.5 rounded-lg bg-slate-900 border border-sky-400/25 text-white"
                    >
                      {ANIMAL_PRESETS.map((a) => (
                        <option key={a.animal} value={a.animal}>
                          {a.viLabel} ({a.animal})
                        </option>
                      ))}
                    </select>
                    <select
                      disabled={!isAdmin || busy}
                      value={r.vehicle}
                      onChange={(e) =>
                        runAction(() =>
                          apiClient.updateRacer(r.racerId, { vehicle: e.target.value as RacerConfig['vehicle'] }).then(() => undefined)
                        )
                      }
                      className="px-2 py-1.5 rounded-lg bg-slate-900 border border-sky-400/25 text-white"
                    >
                      {VEHICLE_TYPES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1">
                      {KART_PALETTE.slice(0, 6).map((pal) => (
                        <button
                          key={pal.primary}
                          type="button"
                          disabled={!isAdmin || busy}
                          onClick={() =>
                            runAction(() =>
                              apiClient
                                .updateRacer(r.racerId, { primaryColor: pal.primary, accentColor: pal.accent })
                                .then(() => undefined)
                            )
                          }
                          className={`w-5 h-5 rounded-full border cursor-pointer flex items-center justify-center ${
                            r.primaryColor === pal.primary ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: pal.primary }}
                        >
                          {r.primaryColor === pal.primary && <Check className="w-3 h-3 text-white" />}
                        </button>
                      ))}
                    </div>

                    <select
                      disabled={!isAdmin || busy}
                      value={r.participantId ?? ''}
                      onChange={(e) =>
                        runAction(() =>
                          apiClient
                            .updateRacer(r.racerId, { participantId: e.target.value || null })
                            .then(() => undefined)
                        )
                      }
                      className="max-w-[140px] px-2 py-1 rounded-lg bg-slate-900 border border-sky-400/25 text-[11px] text-slate-200"
                    >
                      <option value="">-- Chưa gán NV --</option>
                      {data.participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.employeeId} - {p.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. TRACK ZONES */}
        {activeTab === 'TRACK' && (
          <div className="space-y-4">
            <h2 className="font-display font-bold text-xl text-white">
              Đường đua: {data.track.name} ({data.track.totalLengthMeters}m)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.track.zones.map((z) => (
                <div
                  key={z.id}
                  className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-base text-white">{z.name}</h3>
                    <span
                      className="w-4 h-4 rounded-full border border-white/50"
                      style={{ backgroundColor: z.color }}
                    />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{z.description}</p>
                  <div className="text-[11px] font-mono-num text-sky-300">
                    Đoạn spline: {Math.round(z.startT * 100)}% → {Math.round(z.endT * 100)}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. GAME CONFIG */}
        {activeTab === 'GAME_CONFIG' && (
          <div className="max-w-2xl space-y-4">
            <h2 className="font-display font-bold text-xl text-white">Cấu hình Bộ máy Đua 3D</h2>
            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Số tay đua (5–50)</label>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    value={configDraft.racerCount}
                    onChange={(e) => setConfigDraft({ ...configDraft, racerCount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Số vòng đua</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={configDraft.laps}
                    onChange={(e) => setConfigDraft({ ...configDraft, laps: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Thời lượng mục tiêu (giây)</label>
                  <input
                    type="number"
                    min={25}
                    max={300}
                    value={configDraft.targetDurationSec}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, targetDurationSec: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-white font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex justify-between text-slate-300 font-semibold mb-1">
                    <span>Tần suất Banana Attack</span>
                    <span className="text-amber-300">{configDraft.bananaFrequency}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={configDraft.bananaFrequency}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, bananaFrequency: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-slate-300 font-semibold mb-1">
                    <span>Tần suất Nitro Boost</span>
                    <span className="text-cyan-300">{configDraft.nitroFrequency}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={configDraft.nitroFrequency}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, nitroFrequency: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Tốc độ cơ bản</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.5}
                    max={2.5}
                    value={configDraft.baseSpeed}
                    onChange={(e) => setConfigDraft({ ...configDraft, baseSpeed: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Chất lượng đồ họa 3D</label>
                  <select
                    value={configDraft.graphicsQuality}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        graphicsQuality: e.target.value as GameConfig['graphicsQuality'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-white"
                  >
                    <option value="HIGH">HIGH (Bóng đổ + 2x DPR)</option>
                    <option value="BALANCED">BALANCED (Khuyên dùng 60 FPS)</option>
                    <option value="ECO">ECO (Thiết bị yếu)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configDraft.enableCollision}
                    onChange={(e) => setConfigDraft({ ...configDraft, enableCollision: e.target.checked })}
                  />
                  <span>Va chạm giữa xe</span>
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configDraft.enablePowerUps}
                    onChange={(e) => setConfigDraft({ ...configDraft, enablePowerUps: e.target.checked })}
                  />
                  <span>Hộp Power-up & Chướng ngại vật</span>
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configDraft.soundEnabled}
                    onChange={(e) => setConfigDraft({ ...configDraft, soundEnabled: e.target.checked })}
                  />
                  <span>Âm thanh hiệu ứng</span>
                </label>
              </div>

              <button
                type="button"
                disabled={!isOperatorOrAdmin || busy}
                onClick={() =>
                  runAction(
                    () => apiClient.updateGameConfig(configDraft).then(() => undefined),
                    'Đã lưu cấu hình Game Engine.'
                  )
                }
                className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-bold text-sm cursor-pointer"
              >
                Lưu cấu hình Game
              </button>
            </div>
          </div>
        )}

        {/* 7. PRIZES */}
        {activeTab === 'PRIZES' && (
          <div className="space-y-4">
            <h2 className="font-display font-bold text-xl text-white">Quản lý Giải thưởng</h2>

            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-300 mb-1">Tên giải thưởng</label>
                <input
                  type="text"
                  value={newPrizeName}
                  onChange={(e) => setNewPrizeName(e.target.value)}
                  placeholder="VD: Giải May Mắn — AirPods 4"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Hạng giải</label>
                <select
                  value={newPrizeTier}
                  onChange={(e) => setNewPrizeTier(e.target.value as Prize['tier'])}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-white"
                >
                  <option value="SPECIAL">Đặc Biệt</option>
                  <option value="FIRST">Giải Nhất</option>
                  <option value="SECOND">Giải Nhì</option>
                  <option value="THIRD">Giải Ba</option>
                  <option value="CONSOLATION">Khuyến Khích</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Số lượng</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newPrizeQty}
                  onChange={(e) => setNewPrizeQty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-sky-400/30 text-white font-mono-num"
                />
              </div>
              <button
                type="button"
                disabled={!isAdmin || busy || !newPrizeName.trim()}
                onClick={() =>
                  runAction(async () => {
                    await apiClient.createPrize({
                      name: newPrizeName,
                      tier: newPrizeTier,
                      quantity: newPrizeQty,
                      conditionText: newPrizeCond,
                      allowMultipleWins: newPrizeAllowMulti,
                    });
                    setNewPrizeName('');
                  }, 'Đã thêm giải thưởng mới.')
                }
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-bold h-[32px] cursor-pointer"
              >
                + Thêm giải
              </button>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={newPrizeCond}
                  onChange={(e) => setNewPrizeCond(e.target.value)}
                  placeholder="Điều kiện nhận giải..."
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-sky-400/25 text-white"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPrizeAllowMulti}
                  onChange={(e) => setNewPrizeAllowMulti(e.target.checked)}
                />
                <span>Cho phép người đã trúng tiếp tục trúng giải này</span>
              </label>
            </div>

            <div className="space-y-2.5">
              {data.prizes.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl bg-[#0e1942] border border-sky-400/25 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm text-white">{p.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {p.conditionText} · {p.allowMultipleWins ? 'Cho phép trúng nhiều giải' : 'Loại người đã trúng'}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-xs font-bold text-amber-300 bg-slate-900 px-3 py-1.5 rounded-lg border border-sky-400/20">
                      Đã trao: {p.winnersCount} / {p.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={!isAdmin || busy || p.winnersCount > 0}
                      onClick={() =>
                        runAction(
                          () => apiClient.deletePrize(p.id).then(() => undefined),
                          'Đã xóa giải thưởng.'
                        )
                      }
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 disabled:opacity-30 cursor-pointer"
                      title={p.winnersCount > 0 ? 'Không thể xóa giải đã trao' : 'Xóa giải'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 8. LOTTERY SNAPSHOTS OVERVIEW */}
        {activeTab === 'LOTTERY' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-xl text-white">Phiên Snapshot & Bốc thăm</h2>
              <button
                type="button"
                onClick={onGoToLottery}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Mở Sân khấu Bốc thăm Toàn màn hình
              </button>
            </div>
            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#091234] text-sky-300">
                  <tr>
                    <th className="p-3">Giải thưởng</th>
                    <th className="p-3">Số người hợp lệ</th>
                    <th className="p-3">SHA-256 Snapshot</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3">Người thực hiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-400/15">
                  {data.lotteryDraws.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-400">
                        Chưa có phiên bốc thăm nào được khóa. Vào Sân khấu Bốc thăm để khóa danh sách và quay số CSPRNG.
                      </td>
                    </tr>
                  ) : (
                    data.lotteryDraws.map((d) => (
                      <tr key={d.id}>
                        <td className="p-3 font-semibold text-white">{d.prizeName}</td>
                        <td className="p-3 font-mono-num text-amber-300">{d.eligibleCount}</td>
                        <td className="p-3 font-mono-num text-slate-300">{d.snapshotHash.slice(0, 20)}...</td>
                        <td className="p-3 font-bold text-emerald-300">{d.status}</td>
                        <td className="p-3 text-slate-300">{d.executedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 9. RESULTS */}
        {activeTab === 'RESULTS' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-xl text-white">
                Kết quả Trúng thưởng Chính thức ({data.lotteryResults.length})
              </h2>
              <button
                type="button"
                onClick={exportResultsCsv}
                disabled={data.lotteryResults.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-bold text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất CSV Kết quả</span>
              </button>
            </div>

            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#091234] text-sky-300">
                  <tr>
                    <th className="p-3">Mã NV</th>
                    <th className="p-3">Họ tên</th>
                    <th className="p-3">Phòng ban</th>
                    <th className="p-3">Giải thưởng</th>
                    <th className="p-3">Mã bằng chứng CSPRNG</th>
                    <th className="p-3">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-400/15">
                  {data.lotteryResults.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        Chưa có kết quả bốc thăm chính thức nào.
                      </td>
                    </tr>
                  ) : (
                    data.lotteryResults.map((r) => (
                      <tr key={r.id}>
                        <td className="p-3 font-mono-num font-bold text-amber-300">{r.employeeId}</td>
                        <td className="p-3 font-semibold text-white">{r.fullName}</td>
                        <td className="p-3 text-slate-300">{r.department}</td>
                        <td className="p-3 text-sky-200">{r.prizeName}</td>
                        <td className="p-3 font-mono-num text-emerald-300">{r.csprngSeedProof}</td>
                        <td className="p-3 text-slate-400">{new Date(r.drawnAt).toLocaleString('vi-VN')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Race Sessions History */}
            <h3 className="font-display font-bold text-lg text-white pt-2">
              Lịch sử Các chặng Đua đã hoàn thành ({data.gameSessions.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.gameSessions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl bg-[#0e1942] border border-sky-400/25 p-4 space-y-2 text-xs"
                >
                  <div className="flex justify-between text-sky-300 font-semibold">
                    <span>{new Date(s.startedAt).toLocaleString('vi-VN')}</span>
                    <span>{s.laps} vòng · {s.racerCount} tay đua</span>
                  </div>
                  <div className="space-y-1">
                    {s.podium.map((p) => (
                      <div key={p.racerId} className="flex justify-between text-slate-200">
                        <span>
                          #{p.rank} · <strong>{p.racerId}</strong> ({p.displayName}) — {p.participantName}
                        </span>
                        <span className="font-mono-num text-amber-300">{formatClock(p.finishTimeMs)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 10. AUDIT LOGS & ROLE CREDENTIALS */}
        {activeTab === 'AUDIT' && (
          <div className="space-y-5">
            <h2 className="font-display font-bold text-xl text-white">Nhật ký Hệ thống & Phân quyền</h2>

            {isAdmin && (
              <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 p-4 flex flex-wrap items-end gap-3 text-xs">
                <div className="flex-1 min-w-[220px]">
                  <label className="block font-semibold text-slate-300 mb-1">
                    Thiết lập / Đổi mật khẩu cho Điều hành viên (OPERATOR)
                  </label>
                  <input
                    type="password"
                    value={opPasscode}
                    onChange={(e) => setOpPasscode(e.target.value)}
                    placeholder="Nhập mật khẩu Operator mới (tối thiểu 4 ký tự)..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || opPasscode.trim().length < 4}
                  onClick={() =>
                    runAction(async () => {
                      await apiClient.updateOperatorPasscode(opPasscode);
                      setOpPasscode('');
                    }, 'Đã cập nhật mật khẩu quyền OPERATOR.')
                  }
                  className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-45 text-white font-bold cursor-pointer"
                >
                  Lưu mật khẩu Operator
                </button>
              </div>
            )}

            <div className="rounded-2xl bg-[#0e1942] border border-sky-400/25 overflow-hidden">
              <div className="max-h-[460px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#091234] text-sky-300 sticky top-0">
                    <tr>
                      <th className="p-3">Thời gian</th>
                      <th className="p-3">Vai trò</th>
                      <th className="p-3">Hành động</th>
                      <th className="p-3">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/15">
                    {data.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-900/40">
                        <td className="p-3 text-slate-400 whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString('vi-VN')}
                        </td>
                        <td className="p-3 font-bold text-amber-300 whitespace-nowrap">
                          {log.actorRole} · {log.actorLabel}
                        </td>
                        <td className="p-3 font-mono-num text-sky-300 whitespace-nowrap">{log.action}</td>
                        <td className="p-3 text-slate-200">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
