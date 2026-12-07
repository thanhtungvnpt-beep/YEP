import * as THREE from 'three';

export interface ActiveBanana {
  active: boolean;
  mesh: THREE.Group;
  throwerId: string;
  splineT: number;
  laneOffset: number;
  state: 'FLYING' | 'LANDED';
  flightProgress: number;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  expiresAt: number;
}

export class BananaAttack {
  public readonly group = new THREE.Group();
  private pool: ActiveBanana[] = [];
  private sharedGeo: THREE.BufferGeometry[] = [];
  private sharedMat: THREE.Material[] = [];

  constructor(poolSize = 20) {
    const peelGeo = new THREE.ConeGeometry(0.42, 0.72, 6);
    const tipGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const bananaMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    this.sharedGeo.push(peelGeo, tipGeo);
    this.sharedMat.push(bananaMat, tipMat);

    for (let i = 0; i < poolSize; i++) {
      const mesh = new THREE.Group();
      const peel = new THREE.Mesh(peelGeo, bananaMat);
      peel.position.y = 0.36;
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.y = 0.72;
      mesh.add(peel, tip);
      mesh.visible = false;
      this.group.add(mesh);

      this.pool.push({
        active: false,
        mesh,
        throwerId: '',
        splineT: 0,
        laneOffset: 0,
        state: 'LANDED',
        flightProgress: 0,
        startPos: new THREE.Vector3(),
        targetPos: new THREE.Vector3(),
        expiresAt: 0,
      });
    }
  }

  public spawnBanana(
    throwerId: string,
    startPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    targetT: number,
    laneOffset: number,
    nowMs: number
  ): boolean {
    const slot = this.pool.find((b) => !b.active);
    if (!slot) return false;

    slot.active = true;
    slot.throwerId = throwerId;
    slot.splineT = ((targetT % 1) + 1) % 1;
    slot.laneOffset = laneOffset;
    slot.state = 'FLYING';
    slot.flightProgress = 0;
    slot.startPos.copy(startPos);
    slot.targetPos.copy(targetPos);
    slot.expiresAt = nowMs + 14000;
    slot.mesh.position.copy(startPos);
    slot.mesh.visible = true;
    return true;
  }

  public update(dt: number, nowMs: number) {
    for (const b of this.pool) {
      if (!b.active) continue;
      if (nowMs > b.expiresAt) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      if (b.state === 'FLYING') {
        b.flightProgress = Math.min(1, b.flightProgress + dt * 2.2);
        const arcY = Math.sin(b.flightProgress * Math.PI) * 5.2;
        b.mesh.position.lerpVectors(b.startPos, b.targetPos, b.flightProgress);
        b.mesh.position.y += arcY;
        b.mesh.rotation.x += dt * 10;
        b.mesh.rotation.z += dt * 8;
        if (b.flightProgress >= 1) {
          b.state = 'LANDED';
          b.mesh.position.copy(b.targetPos);
          b.mesh.rotation.set(0, 0, 0);
        }
      } else {
        b.mesh.rotation.y += dt * 3.5;
      }
    }
  }

  public checkHit(
    racerId: string,
    racerPos: THREE.Vector3
  ): { hit: boolean; throwerId: string } | null {
    for (const b of this.pool) {
      if (!b.active || b.state !== 'LANDED' || b.throwerId === racerId) continue;
      const dx = b.mesh.position.x - racerPos.x;
      const dz = b.mesh.position.z - racerPos.z;
      const dy = b.mesh.position.y - racerPos.y;
      if (dx * dx + dz * dz < 2.25 && Math.abs(dy) < 2.5) {
        b.active = false;
        b.mesh.visible = false;
        return { hit: true, throwerId: b.throwerId };
      }
    }
    return null;
  }

  public resetAll() {
    for (const b of this.pool) {
      b.active = false;
      b.mesh.visible = false;
    }
  }

  public dispose() {
    this.sharedGeo.forEach((g) => g.dispose());
    this.sharedMat.forEach((m) => m.dispose());
  }
}
