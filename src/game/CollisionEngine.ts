import * as THREE from 'three';

export interface SimRacerPhysics {
  racerId: string;
  lap: number;
  splineT: number;
  laneOffset: number;
  targetLaneOffset: number;
  worldPos: THREE.Vector3;
  speed: number;
  stunnedUntil: number;
  shieldUntil: number;
  nitroUntil: number;
  finished: boolean;
}

export class CollisionEngine {
  private lastBumpTime = new Map<string, number>();

  public resolveCollisions(
    racers: SimRacerPhysics[],
    nowMs: number,
    onBump?: (aId: string, bId: string, pos: THREE.Vector3) => void
  ) {
    const count = racers.length;
    for (let i = 0; i < count; i++) {
      const a = racers[i];
      if (a.finished) continue;

      for (let j = i + 1; j < count; j++) {
        const b = racers[j];
        if (b.finished) continue;

        const dx = b.worldPos.x - a.worldPos.x;
        const dz = b.worldPos.z - a.worldPos.z;
        const dy = Math.abs(b.worldPos.y - a.worldPos.y);
        const distSq = dx * dx + dz * dz;

        if (dy < 2.2 && distSq < 3.6) {
          // Push karts gently into separate lanes
          const push = a.laneOffset <= b.laneOffset ? -0.45 : 0.45;
          a.laneOffset = THREE.MathUtils.clamp(a.laneOffset + push, -6.5, 6.5);
          b.laneOffset = THREE.MathUtils.clamp(b.laneOffset - push, -6.5, 6.5);
          a.targetLaneOffset = THREE.MathUtils.clamp(a.targetLaneOffset + push * 1.4, -6.5, 6.5);
          b.targetLaneOffset = THREE.MathUtils.clamp(b.targetLaneOffset - push * 1.4, -6.5, 6.5);

          // Minor speed exchange on bump
          if (a.speed > b.speed) {
            a.speed *= 0.97;
            b.speed = Math.min(b.speed * 1.02, a.speed * 1.05);
          }

          const pairKey = a.racerId < b.racerId ? `${a.racerId}-${b.racerId}` : `${b.racerId}-${a.racerId}`;
          const prev = this.lastBumpTime.get(pairKey) ?? 0;
          if (onBump && nowMs - prev > 4500) {
            this.lastBumpTime.set(pairKey, nowMs);
            onBump(a.racerId, b.racerId, a.worldPos);
          }
        }
      }
    }
  }

  public reset() {
    this.lastBumpTime.clear();
  }
}
