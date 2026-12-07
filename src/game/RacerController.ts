import * as THREE from 'three';
import type { RacerConfig } from '../types';
import { getAnimalPreset } from '../utils/racerPresets';

export interface RacerVisual {
  racerId: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheels: THREE.Mesh[];
  headGroup: THREE.Group;
  nitroFlames: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  stunHalo: THREE.Group;
}

export class RacerMeshFactory {
  private sharedGeometries: THREE.BufferGeometry[] = [];
  private sharedMaterials: THREE.Material[] = [];
  private sharedTextures: THREE.Texture[] = [];
  private matCache = new Map<string, THREE.MeshStandardMaterial>();

  // Reusable shared geometries
  private wheelGeo: THREE.CylinderGeometry;
  private rimGeo: THREE.CylinderGeometry;
  private shadowGeo: THREE.CircleGeometry;
  private flameGeo: THREE.ConeGeometry;
  private shieldGeo: THREE.SphereGeometry;
  private headGeo: THREE.SphereGeometry;
  private eyeGeo: THREE.SphereGeometry;
  private plateGeo: THREE.PlaneGeometry;

  private wheelMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private darkTrimMat: THREE.MeshStandardMaterial;
  private eyeMat: THREE.MeshStandardMaterial;
  private shadowMat: THREE.MeshBasicMaterial;
  private nitroMat: THREE.MeshBasicMaterial;
  private shieldMat: THREE.MeshStandardMaterial;
  private stunStarGeo: THREE.OctahedronGeometry;
  private stunStarMat: THREE.MeshBasicMaterial;

  constructor(private readonly maxAnisotropy: number) {
    this.wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12));
    this.wheelGeo.rotateZ(Math.PI / 2);

    this.rimGeo = this.trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 8));
    this.rimGeo.rotateZ(Math.PI / 2);

    this.shadowGeo = this.trackGeo(new THREE.CircleGeometry(1.35, 16));
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.flameGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 1.35, 8));
    this.flameGeo.rotateX(-Math.PI / 2);

    this.shieldGeo = this.trackGeo(new THREE.SphereGeometry(1.75, 16, 12));
    this.headGeo = this.trackGeo(new THREE.SphereGeometry(0.44, 12, 10));
    this.eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.075, 8, 6));
    this.plateGeo = this.trackGeo(new THREE.PlaneGeometry(0.95, 0.42));

    this.wheelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 }));
    this.rimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.75, roughness: 0.25 }));
    this.darkTrimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.35 }));
    this.eyeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1 }));
    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.nitroMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.88 })
    );
    this.shieldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.38,
        roughness: 0.15,
        depthWrite: false,
      })
    );
    this.stunStarGeo = this.trackGeo(new THREE.OctahedronGeometry(0.16, 0));
    this.stunStarMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fde047' }));
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMaterials.push(m);
    return m;
  }

  private getColorMat(hex: string, roughness = 0.38, metalness = 0.22): THREE.MeshStandardMaterial {
    const key = `${hex}_${roughness}_${metalness}`;
    const existing = this.matCache.get(key);
    if (existing) return existing;
    const mat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: hex, roughness, metalness })
    );
    this.matCache.set(key, mat);
    return mat;
  }

  private createPlateTexture(racerId: string, bgHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = bgHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 58);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(racerId, 64, 34);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.sharedTextures.push(tex);
    return tex;
  }

  public createRacerVisual(config: RacerConfig): RacerVisual {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Grounded contact shadow disc
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.position.y = 0.04;
    root.add(shadow);

    const primaryMat = this.getColorMat(config.primaryColor, 0.32, 0.25);
    const accentMat = this.getColorMat(config.accentColor, 0.4, 0.35);

    // 1. Primary Vehicle Silhouette based on VehicleType
    const isMonster = config.vehicle === 'Monster Truck';
    const isFormula = config.vehicle === 'Formula Cartoon';
    const isRocket = config.vehicle === 'Rocket Car';
    const isBuggy = config.vehicle === 'Off-road Buggy';

    const chassisY = isMonster ? 0.68 : 0.48;
    const hullGeo = this.trackGeo(
      isFormula
        ? new THREE.BoxGeometry(1.15, 0.38, 2.55)
        : isRocket
        ? new THREE.CylinderGeometry(0.55, 0.68, 2.5, 12)
        : new THREE.BoxGeometry(1.42, isMonster ? 0.62 : 0.48, 2.25)
    );
    if (isRocket) hullGeo.rotateX(Math.PI / 2);

    const hull = new THREE.Mesh(hullGeo, primaryMat);
    hull.position.set(0, chassisY, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    // Nose bumper / front wing
    const noseGeo = this.trackGeo(
      isFormula
        ? new THREE.BoxGeometry(1.65, 0.16, 0.45)
        : new THREE.BoxGeometry(1.36, 0.24, 0.38)
    );
    const nose = new THREE.Mesh(noseGeo, accentMat);
    nose.position.set(0, chassisY - 0.1, 1.15);
    bodyGroup.add(nose);

    // Rear spoiler or rocket thruster
    if (isRocket) {
      const thruster = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.32, 0.44, 0.55, 10)),
        this.darkTrimMat
      );
      thruster.rotation.x = Math.PI / 2;
      thruster.position.set(0, chassisY, -1.35);
      bodyGroup.add(thruster);
    } else {
      const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.5, 0.14, 0.42)), accentMat);
      wing.position.set(0, chassisY + 0.55, -0.98);
      bodyGroup.add(wing);
    }

    // Buggy rollcage bar
    if (isBuggy) {
      const bar = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.58, 0.07, 6, 12, Math.PI)), this.darkTrimMat);
      bar.position.set(0, chassisY + 0.35, -0.1);
      bodyGroup.add(bar);
    }

    // Number plate on front/back
    const plateMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: this.createPlateTexture(config.racerId, config.primaryColor) })
    );
    const frontPlate = new THREE.Mesh(this.plateGeo, plateMat);
    frontPlate.position.set(0, chassisY + 0.08, 1.36);
    frontPlate.rotation.x = -0.25;
    const backPlate = new THREE.Mesh(this.plateGeo, plateMat);
    backPlate.position.set(0, chassisY + 0.12, -1.2);
    backPlate.rotation.y = Math.PI;
    bodyGroup.add(frontPlate, backPlate);

    // 2. Wheels (4 composite tire + rim meshes)
    const wheels: THREE.Mesh[] = [];
    const frontWheels: THREE.Mesh[] = [];
    const wheelScale = isMonster ? 1.32 : 1.0;
    const wx = isFormula ? 0.85 : 0.78;
    const wzF = 0.78;
    const wzB = -0.78;
    const wy = isMonster ? 0.54 : 0.42;

    const coords: [number, number, boolean][] = [
      [-wx, wzF, true],
      [wx, wzF, true],
      [-wx, wzB, false],
      [wx, wzB, false],
    ];
    coords.forEach(([x, z, isFront]) => {
      const wMesh = new THREE.Mesh(this.wheelGeo, this.wheelMat);
      wMesh.scale.setScalar(wheelScale);
      wMesh.position.set(x, wy, z);
      const rim = new THREE.Mesh(this.rimGeo, this.rimMat);
      wMesh.add(rim);
      bodyGroup.add(wMesh);
      wheels.push(wMesh);
      if (isFront) frontWheels.push(wMesh);
    });

    // 3. Stylized Animal Driver
    const preset = getAnimalPreset(config.animal);
    const furMat = this.getColorMat(preset.furColor, 0.72, 0.05);
    const animalAccentMat = this.getColorMat(preset.accentColor, 0.5, 0.1);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, chassisY + 0.56, -0.05);

    const torso = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.46, 10)),
      accentMat
    );
    torso.position.y = -0.25;
    headGroup.add(torso);

    const head = new THREE.Mesh(this.headGeo, furMat);
    head.position.y = 0.22;
    headGroup.add(head);

    // Eyes
    const leftEye = new THREE.Mesh(this.eyeGeo, this.eyeMat);
    leftEye.position.set(-0.16, 0.28, 0.38);
    const rightEye = new THREE.Mesh(this.eyeGeo, this.eyeMat);
    rightEye.position.set(0.16, 0.28, 0.38);
    headGroup.add(leftEye, rightEye);

    // Distinct ears/beak/mane by animal archetype
    if (preset.earStyle === 'rabbit') {
      const earGeo = this.trackGeo(new THREE.CapsuleGeometry(0.1, 0.42, 4, 6));
      const lEar = new THREE.Mesh(earGeo, furMat);
      lEar.position.set(-0.18, 0.72, -0.02);
      lEar.rotation.z = 0.18;
      const rEar = new THREE.Mesh(earGeo, furMat);
      rEar.position.set(0.18, 0.72, -0.02);
      rEar.rotation.z = -0.18;
      headGroup.add(lEar, rEar);
    } else if (preset.earStyle === 'pointed') {
      const earGeo = this.trackGeo(new THREE.ConeGeometry(0.14, 0.34, 6));
      const lEar = new THREE.Mesh(earGeo, furMat);
      lEar.position.set(-0.24, 0.62, 0);
      lEar.rotation.z = 0.28;
      const rEar = new THREE.Mesh(earGeo, furMat);
      rEar.position.set(0.24, 0.62, 0);
      rEar.rotation.z = -0.28;
      headGroup.add(lEar, rEar);
    } else if (preset.earStyle === 'beak') {
      const beak = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.14, 0.32, 6)), animalAccentMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.18, 0.48);
      headGroup.add(beak);
    } else if (preset.earStyle === 'mane') {
      const mane = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.42, 0.14, 8, 12)), animalAccentMat);
      mane.position.set(0, 0.22, -0.04);
      headGroup.add(mane);
    } else if (preset.earStyle === 'horn') {
      const snout = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.2, 0.42)), furMat);
      snout.position.set(0, 0.16, 0.44);
      headGroup.add(snout);
    } else {
      const earGeo = this.trackGeo(new THREE.SphereGeometry(0.15, 8, 8));
      const lEar = new THREE.Mesh(earGeo, animalAccentMat);
      lEar.position.set(-0.32, 0.54, 0);
      const rEar = new THREE.Mesh(earGeo, animalAccentMat);
      rEar.position.set(0.32, 0.54, 0);
      headGroup.add(lEar, rEar);
    }

    bodyGroup.add(headGroup);

    // 4. Twin Nitro Exhaust Flames
    const flameL = new THREE.Mesh(this.flameGeo, this.nitroMat);
    flameL.position.set(-0.32, chassisY, -1.75);
    flameL.visible = false;
    const flameR = new THREE.Mesh(this.flameGeo, this.nitroMat);
    flameR.position.set(0.32, chassisY, -1.75);
    flameR.visible = false;
    bodyGroup.add(flameL, flameR);

    // 5. Golden Shield Sphere
    const shieldMesh = new THREE.Mesh(this.shieldGeo, this.shieldMat);
    shieldMesh.position.y = chassisY + 0.35;
    shieldMesh.visible = false;
    root.add(shieldMesh);

    // 6. Dizzy Stun Stars Halo (visible when stunned by rocket/banana/lightning)
    const stunHalo = new THREE.Group();
    stunHalo.position.set(0, chassisY + 1.45, -0.05);
    for (let s = 0; s < 3; s++) {
      const ang = (s / 3) * Math.PI * 2;
      const star = new THREE.Mesh(this.stunStarGeo, this.stunStarMat);
      star.position.set(Math.cos(ang) * 0.58, 0, Math.sin(ang) * 0.58);
      stunHalo.add(star);
    }
    stunHalo.visible = false;
    root.add(stunHalo);

    return {
      racerId: config.racerId,
      root,
      bodyGroup,
      wheels,
      frontWheels,
      headGroup,
      nitroFlames: [flameL, flameR],
      shieldMesh,
      stunHalo,
    };
  }

  public dispose() {
    this.sharedGeometries.forEach((g) => g.dispose());
    this.sharedMaterials.forEach((m) => m.dispose());
    this.sharedTextures.forEach((t) => t.dispose());
    this.matCache.clear();
  }
}
