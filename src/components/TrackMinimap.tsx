import React, { useMemo } from 'react';
import type { RacerLiveState } from '../types';

interface TrackMinimapProps {
  points: { x: number; z: number }[];
  standings: RacerLiveState[];
}

export const TrackMinimap: React.FC<TrackMinimapProps> = ({ points, standings }) => {
  const { pathD, bounds } = useMemo(() => {
    if (points.length === 0) {
      return { pathD: '', bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 } };
    }
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 16;
    minX -= pad;
    maxX += pad;
    minZ -= pad;
    maxZ += pad;

    const project = (x: number, z: number) => {
      const px = ((x - minX) / (maxX - minX)) * 160;
      const py = ((z - minZ) / (maxZ - minZ)) * 110;
      return { px, py };
    };

    const cmds = points.map((p, idx) => {
      const { px, py } = project(p.x, p.z);
      return `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`;
    });
    return { pathD: `${cmds.join(' ')} Z`, bounds: { minX, maxX, minZ, maxZ } };
  }, [points]);

  const projectDot = (x: number, z: number) => ({
    cx: ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * 160,
    cy: ((z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * 110,
  });

  const startPt = points[0] ? projectDot(points[0].x, points[0].z) : { cx: 80, cy: 90 };

  return (
    <div className="rounded-xl bg-[#070d24]/85 border border-sky-400/40 px-2.5 py-2 shadow-lg pointer-events-none select-none">
      <svg viewBox="0 0 160 110" className="w-36 h-24 sm:w-44 sm:h-28">
        <path
          d={pathD}
          fill="none"
          stroke="rgba(148, 163, 184, 0.35)"
          strokeWidth="10"
          strokeLinejoin="round"
        />
        <path
          d={pathD}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {/* Finish line marker */}
        <rect
          x={startPt.cx - 3}
          y={startPt.cy - 6}
          width="6"
          height="12"
          rx="1"
          fill="#facc15"
          stroke="#0f172a"
          strokeWidth="1.2"
        />
        {/* Live racer dots (pack first, Top 5 on top) */}
        {standings.slice(5).map((r) => {
          const { cx, cy } = projectDot(r.worldX, r.worldZ);
          return (
            <circle
              key={r.racerId}
              cx={cx}
              cy={cy}
              r="2.4"
              fill={r.primaryColor}
              opacity={0.78}
            />
          );
        })}
        {standings
          .slice(0, 5)
          .reverse()
          .map((r) => {
            const { cx, cy } = projectDot(r.worldX, r.worldZ);
            return (
              <circle
                key={r.racerId}
                cx={cx}
                cy={cy}
                r={r.rank === 1 ? 4.6 : 3.6}
                fill={r.rank === 1 ? '#facc15' : r.primaryColor}
                stroke="#ffffff"
                strokeWidth="1.3"
              />
            );
          })}
      </svg>
    </div>
  );
};
