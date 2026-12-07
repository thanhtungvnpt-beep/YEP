import * as THREE from 'three';
import type { TrackEngine } from './TrackEngine';
import type { SkillType } from '../types';

export interface MysteryCrate {
  mesh: THREE.Group;
  splineT: number;
  laneOffset: number;
  respawnAt: number;
  active: boolean;
}

export interface TornadoHazard {
  mesh: THREE.Group;
  splineT: number;
  laneOffset: number;
  direction: number;
}

export interface LightningEffect {
  mesh: THREE.Group;
  expiresAt: number;
  active: boolean;
}

export class PowerUpEngine {
  public readonly group = new THREE.Group();
  public readonly crates: MysteryCrate[] = [];
  public readonly tornados: TornadoHazard[] = [];
  private lightningPool: LightningEffect[] = [];

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private sharedTex: THREE.Texture[] = [];

  constructor(private readonly track: TrackEngine, maxAnisotropy: number) {
    this.buildMysteryCrates(maxAnisotropy);
    this.buildTornados();
    this.buildLightningPool();
  }

  private createQuestionTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(1, '#a855f7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 78px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 64, 68);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    this.sharedTex.push(tex);
    return tex;
  }

  private buildMysteryCrates(maxAnisotropy: number) {
    const boxGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const crateMat = new THREE.MeshStandardMaterial({
      map: this.createQuestionTexture(maxAnisotropy),
      emissive: '#4f46e5',
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.2,
    });
    this.sharedGeos.push(boxGeo);
    this.sharedMats.push(crateMat);

    const crateSpots: [number, number][] = [
      [0.10, -3], [0.10, 3],
      [0.32, -4], [0.32, 4],
      [0.58, 0], [0.58, -5],
      [0.78, -3.5], [0.78, 3.5],
      [0.88, 0], [0.88, 4.5],
    ];

    crateSpots.forEach(([t, lane]) => {
      const g = new THREE.Group();
      const box = new THREE.Mesh(boxGeo, crateMat);
      g.add(box);
      const { position } = this.track.sampleTrack(t, lane);
      g.position.set(position.x, position.y + 1.4, position.z);
      this.group.add(g);

      this.crates.push({
        mesh: g,
        splineT: t,
        laneOffset: lane,
        respawnAt: 0,
        active: true,
      });
    });
  }

  private buildTornados() {
    const ringGeo = new THREE.TorusGeometry(1, 0.22, 6, 16);
    ringGeo.rotateX(Math.PI / 2);
    const tornadoMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.58,
      roughness: 0.2,
    });
    this.sharedGeos.push(ringGeo);
    this.sharedMats.push(tornadoMat);

    const spots = [0.42, 0.82];
    spots.forEach((t, idx) => {
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const ring = new THREE.Mesh(ringGeo, tornadoMat);
        const s = 0.65 + i * 0.48;
        ring.scale.set(s, 1, s);
        ring.position.y = 0.6 + i * 1.15;
        g.add(ring);
      }
      const { position } = this.track.sampleTrack(t, idx === 0 ? -2 : 2);
      g.position.copy(position);
      this.group.add(g);

      this.tornados.push({
        mesh: g,
        splineT: t,
        laneOffset: idx === 0 ? -2 : 2,
        direction: idx === 0 ? 1 : -1,
      });
    });
  }

  private buildLightningPool() {
    const ringGeo = new THREE.RingGeometry(1.5, 4.8, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const boltGeo = new THREE.ConeGeometry(0.45, 9, 5);
    const elecMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.sharedGeos.push(ringGeo, boltGeo);
    this.sharedMats.push(elecMat);

    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(ringGeo, elecMat);
      ring.position.y = 0.12;
      const bolt = new THREE.Mesh(boltGeo, elecMat);
      bolt.position.y = 4.6;
      bolt.rotation.z = Math.PI;
      g.add(ring, bolt);
      g.visible = false;
      this.group.add(g);
      this.lightningPool.push({ mesh: g, expiresAt: 0, active: false });
    }
  }

  public spawnLightningStrike(pos: THREE.Vector3, nowMs: number) {
    const slot = this.lightningPool.find((l) => !l.active);
    if (!slot) return;
    slot.active = true;
    slot.expiresAt = nowMs + 650;
    slot.mesh.position.copy(pos);
    slot.mesh.visible = true;
  }

  public update(dt: number, elapsed: number, nowMs: number) {
    for (const c of this.crates) {
      if (!c.active && nowMs >= c.respawnAt) {
        c.active = true;
        c.mesh.visible = true;
      }
      if (c.active) {
        c.mesh.rotation.y += dt * 2.2;
        c.mesh.position.y += Math.sin(elapsed * 4 + c.splineT * 15) * 0.006;
      }
    }

    for (const tor of this.tornados) {
      tor.laneOffset += tor.direction * dt * 2.8;
      if (tor.laneOffset > 5.5) {
        tor.laneOffset = 5.5;
        tor.direction = -1;
      } else if (tor.laneOffset < -5.5) {
        tor.laneOffset = -5.5;
        tor.direction = 1;
      }
      const { position } = this.track.sampleTrack(tor.splineT, tor.laneOffset);
      tor.mesh.position.copy(position);
      tor.mesh.rotation.y += dt * 7;
    }

    for (const l of this.lightningPool) {
      if (!l.active) continue;
      if (nowMs >= l.expiresAt) {
        l.active = false;
        l.mesh.visible = false;
      } else {
        l.mesh.rotation.y += dt * 12;
      }
    }
  }

  public checkCratePickup(racerPos: THREE.Vector3, nowMs: number): SkillType | null {
    for (const c of this.crates) {
      if (!c.active) continue;
      const dx = c.mesh.position.x - racerPos.x;
      const dz = c.mesh.position.z - racerPos.z;
      if (dx * dx + dz * dz < 3.4) {
        c.active = false;
        c.mesh.visible = false;
        c.respawnAt = nowMs + 5500;
        const roll = Math.random();
        if (roll < 0.28) return 'NITRO';
        if (roll < 0.52) return 'BANANA';
        if (roll < 0.72) return 'ROCKET';
        if (roll < 0.88) return 'SHIELD';
        return 'LIGHTNING';
      }
    }
    return null;
  }

  public checkTornadoHit(racerPos: THREE.Vector3): boolean {
    for (const tor of this.tornados) {
      const dx = tor.mesh.position.x - racerPos.x;
      const dz = tor.mesh.position.z - racerPos.z;
      const dy = tor.mesh.position.y - racerPos.y;
      if (dx * dx + dz * dz < 5.2 && Math.abs(dy) < 4) {
        return true;
      }
    }
    return false;
  }

  public resetAll() {
    for (const c of this.crates) {
      c.active = true;
      c.mesh.visible = true;
      c.respawnAt = 0;
    }
    for (const l of this.lightningPool) {
      l.active = false;
      l.mesh.visible = false;
    }
  }

  public dispose() {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
    this.sharedTex.forEach((t) => t.dispose());
  }
}
