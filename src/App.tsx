import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppBootstrapData,
  AuthState,
  RacerLiveState,
  RacePhase,
  RaceTickerEvent,
} from './types';
import { apiClient } from './services/apiClient';
import { AppScreen, BroadcastHeader } from './components/BroadcastHeader';
import { EventTicker } from './components/EventTicker';
import { AuthModal } from './components/AuthModal';
import { LiveRaceShow } from './features/race/LiveRaceShow';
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

  const [headerRaceState, setHeaderRaceState] = useState<{
    currentLap: number;
    totalLaps: number;
    elapsedRaceMs: number;
    phase: RacePhase;
  }>({
    currentLap: 1,
    totalLaps: 3,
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
      setIsFullscreen((v) => !v);
    }
  };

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

  const handleRaceFinished = useCallback(
    async (standings: RacerLiveState[], elapsedMs: number) => {
      if (!data) return;
      if (auth.role === 'ADMIN' || auth.role === 'OPERATOR') {
        try {
          await apiClient.recordSession({
            id: `sess-${Date.now()}`,
            eventId: data.event.id,
            startedAt: new Date(Date.now() - elapsedMs).toISOString(),
            endedAt: new Date().toISOString(),
            laps: data.gameConfig.laps,
            racerCount: standings.length,
            status: 'COMPLETED',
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
    [data, auth.role, loadAllData]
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
        racerCount={Math.min(data.racers.length, data.gameConfig.racerCount)}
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
            racers={data.racers}
            gameConfig={data.gameConfig}
            canControlRace={canControlRace}
            onSnapshotUpdate={handleSnapshotUpdate}
            onTickerEvent={handleTickerEvent}
            onRaceFinished={handleRaceFinished}
            onGoToLottery={() => setActiveScreen('LOTTERY')}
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
