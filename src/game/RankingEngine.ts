import type { RacerLiveState, RaceTickerEvent } from '../types';

export class RankingEngine {
  private prevRanks = new Map<string, number>();
  private lastOvertakeAnnounceMs = 0;

  public updateRankings(
    states: RacerLiveState[],
    totalLaps: number,
    nowMs: number,
    emitTicker: (ev: RaceTickerEvent) => void
  ): RacerLiveState[] {
    // Compute totalProgress accurately from real lap & splineT
    for (const s of states) {
      if (s.finished) {
        s.totalProgress = 1;
        s.progressPercent = 100;
      } else {
        const completed = Math.max(0, s.lap - 1) + s.splineT;
        s.totalProgress = Math.min(0.999, completed / totalLaps);
        s.progressPercent = Math.min(99, Math.max(0, Math.round(s.totalProgress * 100)));
      }
    }

    // Sort: finished racers by finishTimeMs ascending, racing racers by totalProgress descending
    const sorted = [...states].sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
      }
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    sorted.forEach((racer, idx) => {
      const newRank = idx + 1;
      const prevRank = this.prevRanks.get(racer.racerId) ?? newRank;
      racer.previousRank = prevRank;
      racer.rankDelta = prevRank - newRank; // positive means climbed up
      racer.rank = newRank;

      // Announce notable Top 12 overtakes without flooding ticker
      if (
        newRank <= 12 &&
        racer.rankDelta >= 1 &&
        nowMs - this.lastOvertakeAnnounceMs > 2800 &&
        idx + 1 < sorted.length
      ) {
        const overtaken = sorted[idx + 1];
        if (overtaken && overtaken.racerId !== racer.racerId) {
          this.lastOvertakeAnnounceMs = nowMs;
          emitTicker({
            id: `ovt-${nowMs}-${racer.racerId}`,
            timestamp: nowMs,
            type: 'OVERTAKE',
            icon: '⏩',
            message:
              newRank === 1
                ? `${racer.racerId} (${racer.displayName}) vượt lên dẫn đầu!`
                : `${racer.racerId} vượt qua ${overtaken.racerId} lên hạng #${newRank}!`,
            racerId: racer.racerId,
            targetRacerId: overtaken.racerId,
          });
        }
      }

      this.prevRanks.set(racer.racerId, newRank);
    });

    return sorted;
  }

  public reset() {
    this.prevRanks.clear();
    this.lastOvertakeAnnounceMs = 0;
  }
}
