import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppBootstrapData,
  AuthState,
  RacePhase,
  RacePrizeWinner,
  RaceTickerEvent,
  RacerLiveState,
} from './types';
import { apiClient } from './services/apiClient';
import { AppScreen, BroadcastHeader } from './components/BroadcastHeader';
import { EventTicker } from './components/EventTicker';
import { AuthModal } from './components/AuthModal';
import { CompletedRoundSummary, LiveRaceShow } from './features/race/LiveRaceShow';
import { LotteryShow } from './features/lottery/LotteryShow';
import { AdminControlCenter } from './features/admin/AdminControlCenter';
import type { RaceSnapshot } from './game/RaceEngine';

export default function App() {
  const [data, setData] = useState<AppBootstrapData | null>(null);
  const [auth, setAuth] = useState<AuthState>({
    authenticated: false,
    role: 'DISPLAY',
    displayName: 'Màn hình Trình chiếu (DISPLAY)',
    adminClaimed: false,
    envPasscodeConfigured: false,
  });
  const [activeScreen, setActiveScreen] = useState<AppScreen>('LIVE_RACE');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tournamentMode, setTournamentMode] = useState(true);
  const [localPreviewWinners, setLocalPreviewWinners] = useState<RacePrizeWinner[]>([]);
  const [completedRoundOverlay, setCompletedRoundOverlay] = useState<CompletedRoundSummary | null>(null);

  const [headerRaceState, setHeaderRaceState] = useState<{
    currentLap: number;
    totalLaps: number;
    elapsedRaceMs: number;
    phase: RacePhase;
  }>({
    currentLap: 1,
    totalLaps: 1,
    elapsedRaceMs: 0,
    phase: 'INTRO',
  });

  const [tickerEvents, setTickerEvents] = useState<RaceTickerEvent[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const loadAllData = useCallback(async () => {
    try {
      const [bootstrap, authStatus] = await Promise.all([
        apiClient.getBootstrap(),
        apiClient.getAuthStatus(),
      ]);
      setData(bootstrap);
      setAuth(authStatus);
      setHeaderRaceState((prev) => ({
        ...prev,
        totalLaps: bootstrap.gameConfig.laps,
      }));
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await rootRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Fallback toggle if iframe blocks Fullscreen API
      setIsFullscreen((v) => v);
    }
  };

  // Ordered prize rounds (1 -> 2 -> 3 -> ...)
  const sortedPrizes = useMemo(() => {
    if (!data) return [];
    return [...data.prizes].sort((a, b) => a.drawOrder - b.drawOrder);
  }, [data]);

  // Combined persisted server winners + local DISPLAY preview winners
  const effectiveRaceWinners = useMemo(() => {
    const serverWinners = data?.raceAwardedWinners ?? [];
    if (localPreviewWinners.length === 0) return serverWinners;
    const seen = new Set(serverWinners.map((w) => `${w.prizeId}:${w.racerId}`));
    return [
      ...serverWinners,
      ...localPreviewWinners.filter((w) => !seen.has(`${w.prizeId}:${w.racerId}`)),
    ];
  }, [data?.raceAwardedWinners, localPreviewWinners]);

  const activePrizeIndex = useMemo(() => {
    return sortedPrizes.findIndex((p) => {
      const wonCount = effectiveRaceWinners.filter((w) => w.prizeId === p.id).length;
      return wonCount < p.quantity;
    });
  }, [sortedPrizes, effectiveRaceWinners]);

  const activePrize = activePrizeIndex >= 0 ? sortedPrizes[activePrizeIndex] : null;
  const activeRoundNumber = activePrizeIndex >= 0 ? activePrizeIndex + 1 : sortedPrizes.length;
  const remainingSlotsForActivePrize = useMemo(() => {
    if (!activePrize) return 0;
    const wonCount = effectiveRaceWinners.filter((w) => w.prizeId === activePrize.id).length;
    return Math.max(0, activePrize.quantity - wonCount);
  }, [activePrize, effectiveRaceWinners]);

  // Base pool up to configured racerCount, minus racers who already won a prior prize round
  const basePoolRacers = useMemo(() => {
    if (!data) return [];
    return data.racers.slice(0, data.gameConfig.racerCount);
  }, [data]);

  const eligibleRacers = useMemo(() => {
    if (!tournamentMode || sortedPrizes.length === 0) return basePoolRacers;
    if (activePrize && activePrize.allowMultipleWins) return basePoolRacers;

    const excludedRacerIds = new Set(effectiveRaceWinners.map((w) => w.racerId));
    const excludedParticipantIds = new Set(
      effectiveRaceWinners.map((w) => w.participantId).filter((v): v is string => Boolean(v))
    );

    return basePoolRacers.filter((r) => {
      if (excludedRacerIds.has(r.racerId)) return false;
      if (r.participantId && excludedParticipantIds.has(r.participantId)) return false;
      return true;
    });
  }, [tournamentMode, sortedPrizes.length, activePrize, basePoolRacers, effectiveRaceWinners]);

  const effectiveGameConfig = useMemo(() => {
    if (!data) {
      return {
        racerCount: 50,
        laps: 1,
        targetDurationSec: 30,
        baseSpeed: 1,
        bananaFrequency: 65,
        nitroFrequency: 70,
        enableCollision: true,
        enablePowerUps: true,
        soundEnabled: true,
        graphicsQuality: 'BALANCED' as const,
      };
    }
    if (!tournamentMode || !activePrize) {
      return {
        ...data.gameConfig,
        racerCount: eligibleRacers.length,
      };
    }
    const roundLaps = Math.max(1, activePrize.raceLaps ?? 1);
    const scaledDuration = Math.max(
      24,
      Math.round(
        data.gameConfig.targetDurationSec * (roundLaps / Math.max(1, data.gameConfig.laps))
      )
    );
    return {
      ...data.gameConfig,
      racerCount: eligibleRacers.length,
      laps: roundLaps,
      targetDurationSec: scaledDuration,
    };
  }, [data, tournamentMode, activePrize, eligibleRacers.length]);

  const handleSnapshotUpdate = useCallback((snap: RaceSnapshot) => {
    setHeaderRaceState({
      currentLap: snap.currentLap,
      totalLaps: snap.totalLaps,
      elapsedRaceMs: snap.elapsedRaceMs,
      phase: snap.phase,
    });
  }, []);

  const handleTickerEvent = useCallback((ev: RaceTickerEvent) => {
    setTickerEvents((prev) => [ev, ...prev].slice(0, 20));
  }, []);

  const handleResetTournament = useCallback(async () => {
    setLocalPreviewWinners([]);
    setCompletedRoundOverlay(null);
    if (auth.role === 'ADMIN' || auth.role === 'OPERATOR') {
      try {
        await apiClient.resetRacePrizeWinners();
        await loadAllData();
      } catch {
        // Non-fatal
      }
    }
  }, [auth.role, loadAllData]);

  const handleRaceFinished = useCallback(
    async (standings: RacerLiveState[], elapsedMs: number) => {
      if (!data) return;

      // Record tournament round winners & exclude them from subsequent rounds
      if (tournamentMode && activePrize && remainingSlotsForActivePrize > 0) {
        const selected = standings.slice(0, remainingSlotsForActivePrize);
        const nextPrizeCandidate =
          sortedPrizes.find(
            (p, idx) => idx > activePrizeIndex && p.quantity > 0
          ) ?? null;

        if (auth.role === 'ADMIN' || auth.role === 'OPERATOR') {
          try {
            const payload = standings.map((s) => {
              const cfg = data.racers.find((r) => r.racerId === s.racerId);
              return {
                racerId: s.racerId,
                participantId: cfg?.participantId ?? null,
                participantName: s.participantName,
                department: cfg?.department ?? 'Chung',
                displayName: s.displayName,
                finishTimeMs: s.finishTimeMs ?? elapsedMs,
              };
            });
            const outcome = await apiClient.recordRacePrizeRound(
              activePrize.id,
              payload,
              elapsedMs
            );
            setCompletedRoundOverlay({
              prize: activePrize,
              roundOrder: activeRoundNumber,
              winners: outcome.recorded,
              nextPrize: nextPrizeCandidate,
            });
          } catch {
            // Fallback preview overlay if server call fails
          }
        } else {
          const alreadyWonCount = effectiveRaceWinners.filter(
            (w) => w.prizeId === activePrize.id
          ).length;
          const previewRecords: RacePrizeWinner[] = selected.map((s, idx) => {
            const cfg = data.racers.find((r) => r.racerId === s.racerId);
            return {
              id: `preview-${Date.now()}-${idx}`,
              prizeId: activePrize.id,
              prizeName: activePrize.name,
              prizeTier: activePrize.tier,
              roundOrder: activeRoundNumber,
              rankInRound: alreadyWonCount + idx + 1,
              racerId: s.racerId,
              participantId: cfg?.participantId ?? null,
              participantName: s.participantName,
              department: cfg?.department ?? 'Chung',
              displayName: s.displayName,
              finishTimeMs: s.finishTimeMs ?? elapsedMs,
              awardedAt: new Date().toISOString(),
            };
          });
          setLocalPreviewWinners((prev) => [...prev, ...previewRecords]);
          setCompletedRoundOverlay({
            prize: activePrize,
            roundOrder: activeRoundNumber,
            winners: previewRecords,
            nextPrize: nextPrizeCandidate,
          });
        }
      }

      if (auth.role === 'ADMIN' || auth.role === 'OPERATOR') {
        try {
          await apiClient.recordSession({
            id: `sess-${Date.now()}`,
            eventId: data.event.id,
            startedAt: new Date(Date.now() - elapsedMs).toISOString(),
            endedAt: new Date().toISOString(),
            laps: effectiveGameConfig.laps,
            racerCount: standings.length,
            status: 'COMPLETED',
            prizeId: tournamentMode && activePrize ? activePrize.id : undefined,
            prizeName: tournamentMode && activePrize ? activePrize.name : undefined,
            roundOrder: tournamentMode && activePrize ? activeRoundNumber : undefined,
            topWinnersCount:
              tournamentMode && activePrize ? remainingSlotsForActivePrize : undefined,
            podium: standings.slice(0, 3).map((s) => ({
              rank: s.rank,
              racerId: s.racerId,
              displayName: s.displayName,
              participantName: s.participantName,
              finishTimeMs: s.finishTimeMs ?? elapsedMs,
            })),
          });
          await loadAllData();
        } catch {
          // Non-fatal if session recording skipped
        }
      }
    },
    [
      data,
      auth.role,
      loadAllData,
      tournamentMode,
      activePrize,
      activePrizeIndex,
      activeRoundNumber,
      remainingSlotsForActivePrize,
      sortedPrizes,
      effectiveRaceWinners,
      effectiveGameConfig.laps,
    ]
  );

  if (loadError) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#060b1d] p-6">
        <div className="max-w-md rounded-2xl bg-[#0c1538] border border-rose-500/40 p-6 text-center space-y-3">
          <h1 className="font-display font-bold text-xl text-rose-300">
            Không thể kết nối máy chủ CRAZY RACE PRO
          </h1>
          <p className="text-xs text-slate-300">{loadError}</p>
          <button
            type="button"
            onClick={loadAllData}
            className="px-4 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#060b1d] gap-3">
        <div className="font-display font-bold italic text-3xl bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">
          CRAZY RACE PRO
        </div>
        <div className="text-xs text-sky-300">Đang nạp sân vận động 3D và 50 tay đua...</div>
      </div>
    );
  }

  const canControlRace = auth.role === 'ADMIN' || auth.role === 'OPERATOR';

  return (
    <div
      ref={rootRef}
      className="h-screen w-screen flex flex-col bg-[#060b1d] text-slate-50 overflow-hidden"
    >
      <BroadcastHeader
        eventName={data.event.name}
        racerCount={eligibleRacers.length}
        currentLap={headerRaceState.currentLap}
        totalLaps={headerRaceState.totalLaps}
        elapsedRaceMs={headerRaceState.elapsedRaceMs}
        phase={headerRaceState.phase}
        activeScreen={activeScreen}
        onChangeScreen={setActiveScreen}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        auth={auth}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {activeScreen === 'LIVE_RACE' && (
        <>
          <LiveRaceShow
            racers={eligibleRacers}
            totalPoolCount={basePoolRacers.length}
            gameConfig={effectiveGameConfig}
            canControlRace={canControlRace}
            tournamentMode={tournamentMode}
            onToggleTournamentMode={(enabled) => {
              setCompletedRoundOverlay(null);
              setTournamentMode(enabled);
            }}
            sortedPrizes={sortedPrizes}
            activePrize={activePrize}
            activeRoundNumber={activeRoundNumber}
            remainingSlotsForActivePrize={remainingSlotsForActivePrize}
            raceAwardedWinners={effectiveRaceWinners}
            completedRoundOverlay={completedRoundOverlay}
            onClearCompletedOverlay={() => setCompletedRoundOverlay(null)}
            onResetTournament={handleResetTournament}
            onSnapshotUpdate={handleSnapshotUpdate}
            onTickerEvent={handleTickerEvent}
            onRaceFinished={handleRaceFinished}
            onGoToLottery={() => setActiveScreen('LOTTERY')}
            onGoToAdminPrizes={() => setActiveScreen('ADMIN')}
            onRequestAuth={() => setAuthModalOpen(true)}
          />
          <EventTicker events={tickerEvents} />
        </>
      )}

      {activeScreen === 'LOTTERY' && (
        <LotteryShow
          prizes={data.prizes}
          participants={data.participants}
          lotteryDraws={data.lotteryDraws}
          lotteryResults={data.lotteryResults}
          auth={auth}
          soundEnabled={data.gameConfig.soundEnabled}
          onDataRefresh={loadAllData}
          onRequestAuth={() => setAuthModalOpen(true)}
        />
      )}

      {activeScreen === 'ADMIN' && (
        <AdminControlCenter
          data={data}
          auth={auth}
          raceStatusLabel={headerRaceState.phase}
          onDataRefresh={loadAllData}
          onRequestAuth={() => setAuthModalOpen(true)}
          onGoToLottery={() => setActiveScreen('LOTTERY')}
        />
      )}

      <AuthModal
        open={authModalOpen}
        auth={auth}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(nextAuth) => setAuth(nextAuth)}
      />
    </div>
  );
}
