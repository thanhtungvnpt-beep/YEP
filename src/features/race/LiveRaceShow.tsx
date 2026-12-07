import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Flag,
  Gift,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  CameraMode,
  GameConfig,
  RacerConfig,
  RacerLiveState,
  RaceTickerEvent,
  TrackZoneId,
} from '../../types';
import { RaceEngine, RaceSnapshot } from '../../game/RaceEngine';
import { TrackMinimap } from '../../components/TrackMinimap';
import { LeaderboardPanel } from '../../components/LeaderboardPanel';
import { AnimalAvatar } from '../../components/AnimalAvatar';
import { formatClock } from '../../components/BroadcastHeader';

interface LiveRaceShowProps {
  racers: RacerConfig[];
  gameConfig: GameConfig;
  canControlRace: boolean;
  onSnapshotUpdate: (snapshot: RaceSnapshot) => void;
  onTickerEvent: (ev: RaceTickerEvent) => void;
  onRaceFinished: (standings: RacerLiveState[], elapsedMs: number) => void;
  onGoToLottery: () => void;
  onRequestAuth: () => void;
}

const ZONE_LABELS: Record<TrackZoneId, string> = {
  JUNGLE_ZONE: '1. JUNGLE ZONE',
  CRAZY_BRIDGE: '2. CRAZY BRIDGE',
  TURBO_ZONE: '3. TURBO ZONE',
  FINAL_CHAOS_ZONE: '4. FINAL CHAOS ZONE',
};

export const LiveRaceShow: React.FC<LiveRaceShowProps> = ({
  racers,
  gameConfig,
  canControlRace,
  onSnapshotUpdate,
  onTickerEvent,
  onRaceFinished,
  onGoToLottery,
  onRequestAuth,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);

  const callbacksRef = useRef({ onSnapshotUpdate, onTickerEvent, onRaceFinished });
  callbacksRef.current = { onSnapshotUpdate, onTickerEvent, onRaceFinished };

  const [snapshot, setSnapshot] = useState<RaceSnapshot>({
    phase: 'INTRO',
    countdownValue: 3,
    elapsedRaceMs: 0,
    currentLap: 1,
    totalLaps: gameConfig.laps,
    activeZone: 'JUNGLE_ZONE',
    standings: [],
    isPaused: false,
  });
  const [minimapPts, setMinimapPts] = useState<{ x: number; z: number }[]>([]);
  const [cameraMode, setCameraMode] = useState<CameraMode>('BROADCAST');
  const [followRacerId, setFollowRacerId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(gameConfig.soundEnabled);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Initialize Three.js RaceEngine once inside dedicated canvas mount ref
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new RaceEngine(container, racers, gameConfig, {
      onSnapshot: (snap) => {
        setSnapshot(snap);
        callbacksRef.current.onSnapshotUpdate(snap);
      },
      onTickerEvent: (ev) => callbacksRef.current.onTickerEvent(ev),
      onRaceFinished: (st, ms) => callbacksRef.current.onRaceFinished(st, ms),
    });

    engineRef.current = engine;
    setMinimapPts(engine.getMinimapPoints());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount once for stable WebGL lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push config/racer updates to running engine without tearing down WebGL
  useEffect(() => {
    engineRef.current?.updateConfig(racers, { ...gameConfig, soundEnabled: soundOn });
  }, [racers, gameConfig, soundOn]);

  const handleCameraChange = (mode: CameraMode, racerId?: string | null) => {
    setCameraMode(mode);
    setFollowRacerId(racerId ?? null);
    engineRef.current?.setCameraMode(mode, racerId);
  };

  const handleSelectRacer = (racerId: string | null) => {
    if (racerId) {
      handleCameraChange('FOLLOW_RACER', racerId);
    } else {
      handleCameraChange('BROADCAST', null);
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    engineRef.current?.audio.setEnabled(next);
  };

  const podiumTop3 = snapshot.standings.slice(0, 3);

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[70%_30%] gap-3 p-2.5 sm:p-3 overflow-hidden">
      {/* LEFT 70% — 3D RACE ARENA */}
      <section className="relative flex-1 min-h-[340px] lg:min-h-0 rounded-2xl border-2 border-sky-400/50 bg-[#07102c] shadow-2xl overflow-hidden">
        {/* Isolated empty WebGL canvas mount */}
        <div ref={canvasMountRef} className="w-full h-full" />

        {/* Top-Left Minimap + Active Zone indicator */}
        <div className="absolute top-3 left-3 z-10 flex flex-col gap-2 pointer-events-none">
          <TrackMinimap points={minimapPts} standings={snapshot.standings} />
          <div className="rounded-lg bg-[#070d24]/90 border border-sky-400/35 px-2.5 py-1 text-[11px] font-display font-bold text-sky-200 tracking-wide">
            KHU VỰC: <span className="text-amber-300">{ZONE_LABELS[snapshot.activeZone]}</span>
          </div>
        </div>

        {/* Top-Right Compact Telemetry on smaller viewports */}
        <div className="xl:hidden absolute top-3 right-3 z-10 rounded-xl bg-[#070d24]/90 border border-sky-400/35 px-3 py-1.5 text-xs font-bold text-white flex items-center gap-2.5 pointer-events-none">
          <span className="text-amber-300 tabular-nums">
            Vòng {snapshot.currentLap}/{snapshot.totalLaps}
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-mono-num tabular-nums">{formatClock(snapshot.elapsedRaceMs)}</span>
        </div>

        {/* Followed Racer HUD Tag */}
        {followRacerId && snapshot.phase !== 'FINISH' && (
          <div className="absolute top-3 right-3 hidden xl:flex z-10 items-center gap-2 rounded-xl bg-[#070d24]/90 border border-cyan-400/60 px-3 py-1.5 text-xs text-cyan-200">
            <Camera className="w-3.5 h-3.5 text-cyan-400" />
            <span>Đang theo dõi: <strong>{followRacerId}</strong></span>
            <button
              type="button"
              onClick={() => handleSelectRacer(null)}
              className="ml-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-white cursor-pointer"
            >
              Auto
            </button>
          </div>
        )}

        {/* PHASE 1: INTRO STAGE OVERLAY */}
        {snapshot.phase === 'INTRO' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#060b1d]/45 p-6 text-center pointer-events-none">
            <div className="max-w-xl rounded-2xl bg-[#070e28]/92 border-2 border-amber-400/70 px-6 py-5 shadow-2xl pointer-events-auto">
              <div className="text-xs font-display font-bold tracking-widest text-sky-300 uppercase mb-1">
                Sân Khấu Khai Mạc · {racers.length} Tay Đua Sẵn Sàng
              </div>
              <h1 className="font-display font-bold italic text-3xl sm:text-4xl bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">
                CRAZY RACE PRO
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1.5 mb-4">
                Vượt 4 khu vực Jungle Zone, Crazy Bridge, Turbo Zone và Final Chaos Zone trong {gameConfig.laps} vòng đua nghẹt thở!
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.startCountdownAndRace()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-display font-bold text-sm sm:text-base shadow-lg cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>START — ĐẾM NGƯỢC 3·2·1</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.startLiveImmediately()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-100 font-semibold text-sm cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-sky-300" />
                  <span>Đua ngay</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 2: COUNTDOWN OVERLAY */}
        {snapshot.phase === 'COUNTDOWN' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
            <div className="px-10 py-6 rounded-3xl bg-[#070e28]/90 border-4 border-amber-400 shadow-2xl text-center">
              <div className="text-xs font-display font-bold tracking-widest text-sky-300 uppercase mb-1">
                CHUẨN BỊ XUẤT PHÁT
              </div>
              <div className="font-display font-bold text-7xl sm:text-8xl text-amber-300 tabular-nums">
                {snapshot.countdownValue > 0 ? snapshot.countdownValue : 'GO!'}
              </div>
            </div>
          </div>
        )}

        {/* PHASE 4: FINAL LAP BANNER */}
        {snapshot.phase === 'FINAL_LAP' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-red-600/95 border border-amber-300 text-white font-display font-bold text-sm tracking-widest shadow-lg">
              <Flag className="w-4 h-4 text-amber-300" />
              <span>FINAL LAP — VÒNG CUỐI!</span>
            </div>
          </div>
        )}

        {/* PHASE 5: FINISH & TOP 3 PODIUM OVERLAY */}
        {snapshot.phase === 'FINISH' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#060b1d]/80 p-4 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-2xl bg-[#0b1538] border-2 border-amber-400/75 p-5 sm:p-6 shadow-2xl text-center">
              <div className="inline-flex items-center gap-2 text-xs font-display font-bold tracking-widest text-amber-300 uppercase mb-1">
                <Trophy className="w-4 h-4" />
                <span>RACE COMPLETED · BẢNG VÀNG CHUNG CUỘC</span>
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mb-5">
                VINH DANH TOP 3 CHAMPION
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                {podiumTop3.map((winner, idx) => {
                  const medals = ['🥇 CHAMPION', '🥈 Á QUÂN', '🥉 HẠNG BA'];
                  const styles = [
                    'border-amber-400 bg-amber-500/15',
                    'border-slate-300 bg-slate-400/10',
                    'border-orange-400 bg-orange-500/10',
                  ];
                  return (
                    <div
                      key={winner.racerId}
                      className={`rounded-xl border-2 p-3.5 flex flex-col items-center ${styles[idx]}`}
                    >
                      <span className="font-display font-bold text-xs tracking-wider text-amber-300 mb-2">
                        {medals[idx]}
                      </span>
                      <AnimalAvatar animal={winner.animal} primaryColor={winner.primaryColor} size={52} />
                      <div className="font-display font-bold text-sm text-white mt-2">
                        {winner.racerId} · {winner.displayName}
                      </div>
                      <div className="text-xs text-sky-200 mt-0.5 truncate max-w-full">
                        {winner.participantName}
                      </div>
                      <div className="font-mono-num text-[11px] text-amber-200/90 mt-1 tabular-nums">
                        {formatClock(winner.finishTimeMs ?? snapshot.elapsedRaceMs)}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onGoToLottery}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>Chuyển sang Sân Khấu Bốc Thăm</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.resetToGrid()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/30 text-white font-semibold text-sm cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Đua lại</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* COLLAPSIBLE BOTTOM CONTROL DOCK (No backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[96%]">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-t-lg bg-[#08102c]/95 border border-b-0 border-sky-400/40 text-[11px] font-semibold text-sky-200 hover:text-white cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Hiện bảng điều khiển' : 'Thu gọn'}</span>
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 rounded-xl bg-[#08102c]/95 border border-sky-400/40 shadow-2xl">
              {snapshot.phase === 'INTRO' ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.startCountdownAndRace()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Bắt đầu đua</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.setPaused(!snapshot.isPaused)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  {snapshot.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{snapshot.isPaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => engineRef.current?.resetToGrid()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại</span>
              </button>

              <span className="h-5 w-px bg-sky-400/25 hidden sm:inline-block" />

              {/* Camera Mode Selector */}
              <div className="flex items-center gap-1">
                {(
                  [
                    ['BROADCAST', 'TV Auto'],
                    ['LEADER', 'Top 1'],
                    ['PACK_AERIAL', 'Toàn cảnh'],
                  ] as [CameraMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleCameraChange(mode, null)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      cameraMode === mode
                        ? 'bg-indigo-500 text-white'
                        : 'bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Operator live skill triggers */}
              {(snapshot.phase === 'LIVE_RACE' || snapshot.phase === 'FINAL_LAP') && (
                <>
                  <span className="h-5 w-px bg-sky-400/25 hidden sm:inline-block" />
                  <button
                    type="button"
                    onClick={() =>
                      canControlRace
                        ? engineRef.current?.triggerManualSkill('NITRO')
                        : onRequestAuth()
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    ⚡ Nitro
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      canControlRace
                        ? engineRef.current?.triggerManualSkill('BANANA')
                        : onRequestAuth()
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    🍌 Chuối
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      canControlRace
                        ? engineRef.current?.triggerManualSkill('LIGHTNING')
                        : onRequestAuth()
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-purple-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    🌩️ Sét
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      canControlRace
                        ? engineRef.current?.triggerManualSkill('ROCKET')
                        : onRequestAuth()
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    🚀 Tên lửa
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={toggleSound}
                title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
              >
                {soundOn ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT 30% — LIVE LEADERBOARD */}
      <div className="h-[340px] lg:h-full min-h-0">
        <LeaderboardPanel
          standings={snapshot.standings}
          totalRacers={racers.length}
          selectedFollowId={followRacerId}
          onSelectRacerToFollow={handleSelectRacer}
        />
      </div>
    </div>
  );
};
