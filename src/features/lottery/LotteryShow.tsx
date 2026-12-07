import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Gift,
  Lock,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  AuthState,
  LotteryDraw,
  LotteryResult,
  Participant,
  Prize,
} from '../../types';
import { apiClient } from '../../services/apiClient';
import { AudioManager } from '../../game/AudioManager';

type StageState = 'LOTTERY_READY' | 'DRAWING' | 'WINNER_REVEAL' | 'DRAW_COMPLETED';

interface LotteryShowProps {
  prizes: Prize[];
  participants: Participant[];
  lotteryDraws: LotteryDraw[];
  lotteryResults: LotteryResult[];
  auth: AuthState;
  soundEnabled: boolean;
  onDataRefresh: () => Promise<void>;
  onRequestAuth: () => void;
}

export const LotteryShow: React.FC<LotteryShowProps> = ({
  prizes,
  participants,
  lotteryDraws,
  lotteryResults,
  auth,
  soundEnabled,
  onDataRefresh,
  onRequestAuth,
}) => {
  const sortedPrizes = useMemo(
    () => [...prizes].sort((a, b) => a.drawOrder - b.drawOrder),
    [prizes]
  );

  const [selectedPrizeId, setSelectedPrizeId] = useState<string>(
    sortedPrizes.find((p) => p.winnersCount < p.quantity)?.id ?? sortedPrizes[0]?.id ?? ''
  );
  const [drawCount, setDrawCount] = useState<number>(1);
  const [stageState, setStageState] = useState<StageState>('LOTTERY_READY');
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [lockedDraw, setLockedDraw] = useState<LotteryDraw | null>(null);
  const [reelLabel, setReelLabel] = useState<string>('SẴN SÀNG QUAY THƯỞNG');
  const [reelSubLabel, setReelSubLabel] = useState<string>('Chọn giải thưởng và khóa danh sách hợp lệ');
  const [revealedWinners, setRevealedWinners] = useState<LotteryResult[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fireworksCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<AudioManager | null>(null);

  useEffect(() => {
    const audio = new AudioManager();
    audio.setEnabled(soundEnabled);
    audioRef.current = audio;
    return () => {
      audio.dispose();
    };
  }, [soundEnabled]);

  const selectedPrize = useMemo(
    () => sortedPrizes.find((p) => p.id === selectedPrizeId) ?? sortedPrizes[0],
    [sortedPrizes, selectedPrizeId]
  );

  const canOfficialDraw = auth.role === 'ADMIN' || auth.role === 'OPERATOR';

  // Sync existing locked draw for selected prize
  useEffect(() => {
    if (!selectedPrize) return;
    const existing = lotteryDraws.find(
      (d) => d.prizeId === selectedPrize.id && d.status === 'LOCKED'
    );
    setLockedDraw(existing ?? null);
    const remaining = Math.max(1, selectedPrize.quantity - selectedPrize.winnersCount);
    setDrawCount((prev) => Math.min(prev, remaining));
    if (selectedPrize.winnersCount >= selectedPrize.quantity) {
      setStageState('DRAW_COMPLETED');
    } else if (stageState === 'DRAW_COMPLETED') {
      setStageState('LOTTERY_READY');
    }
  }, [selectedPrize, lotteryDraws]);

  const officialWinnerParticipantIds = useMemo(
    () => new Set(lotteryResults.filter((r) => r.isOfficial).map((r) => r.participantId)),
    [lotteryResults]
  );

  const eligiblePool = useMemo(() => {
    if (!selectedPrize) return [];
    return participants.filter((p) => {
      if (!p.active || !p.eligibleForLottery) return false;
      if (selectedPrize.departmentFilter !== 'ALL' && p.department !== selectedPrize.departmentFilter) {
        return false;
      }
      if (!selectedPrize.allowMultipleWins && officialWinnerParticipantIds.has(p.id)) {
        return false;
      }
      return true;
    });
  }, [participants, selectedPrize, officialWinnerParticipantIds]);

  const launchFireworks = () => {
    const canvas = fireworksCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const particles: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      life: number;
    }[] = [];
    const colors = ['#facc15', '#f472b6', '#38bdf8', '#4ade80', '#fb923c'];

    for (let burst = 0; burst < 5; burst++) {
      const cx = canvas.width * (0.2 + burst * 0.15);
      const cy = canvas.height * (0.25 + (burst % 2) * 0.2);
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2;
        const spd = 2 + Math.random() * 5;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color: colors[(burst + i) % colors.length],
          life: 1,
        });
      }
    }

    let raf = 0;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.life -= 0.016;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (alive) {
        raf = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    raf = requestAnimationFrame(render);
    window.setTimeout(() => cancelAnimationFrame(raf), 2600);
  };

  const playSuspenseAnimation = (finalWinners: LotteryResult[], pool: Participant[]) => {
    setStageState('DRAWING');
    let step = 0;
    const totalSteps = 28;
    const interval = window.setInterval(() => {
      step++;
      const sample = pool[step % Math.max(1, pool.length)];
      if (sample) {
        setReelLabel(`${sample.employeeId} · ${sample.fullName}`);
        setReelSubLabel(sample.department);
      }
      audioRef.current?.playLotteryTick();

      if (step >= totalSteps) {
        window.clearInterval(interval);
        const lead = finalWinners[0];
        if (lead) {
          setReelLabel(`${lead.employeeId} · ${lead.fullName}`);
          setReelSubLabel(lead.department);
        }
        setRevealedWinners(finalWinners);
        setStageState('WINNER_REVEAL');
        audioRef.current?.playLotteryWin();
        launchFireworks();
      }
    }, 85);
  };

  const handleLockSnapshot = async () => {
    if (!selectedPrize || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const draw = await apiClient.prepareLotteryDraw(selectedPrize.id);
      setLockedDraw(draw);
      await onDataRefresh();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteOfficialDraw = async () => {
    if (!selectedPrize || !lockedDraw || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      // Backend CSPRNG selects & persists transactionally BEFORE reveal animation runs
      const outcome = await apiClient.executeLotteryDraw(lockedDraw.id, drawCount);
      await onDataRefresh();
      playSuspenseAnimation(outcome.results, eligiblePool);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRunDemoDraw = () => {
    if (!selectedPrize || busy || eligiblePool.length === 0) return;
    setErrorMsg(null);
    const poolCopy = [...eligiblePool];
    const count = Math.min(drawCount, poolCopy.length);
    const demoWinners: LotteryResult[] = [];
    const now = new Date().toISOString();
    for (let i = 0; i < count; i++) {
      // Client-side Web Crypto for Demo Preview only (never stored as official)
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      const idx = arr[0] % poolCopy.length;
      const picked = poolCopy.splice(idx, 1)[0];
      demoWinners.push({
        id: `demo-${Date.now()}-${i}`,
        drawId: 'demo-preview',
        prizeId: selectedPrize.id,
        prizeName: selectedPrize.name,
        participantId: picked.id,
        employeeId: picked.employeeId,
        fullName: picked.fullName,
        department: picked.department,
        racerId: picked.racerId,
        csprngSeedProof: 'DEMO-PREVIEW-NOT-OFFICIAL',
        drawnAt: now,
        isOfficial: false,
      });
    }
    playSuspenseAnimation(demoWinners, eligiblePool);
  };

  const remainingForSelected = selectedPrize
    ? Math.max(0, selectedPrize.quantity - selectedPrize.winnersCount)
    : 0;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#3b0764_0%,#170a36_45%,#07091b_100%)] p-3 sm:p-5">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5">
        {/* LEFT COLUMN: PRIZE LIST & ELIGIBILITY */}
        <aside className="rounded-2xl bg-[#160b35]/90 border border-amber-400/35 p-4 flex flex-col gap-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-amber-400/20 pb-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <h2 className="font-display font-bold text-base text-amber-300 tracking-wide">
                DANH MỤC GIẢI THƯỞNG
              </h2>
            </div>
            <span className="text-xs font-semibold text-purple-200 tabular-nums">
              {prizes.length} giải
            </span>
          </div>

          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {sortedPrizes.map((p) => {
              const isSelected = p.id === selectedPrize?.id;
              const isDone = p.winnersCount >= p.quantity;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPrizeId(p.id);
                    setRevealedWinners([]);
                    setErrorMsg(null);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-gradient-to-r from-amber-500/25 to-purple-600/30 border-amber-400'
                      : 'bg-purple-950/45 border-purple-500/25 hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                      {p.tier === 'SPECIAL'
                        ? 'Đặc Biệt'
                        : p.tier === 'FIRST'
                        ? 'Giải Nhất'
                        : p.tier === 'SECOND'
                        ? 'Giải Nhì'
                        : p.tier === 'THIRD'
                        ? 'Giải Ba'
                        : 'Khuyến Khích'}
                    </span>
                    <span
                      className={`text-[11px] font-mono-num font-bold px-2 py-0.5 rounded ${
                        isDone ? 'bg-emerald-500/20 text-emerald-300' : 'bg-purple-900 text-purple-100'
                      }`}
                    >
                      {p.winnersCount}/{p.quantity}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white mt-1 line-clamp-2">{p.name}</div>
                  <div className="text-[11px] text-purple-200/75 mt-1">{p.conditionText}</div>
                </button>
              );
            })}
          </div>

          {/* Official vs Demo Security Notice */}
          <div className="rounded-xl bg-purple-950/75 border border-purple-400/30 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-purple-100">Chế độ quay thưởng</span>
              {canOfficialDraw && !demoMode ? (
                <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" /> CSPRNG Chính thức
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" /> Demo Preview
                </span>
              )}
            </div>

            {canOfficialDraw ? (
              <label className="flex items-center gap-2 text-purple-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={demoMode}
                  onChange={(e) => setDemoMode(e.target.checked)}
                  className="rounded border-purple-400"
                />
                <span>Chạy thử Demo Mode (không lưu kết quả)</span>
              </label>
            ) : (
              <div className="space-y-2">
                <p className="text-purple-200/80 leading-relaxed">
                  Bạn đang ở chế độ <strong>DISPLAY</strong>. Đăng nhập ADMIN/OPERATOR để quay thưởng chính thức qua Backend CSPRNG.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onRequestAuth}
                    className="flex-1 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
                  >
                    Đăng nhập quay thật
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoMode((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg bg-purple-800 hover:bg-purple-700 text-white font-semibold cursor-pointer"
                  >
                    {demoMode ? 'Tắt Demo' : 'Thử Demo'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT STAGE: PURPLE & GOLD LOTTERY MACHINE */}
        <section className="relative rounded-2xl bg-gradient-to-b from-[#250b52] via-[#180938] to-[#0f0624] border-2 border-amber-400/60 p-5 sm:p-7 shadow-2xl overflow-hidden flex flex-col justify-between min-h-[540px]">
          <canvas
            ref={fireworksCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
          />

          {/* Stage Header */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/25 pb-4">
            <div>
              <div className="text-xs font-display font-bold tracking-widest text-amber-300 uppercase">
                Sân Khấu Bốc Thăm Độc Lập · {stageState.replace('_', ' ')}
              </div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-white mt-0.5">
                {selectedPrize ? selectedPrize.name : 'Chưa có giải thưởng'}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-purple-950/90 border border-amber-400/35 px-3.5 py-2 text-right">
                <div className="text-[11px] text-purple-200">Hợp lệ tham gia</div>
                <div className="font-mono-num font-bold text-lg text-amber-300 flex items-center justify-end gap-1.5 tabular-nums">
                  <Users className="w-4 h-4" />
                  {eligiblePool.length} người
                </div>
              </div>
            </div>
          </div>

          {/* Demo Warning Banner */}
          {(!canOfficialDraw || demoMode) && (
            <div className="relative z-10 mt-3 rounded-xl bg-amber-500/15 border border-amber-400/60 px-4 py-2 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>DEMO MODE:</strong> Kết quả quay thử chỉ phục vụ trình diễn giao diện và <strong>không phải kết quả bốc thăm chính thức</strong>.
              </span>
            </div>
          )}

          {/* Central Spinning Slot / Winner Reveal Stage */}
          <div className="relative z-10 my-6 flex-1 flex flex-col items-center justify-center">
            <div
              className={`w-full max-w-2xl rounded-2xl border-4 p-6 sm:p-8 text-center shadow-2xl transition-all ${
                stageState === 'WINNER_REVEAL'
                  ? 'border-amber-300 bg-gradient-to-b from-amber-500/25 via-purple-900/90 to-indigo-950'
                  : 'border-amber-400/65 bg-[#0c0521]/90'
              }`}
            >
              <div className="text-xs font-display font-bold tracking-widest text-purple-300 uppercase mb-2">
                {stageState === 'DRAWING'
                  ? 'ĐANG QUAY SỐ NGẪU NHIÊN...'
                  : stageState === 'WINNER_REVEAL'
                  ? 'CHÚC MỪNG CHỦ NHÂN MAY MẮN!'
                  : 'MÁY QUAY SỐ MAY MẮN'}
              </div>

              <div className="font-display font-bold text-2xl sm:text-4xl text-amber-300 min-h-[48px] flex items-center justify-center">
                {reelLabel}
              </div>
              <div className="text-sm text-sky-200 mt-1">{reelSubLabel}</div>

              {/* Multi-winner reveal cards */}
              {revealedWinners.length > 0 && stageState === 'WINNER_REVEAL' && (
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left max-h-48 overflow-y-auto">
                  {revealedWinners.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-xl bg-purple-950/90 border border-amber-400/60 px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-white truncate">
                          {w.employeeId} · {w.fullName}
                        </div>
                        <div className="text-[11px] text-amber-200/80 truncate">{w.department}</div>
                      </div>
                      <Award className="w-5 h-5 text-amber-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Locked Snapshot Hash Proof */}
            {lockedDraw && !demoMode && (
              <div className="mt-3 rounded-xl bg-emerald-950/55 border border-emerald-400/40 px-4 py-2 text-xs text-emerald-200 flex flex-wrap items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Đã khóa snapshot ({lockedDraw.eligibleCount} người) · SHA-256:</span>
                <code className="font-mono-num text-[11px] text-emerald-300">
                  {lockedDraw.snapshotHash.slice(0, 24)}...
                </code>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="relative z-10 mb-3 rounded-xl bg-rose-950/80 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Action Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-amber-400/25 pt-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-purple-200">Số người quay lượt này:</label>
              <select
                value={drawCount}
                onChange={(e) => setDrawCount(Number(e.target.value))}
                disabled={busy || remainingForSelected <= 0}
                className="px-3 py-1.5 rounded-lg bg-purple-950 border border-amber-400/40 text-sm font-bold text-amber-300 focus:outline-none"
              >
                {Array.from({ length: Math.max(1, Math.min(10, remainingForSelected || 1)) }, (_, i) => i + 1).map(
                  (n) => (
                    <option key={n} value={n}>
                      {n} người
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {canOfficialDraw && !demoMode ? (
                <>
                  <button
                    type="button"
                    disabled={busy || remainingForSelected <= 0 || Boolean(lockedDraw)}
                    onClick={handleLockSnapshot}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white font-bold text-sm cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{lockedDraw ? 'Đã khóa danh sách' : '1. Khóa Snapshot'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || !lockedDraw || remainingForSelected <= 0}
                    onClick={handleExecuteOfficialDraw}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-45 text-slate-950 font-display font-bold text-sm shadow-lg cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{busy ? 'Đang xử lý CSPRNG...' : '2. Quay số Chính thức'}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy || eligiblePool.length === 0 || (!demoMode && !canOfficialDraw)}
                  onClick={demoMode ? handleRunDemoDraw : () => setDemoMode(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-45 text-slate-950 font-display font-bold text-sm cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>{demoMode ? 'Quay thử Demo Mode' : 'Bật Demo Mode để quay thử'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Official Winners History Strip */}
          {lotteryResults.length > 0 && (
            <div className="relative z-10 mt-4 pt-3 border-t border-purple-500/30">
              <div className="text-xs font-bold text-purple-200 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Danh sách đã trúng thưởng chính thức ({lotteryResults.length})</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {lotteryResults.slice(0, 12).map((res) => (
                  <div
                    key={res.id}
                    className="shrink-0 rounded-lg bg-purple-950/90 border border-amber-400/30 px-3 py-1.5 text-xs"
                  >
                    <div className="font-bold text-amber-300">{res.employeeId} · {res.fullName}</div>
                    <div className="text-[10px] text-purple-200/80 truncate max-w-[180px]">{res.prizeName}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
