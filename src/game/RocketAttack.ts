import * as THREE from 'three';

export interface ActiveRocket {
  active: boolean;
  mesh: THREE.Group;
  flameMesh: THREE.Mesh;
  shooterId: string;
  targetId: string;
  pos: THREE.Vector3;
  speed: number;
  expiresAt: number;
}

export interface RocketExplosion {
  active: boolean;
  mesh: THREE.Group;
  life: number;
}

const _dir = new THREE.Vector3();
const _look = new THREE.Vector3();

export class RocketAttack {
  public readonly group = new THREE.Group();
  private rockets: ActiveRocket[] = [];
  private explosions: RocketExplosion[] = [];
  private sharedGeo: THREE.BufferGeometry[] = [];
  private sharedMat: THREE.Material[] = [];

  constructor(poolSize = 10) {
    // Stylized cartoon homing rocket (fuselage + red nose cone + 4 fins + exhaust flame)
    const bodyGeo = new THREE.CylinderGeometry(0.28, 0.32, 1.45, 10);
    bodyGeo.rotateX(Math.PI / 2);

    const noseGeo = new THREE.ConeGeometry(0.32, 0.65, 10);
    noseGeo.rotateX(Math.PI / 2);

    const finGeo = new THREE.BoxGeometry(0.08, 0.42, 0.44);
    const flameGeo = new THREE.ConeGeometry(0.24, 0.85, 8);
    flameGeo.rotateX(-Math.PI / 2);

    const blastRingGeo = new THREE.RingGeometry(0.6, 2.2, 20);
    blastRingGeo.rotateX(-Math.PI / 2);
    const blastSphereGeo = new THREE.SphereGeometry(1.1, 12, 10);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.3,
      metalness: 0.35,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.4,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.92,
    });
    const blastMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    this.sharedGeo.push(bodyGeo, noseGeo, finGeo, flameGeo, blastRingGeo, blastSphereGeo);
    this.sharedMat.push(bodyMat, noseMat, finMat, flameMat, blastMat);

    for (let i = 0; i < poolSize; i++) {
      const mesh = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const nose = new THREE.Mesh(noseGeo, noseMat);
      nose.position.z = 1.02;

      const topFin = new THREE.Mesh(finGeo, finMat);
      topFin.position.set(0, 0.32, -0.45);
      const botFin = new THREE.Mesh(finGeo, finMat);
      botFin.position.set(0, -0.32, -0.45);
      const leftFin = new THREE.Mesh(finGeo, finMat);
      leftFin.rotation.z = Math.PI / 2;
      leftFin.position.set(-0.32, 0, -0.45);
      const rightFin = new THREE.Mesh(finGeo, finMat);
      rightFin.rotation.z = Math.PI / 2;
      rightFin.position.set(0.32, 0, -0.45);

      const flameMesh = new THREE.Mesh(flameGeo, flameMat);
      flameMesh.position.z = -1.1;

      mesh.add(body, nose, topFin, botFin, leftFin, rightFin, flameMesh);
      mesh.visible = false;
      this.group.add(mesh);

      this.rockets.push({
        active: false,
        mesh,
        flameMesh,
        shooterId: '',
        targetId: '',
        pos: new THREE.Vector3(),
        speed: 62,
        expiresAt: 0,
      });

      // Pooled explosion shockwave
      const expGroup = new THREE.Group();
      const ring = new THREE.Mesh(blastRingGeo, blastMat);
      ring.position.y = 0.25;
      const core = new THREE.Mesh(blastSphereGeo, blastMat);
      core.position.y = 0.9;
      expGroup.add(ring, core);
      expGroup.visible = false;
      this.group.add(expGroup);
      this.explosions.push({ active: false, mesh: expGroup, life: 0 });
    }
  }

  public spawnRocket(
    shooterId: string,
    targetId: string,
    startPos: THREE.Vector3,
    nowMs: number
  ): boolean {
    const slot = this.rockets.find((r) => !r.active);
    if (!slot) return false;

    slot.active = true;
    slot.shooterId = shooterId;
    slot.targetId = targetId;
    slot.pos.copy(startPos);
    slot.pos.y += 1.4;
    slot.speed = 66;
    slot.expiresAt = nowMs + 6000;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
    return true;
  }

  public spawnExplosion(pos: THREE.Vector3) {
    const slot = this.explosions.find((e) => !e.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 0.55;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(0.5);
    slot.mesh.visible = true;
  }

  public update(
    dt: number,
    nowMs: number,
    getTargetPos: (targetId: string) => THREE.Vector3 | null,
    onImpact: (shooterId: string, targetId: string, hitPos: THREE.Vector3) => void
  ) {
    for (const r of this.rockets) {
      if (!r.active) continue;
      if (nowMs > r.expiresAt) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }

      const targetPos = getTargetPos(r.targetId);
      if (!targetPos) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }

      _dir.set(targetPos.x - r.pos.x, targetPos.y + 1.0 - r.pos.y, targetPos.z - r.pos.z);
      const distSq = _dir.lengthSq();

      if (distSq < 4.8) {
        r.active = false;
        r.mesh.visible = false;
        this.spawnExplosion(targetPos);
        onImpact(r.shooterId, r.targetId, targetPos);
        continue;
      }

      _dir.normalize();
      r.pos.addScaledVector(_dir, r.speed * dt);
      r.mesh.position.copy(r.pos);
      _look.copy(r.pos).add(_dir);
      r.mesh.lookAt(_look);
      r.mesh.rotateZ(dt * 8);

      const flicker = 0.8 + Math.sin(nowMs * 0.04) * 0.25;
      r.flameMesh.scale.set(1, 1, flicker);
    }

    for (const exp of this.explosions) {
      if (!exp.active) continue;
      exp.life -= dt;
      if (exp.life <= 0) {
        exp.active = false;
        exp.mesh.visible = false;
      } else {
        const progress = 1 - exp.life / 0.55;
        exp.mesh.scale.setScalar(0.6 + progress * 2.4);
      }
    }
  }

  public resetAll() {
    for (const r of this.rockets) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const e of this.explosions) {
      e.active = false;
      e.mesh.visible = false;
    }
  }

  public dispose() {
    this.sharedGeo.forEach((g) => g.dispose());
    this.sharedMat.forEach((m) => m.dispose());
  }
}
