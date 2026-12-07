import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Crown, Flag, Search } from 'lucide-react';
import type { RacerLiveState } from '../types';
import { AnimalAvatar } from './AnimalAvatar';

interface LeaderboardPanelProps {
  standings: RacerLiveState[];
  totalRacers: number;
  selectedFollowId: string | null;
  onSelectRacerToFollow: (racerId: string | null) => void;
  topPrizeCount?: number | null;
  prizeLabel?: string | null;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  standings,
  totalRacers,
  selectedFollowId,
  onSelectRacerToFollow,
  topPrizeCount = null,
  prizeLabel = null,
}) => {
  const [showAll, setShowAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? standings.filter(
          (r) =>
            r.racerId.toLowerCase().includes(q) ||
            r.displayName.toLowerCase().includes(q) ||
            r.participantName.toLowerCase().includes(q)
        )
      : standings;
    return showAll || q ? base : base.slice(0, 10);
  }, [standings, showAll, searchQuery]);

  return (
    <aside className="h-full flex flex-col rounded-2xl bg-gradient-to-b from-[#0d1946] via-[#091234] to-[#070d26] border-2 border-sky-400/45 shadow-2xl overflow-hidden">
      {/* Panel Header */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#132563] via-[#1c337d] to-[#132563] border-b border-sky-400/35 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Flag className="w-4 h-4 text-amber-400 shrink-0" />
          <h2 className="font-display font-bold text-sm sm:text-base tracking-wide text-white truncate">
            BẢNG XẾP HẠNG LIVE ({totalRacers})
          </h2>
        </div>

        <div className="flex items-center gap-1 bg-[#070e28] p-0.5 rounded-lg border border-sky-400/25 shrink-0">
          <button
            type="button"
            onClick={() => setShowAll(false)}
            className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              !showAll ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Top 10
          </button>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              showAll ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Tất cả {totalRacers}
          </button>
        </div>
      </div>

      {/* Active Prize Qualification Banner */}
      {topPrizeCount && topPrizeCount > 0 && prizeLabel && (
        <div className="px-3 py-1.5 bg-amber-500/15 border-b border-amber-400/35 flex items-center justify-between gap-2 text-[11px] shrink-0">
          <span className="font-bold text-amber-200 truncate">{prizeLabel}</span>
          <span className="font-display font-bold text-emerald-300 whitespace-nowrap shrink-0 tabular-nums">
            Lấy Top {topPrizeCount}
          </span>
        </div>
      )}

      {/* Optional search when viewing all */}
      {showAll && (
        <div className="px-3 py-2 border-b border-sky-400/20 bg-[#08102d] shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã R001, tên nhân vật hoặc nhân viên..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-900/90 border border-sky-400/25 text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>
      )}

      {/* Column Headers */}
      <div className="grid grid-cols-[34px_1fr_54px_86px] items-center px-3 py-1.5 text-[11px] font-semibold text-sky-300/90 border-b border-sky-400/20 bg-[#08102d]/70 shrink-0">
        <span className="text-center">#</span>
        <span>Tay đua (ID)</span>
        <span className="text-center">Vị trí</span>
        <span className="text-right">Tiến độ</span>
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-sky-400/15 px-2 py-1 space-y-1">
        {filtered.map((racer) => {
          const isTop1 = racer.rank === 1;
          const isTop2 = racer.rank === 2;
          const isTop3 = racer.rank === 3;
          const isInPrizeZone = topPrizeCount !== null && racer.rank <= topPrizeCount;
          const isFollowed = selectedFollowId === racer.racerId;

          let rowBg = 'bg-[#0c1742]/75 hover:bg-[#13225c]/90 border-sky-400/15';
          let rankColor = 'text-slate-200';
          if (isTop1) {
            rowBg = 'bg-gradient-to-r from-amber-500/25 via-yellow-500/15 to-amber-500/10 border-amber-400/65';
            rankColor = 'text-amber-300';
          } else if (isTop2) {
            rowBg = 'bg-gradient-to-r from-slate-300/20 via-slate-400/10 to-transparent border-slate-300/50';
            rankColor = 'text-slate-200';
          } else if (isTop3) {
            rowBg = 'bg-gradient-to-r from-orange-500/20 via-amber-700/10 to-transparent border-orange-400/50';
            rankColor = 'text-orange-300';
          } else if (isInPrizeZone) {
            rowBg = 'bg-gradient-to-r from-emerald-500/18 via-emerald-600/10 to-transparent border-emerald-400/45';
            rankColor = 'text-emerald-300';
          }

          return (
            <button
              key={racer.racerId}
              type="button"
              onClick={() =>
                onSelectRacerToFollow(isFollowed ? null : racer.racerId)
              }
              title={`Nhấn để camera theo dõi ${racer.racerId} - ${racer.participantName}`}
              className={`w-full text-left grid grid-cols-[34px_1fr_54px_86px] items-center px-2 py-1.5 rounded-xl border transition-colors cursor-pointer ${rowBg} ${
                isFollowed ? 'ring-2 ring-cyan-400' : ''
              } ${
                topPrizeCount && racer.rank === topPrizeCount ? 'border-b-2 border-b-emerald-400' : ''
              }`}
            >
              {/* Rank # */}
              <div className="flex items-center justify-center relative">
                {isTop1 && (
                  <Crown className="w-3.5 h-3.5 text-amber-400 absolute -top-2.5 left-1/2 -translate-x-1/2" />
                )}
                <span className={`font-display font-bold text-sm tabular-nums ${rankColor}`}>
                  {racer.rank}
                </span>
              </div>

              {/* Avatar + ID & Name */}
              <div className="flex items-center gap-2 min-w-0 pr-1">
                <AnimalAvatar animal={racer.animal} primaryColor={racer.primaryColor} size={32} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                    <span className="truncate">
                      {racer.rank <= 5
                        ? `${racer.participantName}`
                        : `${racer.racerId} - ${racer.displayName}`}
                    </span>
                    {racer.activeSkill === 'ROCKET' && (
                      <span className="text-[10px] text-rose-300 shrink-0" title="Bị choáng vì tên lửa">💫</span>
                    )}
                    {racer.activeSkill === 'NITRO' && (
                      <span className="text-[10px] text-cyan-300 shrink-0" title="Đang bật Nitro">⚡</span>
                    )}
                  </div>
                  <div className="text-[10px] text-sky-200/80 truncate">
                    {racer.rank <= 5
                      ? `${racer.racerId} · ${racer.displayName}`
                      : racer.participantName}
                  </div>
                </div>
              </div>

              {/* Rank Delta */}
              <div className="flex items-center justify-center text-xs font-bold tabular-nums">
                {racer.rankDelta > 0 ? (
                  <span className="inline-flex items-center gap-0.5 text-emerald-400">
                    <ArrowUp className="w-3 h-3" />+{racer.rankDelta}
                  </span>
                ) : racer.rankDelta < 0 ? (
                  <span className="inline-flex items-center gap-0.5 text-rose-400">
                    <ArrowDown className="w-3 h-3" />
                    {racer.rankDelta}
                  </span>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </div>

              {/* Progress Bar + % */}
              <div className="flex items-center justify-end gap-1.5">
                <div className="w-11 h-2.5 rounded-full bg-slate-950/90 border border-sky-400/25 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      isTop1
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                        : 'bg-gradient-to-r from-amber-500 to-yellow-400'
                    }`}
                    style={{ width: `${Math.max(4, racer.progressPercent)}%` }}
                  />
                </div>
                <span className="font-mono-num text-[11px] font-bold text-amber-200 w-8 text-right tabular-nums">
                  {racer.progressPercent}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
