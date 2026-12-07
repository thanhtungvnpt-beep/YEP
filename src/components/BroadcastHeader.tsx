import React from 'react';
import {
  Clock,
  Flag,
  Gift,
  Maximize2,
  Minimize2,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  Users,
} from 'lucide-react';
import type { AuthState, RacePhase } from '../types';

export type AppScreen = 'LIVE_RACE' | 'LOTTERY' | 'ADMIN';

interface BroadcastHeaderProps {
  eventName: string;
  racerCount: number;
  currentLap: number;
  totalLaps: number;
  elapsedRaceMs: number;
  phase: RacePhase;
  activeScreen: AppScreen;
  onChangeScreen: (screen: AppScreen) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  auth: AuthState;
  onOpenAuth: () => void;
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BroadcastHeader: React.FC<BroadcastHeaderProps> = ({
  eventName,
  racerCount,
  currentLap,
  totalLaps,
  elapsedRaceMs,
  phase,
  activeScreen,
  onChangeScreen,
  isFullscreen,
  onToggleFullscreen,
  auth,
  onOpenAuth,
}) => {
  return (
    <header className="h-16 shrink-0 bg-gradient-to-r from-[#070d25] via-[#101c4b] to-[#070d25] border-b border-sky-400/35 px-3 sm:px-4 flex items-center justify-between gap-3 select-none">
      {/* Zone 1: CRAZY RACE PRO Brand Emblem */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-red-600 border-2 border-yellow-200 shadow-md">
          <Flag className="w-5 h-5 text-slate-950" strokeWidth={2.6} />
        </div>
        <div className="leading-none">
          <div className="font-display font-bold italic text-lg sm:text-xl tracking-wider bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow">
            CRAZY RACE PRO
          </div>
          <div className="text-[10px] font-semibold tracking-widest text-sky-300/90 uppercase whitespace-nowrap">
            The Ultimate Lucky Championship
          </div>
        </div>
      </div>

      {/* Zone 2: Event Title + Live Race Telemetry */}
      <div className="hidden xl:flex items-center gap-3 bg-[#081030]/90 border border-sky-400/30 rounded-xl px-3.5 py-1.5 min-w-0">
        <span className="font-semibold text-sm text-white truncate max-w-[240px]">
          {eventName}
        </span>
        <span className="text-sky-400/40" aria-hidden="true">|</span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-100 whitespace-nowrap tabular-nums">
          <Users className="w-3.5 h-3.5 text-sky-400" />
          {racerCount} Tay đua
        </span>
        <span className="text-sky-400/40" aria-hidden="true">|</span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap tabular-nums">
          <Flag className="w-3.5 h-3.5 text-amber-400" />
          Vòng {currentLap} / {totalLaps}
        </span>
        <span className="text-sky-400/40" aria-hidden="true">|</span>
        <span className="inline-flex items-center gap-1.5 text-xs font-mono-num font-bold text-white whitespace-nowrap tabular-nums">
          <Clock className="w-3.5 h-3.5 text-emerald-400" />
          {formatClock(elapsedRaceMs)}
        </span>
      </div>

      {/* Zone 3: Navigation Tabs + LIVE Indicator + Show Mode + Role */}
      <div className="flex items-center gap-2 shrink-0">
        <nav className="flex items-center bg-[#060c22] border border-sky-400/25 rounded-lg p-1 gap-1">
          <button
            type="button"
            onClick={() => onChangeScreen('LIVE_RACE')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'LIVE_RACE'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Cuộc đua</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeScreen('LOTTERY')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'LOTTERY'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Bốc thăm</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeScreen('ADMIN')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'ADMIN'
                ? 'bg-indigo-500 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Quản trị</span>
          </button>
        </nav>

        <button
          type="button"
          onClick={onOpenAuth}
          title="Chuyển quyền truy cập (Admin / Operator / Display)"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-sky-400/30 hover:border-sky-300 text-xs font-semibold text-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
          <span>{auth.role}</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Thoát chế độ trình chiếu TV' : 'Mở toàn màn hình Show Mode'}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-slate-900/90 border border-sky-400/30 hover:border-sky-300 text-slate-200 transition-colors shrink-0 cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        {/* Red LIVE broadcast badge */}
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-display font-bold text-xs tracking-wider whitespace-nowrap shrink-0 ${
            phase === 'FINISH'
              ? 'bg-emerald-600 text-white'
              : 'bg-red-600 text-white border border-red-400/60'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-white" aria-hidden="true" />
          <span>{phase === 'FINISH' ? 'FINISH' : 'LIVE'}</span>
        </div>
      </div>
    </header>
  );
};
