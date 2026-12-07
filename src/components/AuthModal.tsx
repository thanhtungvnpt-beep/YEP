import React, { useState } from 'react';
import { Lock, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { AuthState, UserRole } from '../types';
import { apiClient, setAuthToken } from '../services/apiClient';

interface AuthModalProps {
  open: boolean;
  auth: AuthState;
  onClose: () => void;
  onAuthenticated: (nextAuth: AuthState) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  auth,
  onClose,
  onAuthenticated,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    auth.role === 'DISPLAY' ? 'ADMIN' : auth.role
  );
  const [passcode, setPasscode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const needsFirstRunClaim = !auth.adminClaimed && !auth.envPasscodeConfigured;

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.claimAdmin(passcode, displayName || 'Quản trị viên Chính');
      setAuthToken(res.token);
      onAuthenticated({
        authenticated: true,
        role: res.role,
        displayName: res.displayName,
        adminClaimed: true,
        envPasscodeConfigured: false,
      });
      setPasscode('');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.login(selectedRole, passcode, displayName);
      setAuthToken(res.token);
      onAuthenticated({
        authenticated: selectedRole !== 'DISPLAY',
        role: res.role,
        displayName: res.displayName,
        adminClaimed: auth.adminClaimed,
        envPasscodeConfigured: auth.envPasscodeConfigured,
      });
      setPasscode('');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchDisplay = () => {
    setAuthToken(null);
    onAuthenticated({
      ...auth,
      authenticated: false,
      role: 'DISPLAY',
      displayName: 'Màn hình Trình chiếu (DISPLAY)',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#0c1538] border border-sky-400/40 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-sky-400/25 flex items-center justify-between bg-[#101c4b]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <h3 className="font-display font-bold text-base text-white">
              {needsFirstRunClaim
                ? 'Thiết lập Mật khẩu Quản trị lần đầu'
                : 'Phân quyền Điều hành & Quản trị'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-900/80 border border-sky-400/20 px-3.5 py-2.5 text-xs text-slate-300 flex items-center justify-between">
            <span>Quyền hiện tại:</span>
            <span className="font-bold text-amber-300">
              {auth.role} · {auth.displayName}
            </span>
          </div>

          {needsFirstRunClaim ? (
            <form onSubmit={handleClaimAdmin} className="space-y-3.5">
              <p className="text-xs text-sky-200/90 leading-relaxed">
                Hệ thống chưa thiết lập mật khẩu Quản trị. Hãy tạo mật khẩu ADMIN đầu tiên để mở khóa toàn bộ tính năng Quản trị nhân sự, Giải thưởng và Bốc thăm chính thức CSPRNG.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Tên hiển thị Quản trị viên
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="VD: Ban Tổ Chức Sự Kiện"
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Mật khẩu Quản trị (tối thiểu 4 ký tự)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Nhập mật khẩu bảo mật..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
              {error && (
                <div className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Đang khởi tạo...' : 'Xác nhận & Kích hoạt quyền ADMIN'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2">
                {(['ADMIN', 'OPERATOR', 'DISPLAY'] as UserRole[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRole(role)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      selectedRole === role
                        ? 'bg-sky-500 text-slate-950 border-sky-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-sky-400/50'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>

              <div className="text-xs text-slate-300 bg-slate-900/60 rounded-lg p-2.5 border border-slate-800">
                {selectedRole === 'ADMIN' && 'ADMIN: Toàn quyền sự kiện, người tham gia, giải thưởng, cấu hình game & bốc thăm.'}
                {selectedRole === 'OPERATOR' && 'OPERATOR: Điều khiển cuộc đua, màn hình trình chiếu và quay số bốc thăm.'}
                {selectedRole === 'DISPLAY' && 'DISPLAY: Chế độ trình chiếu TV chỉ xem, không chỉnh sửa dữ liệu.'}
              </div>

              {selectedRole !== 'DISPLAY' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Tên người trực (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={selectedRole === 'ADMIN' ? 'Ban Tổ Chức' : 'MC / Điều phối viên'}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Mật khẩu {selectedRole}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Nhập mật khẩu..."
                        className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-sky-400/30 text-sm text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>
                  {error && (
                    <div className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2">
                      {error}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loading ? 'Đang xác thực...' : `Đăng nhập quyền ${selectedRole}`}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSwitchDisplay}
                  className="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  Chuyển về chế độ trình chiếu (DISPLAY)
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
