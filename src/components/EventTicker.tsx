import React from 'react';
import { Megaphone } from 'lucide-react';
import type { RaceTickerEvent } from '../types';

interface EventTickerProps {
  events: RaceTickerEvent[];
}

export const EventTicker: React.FC<EventTickerProps> = ({ events }) => {
  const displayList =
    events.length > 0
      ? events.slice(0, 10)
      : [
          {
            id: 'default-1',
            timestamp: Date.now(),
            type: 'SYSTEM' as const,
            icon: '🏁',
            message: 'Chào mừng đến với CRAZY RACE PRO — 50 tay đua đã sẵn sàng xuất phát!',
          },
        ];

  return (
    <footer className="h-12 shrink-0 bg-gradient-to-r from-[#091233] via-[#131d4c] to-[#091233] border-t border-sky-400/35 flex items-center overflow-hidden px-2 sm:px-3 gap-3">
      {/* Left Broadcast Title Pill */}
      <div className="shrink-0 flex items-center gap-2 bg-gradient-to-r from-amber-500 to-orange-600 text-slate-950 font-display font-bold px-3 py-1.5 rounded-lg shadow-md border border-yellow-300/60">
        <Megaphone className="w-4 h-4 shrink-0" />
        <span className="text-xs sm:text-sm tracking-wide whitespace-nowrap">DIỄN BIẾN TRỰC TIẾP</span>
      </div>

      {/* Live Events Marquee Strip */}
      <div className="flex-1 overflow-hidden relative">
        <div className="flex items-center gap-4 whitespace-nowrap animate-ticker">
          {[...displayList, ...displayList].map((ev, idx) => (
            <div
              key={`${ev.id}-${idx}`}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-900/75 border border-sky-400/25 text-xs sm:text-sm text-slate-100 shrink-0"
            >
              <span aria-hidden="true">{ev.icon}</span>
              <span className="font-medium">{ev.message}</span>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
};
