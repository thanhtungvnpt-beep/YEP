import * as THREE from 'three';
import type { TrackZoneId } from '../types';

export interface BoostPad {
  t: number;
  laneOffset: number;
  position: THREE.Vector3;
}

export class TrackEngine {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly trackWidth = 18;
  public readonly boostPads: BoostPad[] = [];
  public readonly group = new THREE.Group();
  public readonly minimapPoints: { x: number; z: number }[] = [];

  private jumbotronCanvas: HTMLCanvasElement;
  private jumbotronCtx: CanvasRenderingContext2D;
  private jumbotronTexture: THREE.CanvasTexture;
  private blimpGroup = new THREE.Group();
  private balloonGroup = new THREE.Group();
  private waterfallMeshes: THREE.Mesh[] = [];
  private boostPadMeshes: THREE.Mesh[] = [];
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableTextures: THREE.Texture[] = [];

  constructor(private readonly maxAnisotropy: number) {
    // 4-zone closed circuit with sweeping curves and an elevated Crazy Bridge
    const controlPoints = [
      new THREE.Vector3(0, 0.1, 88),      // Start/Finish straight (0.00)
      new THREE.Vector3(62, 0.1, 86),     // Entering Jungle Zone
      new THREE.Vector3(108, 0.4, 48),    // Waterfall bend
      new THREE.Vector3(114, 1.2, -16),   // Gorilla cliff curve
      new THREE.Vector3(80, 5.5, -72),    // Rising onto Crazy Bridge (0.25)
      new THREE.Vector3(18, 9.2, -96),    // Crazy Bridge peak
      new THREE.Vector3(-48, 6.0, -86),   // Bridge descent
      new THREE.Vector3(-96, 1.0, -48),   // Entering Turbo Zone (0.50)
      new THREE.Vector3(-108, 0.1, 14),   // Stadium LED straight
      new THREE.Vector3(-82, 0.1, 68),    // Final Chaos corner (0.75)
      new THREE.Vector3(-42, 0.1, 88),    // Final approach to Finish
    ];

    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);

    // Precompute minimap points
    for (let i = 0; i < 120; i++) {
      const p = this.curve.getPointAt(i / 120);
      this.minimapPoints.push({ x: p.x, z: p.z });
    }

    // Create jumbotron canvas texture
    this.jumbotronCanvas = document.createElement('canvas');
    this.jumbotronCanvas.width = 512;
    this.jumbotronCanvas.height = 256;
    this.jumbotronCtx = this.jumbotronCanvas.getContext('2d')!;
    this.jumbotronTexture = new THREE.CanvasTexture(this.jumbotronCanvas);
    this.jumbotronTexture.colorSpace = THREE.SRGBColorSpace;
    this.jumbotronTexture.anisotropy = this.maxAnisotropy;
    this.disposableTextures.push(this.jumbotronTexture);

    this.buildTerrain();
    this.buildRoadRibbon();
    this.buildStartFinishGantry();
    this.buildJungleZone();
    this.buildCrazyBridgeSupports();
    this.buildTurboZoneAndStadium();
    this.buildBoostPads();
    this.buildSkyBlimpAndBalloon();
    this.updateJumbotron('CRAZY RACE PRO', '50 TAY ĐUA TRANH TÀI!', '#facc15');
  }

  public getZoneAt(t: number): TrackZoneId {
    const nt = ((t % 1) + 1) % 1;
    if (nt < 0.25) return 'JUNGLE_ZONE';
    if (nt < 0.5) return 'CRAZY_BRIDGE';
    if (nt < 0.75) return 'TURBO_ZONE';
    return 'FINAL_CHAOS_ZONE';
  }

  public sampleTrack(t: number, lateralOffset = 0, outPos?: THREE.Vector3, outTangent?: THREE.Vector3) {
    const nt = ((t % 1) + 1) % 1;
    const center = this.curve.getPointAt(nt);
    const tangent = this.curve.getTangentAt(nt).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    const pos = outPos ?? new THREE.Vector3();
    pos.copy(center).addScaledVector(right, lateralOffset);

    if (outTangent) {
      outTangent.copy(tangent);
    }
    return { position: pos, tangent, right, center };
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMaterials.push(m);
    return m;
  }

  private createAsphaltTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle road grain
    for (let i = 0; i < 2500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 35 + Math.floor(Math.random() * 25);
      ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Outer shoulder curbs (blue/yellow alternating)
    const stripeCount = 8;
    const stripeH = 512 / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#1d4ed8';
      ctx.fillRect(0, i * stripeH, 24, stripeH);
      ctx.fillRect(488, i * stripeH, 24, stripeH);
    }

    // Dashed lane dividers
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) {
        ctx.fillRect(170, i * 64 + 8, 6, 40);
        ctx.fillRect(336, i * 64 + 8, 6, 40);
      }
    }

    // Center neon racing line
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.fillRect(253, 0, 6, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 36);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.disposableTextures.push(tex);
    return tex;
  }

  private createCheckerTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const size = 32;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(x * size, y * size, size, size);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    this.disposableTextures.push(tex);
    return tex;
  }

  private buildTerrain() {
    // Extended outdoor stadium ground so world never ends in an abrupt rectangle
    const groundGeo = this.trackGeo(new THREE.CircleGeometry(420, 64));
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#133827',
        roughness: 0.92,
        metalness: 0.05,
      })
    );
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.15;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Distant perimeter mountain ring
    const mountainGeo = this.trackGeo(new THREE.ConeGeometry(28, 46, 6));
    const mountainMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e294b',
        roughness: 0.88,
        metalness: 0.08,
      })
    );
    const count = 32;
    const mountains = new THREE.InstancedMesh(mountainGeo, mountainMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const dist = 230 + (i % 3) * 28;
      dummy.position.set(Math.cos(ang) * dist, 18, Math.sin(ang) * dist);
      dummy.rotation.y = ang;
      const scale = 0.8 + (i % 4) * 0.35;
      dummy.scale.set(scale * 1.4, scale, scale * 1.4);
      dummy.updateMatrix();
      mountains.setMatrixAt(i, dummy.matrix);
    }
    mountains.computeBoundingSphere();
    this.group.add(mountains);
  }

  private buildRoadRibbon() {
    const segments = 320;
    const halfW = this.trackWidth / 2;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const pt = this.curve.getPointAt(t % 1);
      const tan = this.curve.getTangentAt(t % 1).normalize();
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

      const leftPt = pt.clone().addScaledVector(right, -halfW);
      const rightPt = pt.clone().addScaledVector(right, halfW);

      positions.push(leftPt.x, leftPt.y, leftPt.z);
      positions.push(rightPt.x, rightPt.y, rightPt.z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, t);
      uvs.push(1, t);

      if (i < segments) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const roadGeo = this.trackGeo(new THREE.BufferGeometry());
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);

    const roadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.createAsphaltTexture(),
        roughness: 0.72,
        metalness: 0.1,
      })
    );
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    // Track side guardrails using InstancedMesh
    const railPostGeo = this.trackGeo(new THREE.BoxGeometry(0.9, 1.3, 2.4));
    const railMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        roughness: 0.45,
        metalness: 0.25,
      })
    );
    const postCount = 160 * 2;
    const rails = new THREE.InstancedMesh(railPostGeo, railMat, postCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;

    for (let i = 0; i < 160; i++) {
      const t = i / 160;
      const pt = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

      for (const side of [-1, 1]) {
        const pos = pt.clone().addScaledVector(right, side * (halfW + 0.7));
        dummy.position.set(pos.x, pos.y + 0.65, pos.z);
        dummy.lookAt(pos.x + tan.x, pos.y + 0.65 + tan.y, pos.z + tan.z);
        dummy.updateMatrix();
        rails.setMatrixAt(idx, dummy.matrix);
        const zone = this.getZoneAt(t);
        if (zone === 'CRAZY_BRIDGE') {
          color.set(i % 2 === 0 ? '#38bdf8' : '#1e3a8a');
        } else if (zone === 'TURBO_ZONE') {
          color.set(i % 2 === 0 ? '#a855f7' : '#38bdf8');
        } else {
          color.set(i % 2 === 0 ? '#facc15' : '#dc2626');
        }
        rails.setColorAt(idx, color);
        idx++;
      }
    }
    rails.instanceMatrix.needsUpdate = true;
    if (rails.instanceColor) rails.instanceColor.needsUpdate = true;
    rails.computeBoundingSphere();
    this.group.add(rails);
  }

  private buildStartFinishGantry() {
    const { position, tangent } = this.sampleTrack(0, 0);
    const gantry = new THREE.Group();
    gantry.position.copy(position);
    gantry.lookAt(position.clone().add(tangent));

    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.6, 0.8, 12, 12));
    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', metalness: 0.6, roughness: 0.3 })
    );
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-this.trackWidth / 2 - 1, 6, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(this.trackWidth / 2 + 1, 6, 0);
    rightPillar.castShadow = true;
    gantry.add(leftPillar, rightPillar);

    // Top banner arch
    const bannerGeo = this.trackGeo(new THREE.BoxGeometry(this.trackWidth + 4, 3.2, 1.4));
    const bannerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.createCheckerTexture(),
        roughness: 0.35,
        metalness: 0.2,
      })
    );
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 11, 0);
    gantry.add(banner);

    // Checkered ground strip slightly raised to prevent z-fighting
    const stripGeo = this.trackGeo(new THREE.PlaneGeometry(this.trackWidth - 1, 3.4));
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.createCheckerTexture(),
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(0, 0.04, 0);
    gantry.add(strip);

    // Neon rim trim on gantry
    const neonGeo = this.trackGeo(new THREE.BoxGeometry(this.trackWidth + 4.4, 0.35, 1.6));
    const neonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 1.5,
      })
    );
    const topNeon = new THREE.Mesh(neonGeo, neonMat);
    topNeon.position.set(0, 12.75, 0);
    gantry.add(topNeon);

    this.group.add(gantry);
  }

  private buildJungleZone() {
    // Giant stylized Gorilla landmark + waterfall cliff overlooking Jungle curve (around t=0.14)
    const gorilla = new THREE.Group();
    const { position } = this.sampleTrack(0.14, 30);
    gorilla.position.set(position.x, 0, position.z);
    gorilla.lookAt(0, 4, 0);

    const cliffGeo = this.trackGeo(new THREE.CylinderGeometry(14, 19, 14, 8));
    const cliffMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9, flatShading: true })
    );
    const cliff = new THREE.Mesh(cliffGeo, cliffMat);
    cliff.position.y = 7;
    gorilla.add(cliff);

    // Waterfall stream
    const waterGeo = this.trackGeo(new THREE.BoxGeometry(6.5, 14.5, 1.2));
    const waterMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.55,
        roughness: 0.15,
        transparent: true,
        opacity: 0.85,
      })
    );
    const waterfall = new THREE.Mesh(waterGeo, waterMat);
    waterfall.position.set(8, 7, 9);
    waterfall.rotation.y = 0.4;
    gorilla.add(waterfall);
    this.waterfallMeshes.push(waterfall);

    // Stylized Gorilla torso, chest, head, arms
    const furMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#3f2e26', roughness: 0.85 }));
    const skinMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#a17c6b', roughness: 0.7 }));
    const torso = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(10, 10, 7)), furMat);
    torso.position.set(0, 18, 0);
    gorilla.add(torso);

    const chest = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(7.2, 6, 1.5)), skinMat);
    chest.position.set(0, 18.5, 3.2);
    gorilla.add(chest);

    const head = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(3.8, 16, 14)), furMat);
    head.position.set(0, 24.8, 0.8);
    gorilla.add(head);

    const face = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.4, 3.2, 1.8)), skinMat);
    face.position.set(0, 24.2, 3.8);
    gorilla.add(face);

    const armGeo = this.trackGeo(new THREE.BoxGeometry(3.2, 9, 3.2));
    const leftArm = new THREE.Mesh(armGeo, furMat);
    leftArm.position.set(-7, 21, 1);
    leftArm.rotation.z = 0.6;
    const rightArm = new THREE.Mesh(armGeo, furMat);
    rightArm.position.set(7, 19, 1);
    rightArm.rotation.z = -0.35;
    gorilla.add(leftArm, rightArm);

    this.group.add(gorilla);

    // Instanced tropical palm trees around Jungle Zone & outer perimeter
    const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.45, 0.75, 9, 7));
    const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 }));
    const frondGeo = this.trackGeo(new THREE.ConeGeometry(4.2, 2.4, 6));
    const frondMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.75 }));

    const treeCount = 65;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, treeCount);
    const dummy = new THREE.Object3D();
    const frondColor = new THREE.Color();

    for (let i = 0; i < treeCount; i++) {
      const t = (i / treeCount) * 0.42; // Concentrated in jungle + approach
      const side = i % 2 === 0 ? 1 : -1;
      const dist = 16 + (i % 5) * 6.5;
      const { position: tp } = this.sampleTrack(t, side * dist);
      const s = 0.85 + (i % 4) * 0.18;

      dummy.position.set(tp.x, tp.y + 4.2 * s, tp.z);
      dummy.rotation.set(0, i * 0.7, (side * 0.08));
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tp.x, tp.y + 8.8 * s, tp.z);
      dummy.scale.set(s * 1.15, s, s * 1.15);
      dummy.updateMatrix();
      fronds.setMatrixAt(i, dummy.matrix);
      frondColor.setHSL(0.34 + (i % 3) * 0.03, 0.72, 0.35 + (i % 4) * 0.04);
      fronds.setColorAt(i, frondColor);
    }
    trunks.computeBoundingSphere();
    fronds.computeBoundingSphere();
    if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
    this.group.add(trunks, fronds);
  }

  private buildCrazyBridgeSupports() {
    // Support pillars under elevated Crazy Bridge (t = 0.23 .. 0.48)
    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(1.4, 1.9, 1, 10));
    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e40af', roughness: 0.45, metalness: 0.4 })
    );
    const count = 14;
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, count);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < count; i++) {
      const t = 0.24 + (i / (count - 1)) * 0.24;
      const { position: p } = this.sampleTrack(t, 0);
      const h = Math.max(1, p.y);
      dummy.position.set(p.x, h / 2 - 0.1, p.z);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      pillars.setMatrixAt(i, dummy.matrix);
    }
    pillars.computeBoundingSphere();
    this.group.add(pillars);
  }

  private buildTurboZoneAndStadium() {
    // Huge Stadium LED Jumbotron near center/turbo view
    const board = new THREE.Group();
    board.position.set(-22, 15, -24);
    board.lookAt(10, 8, 40);

    const frameGeo = this.trackGeo(new THREE.BoxGeometry(34, 18, 2.2));
    const frameMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.25 })
    );
    board.add(new THREE.Mesh(frameGeo, frameMat));

    const screenGeo = this.trackGeo(new THREE.PlaneGeometry(31, 15.5));
    const screenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.jumbotronTexture,
        emissiveMap: this.jumbotronTexture,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.z = 1.18;
    board.add(screen);

    // Support legs
    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.9, 1.2, 16, 8));
    const leftLeg = new THREE.Mesh(legGeo, frameMat);
    leftLeg.position.set(-12, -14, 0);
    const rightLeg = new THREE.Mesh(legGeo, frameMat);
    rightLeg.position.set(12, -14, 0);
    board.add(leftLeg, rightLeg);

    this.group.add(board);

    // Stadium Grandstands & Instanced Spectators along Turbo Zone & Final Chaos Zone
    const standGeo = this.trackGeo(new THREE.BoxGeometry(28, 7, 9));
    const standMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7, metalness: 0.2 })
    );
    const spectatorGeo = this.trackGeo(new THREE.CapsuleGeometry(0.35, 0.7, 4, 6));
    const spectatorMat = this.trackMat(new THREE.MeshStandardMaterial({ roughness: 0.6 }));

    const standPositions = [0.54, 0.64, 0.74, 0.86, 0.95];
    const spectatorsPerStand = 28;
    const spectators = new THREE.InstancedMesh(
      spectatorGeo,
      spectatorMat,
      standPositions.length * spectatorsPerStand
    );
    const dummy = new THREE.Object3D();
    const specColor = new THREE.Color();
    let sIdx = 0;

    standPositions.forEach((t, stIndex) => {
      const { position, tangent } = this.sampleTrack(t, -20);
      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.set(position.x, position.y + 3.2, position.z);
      stand.lookAt(position.x + tangent.z, position.y + 3.2, position.z - tangent.x);
      this.group.add(stand);

      for (let k = 0; k < spectatorsPerStand; k++) {
        const row = Math.floor(k / 14);
        const col = (k % 14) - 6.5;
        const localPos = new THREE.Vector3(col * 1.8, 4.2 + row * 1.4, (row - 0.5) * 2.5);
        localPos.applyEuler(stand.rotation).add(stand.position);
        dummy.position.copy(localPos);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        spectators.setMatrixAt(sIdx, dummy.matrix);
        specColor.setHSL(((stIndex * 7 + k * 13) % 100) / 100, 0.85, 0.58);
        spectators.setColorAt(sIdx, specColor);
        sIdx++;
      }
    });
    spectators.computeBoundingSphere();
    if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
    this.group.add(spectators);
  }

  private buildBoostPads() {
    const padTs = [0.18, 0.34, 0.54, 0.62, 0.70, 0.84];
    const padGeo = this.trackGeo(new THREE.PlaneGeometry(3.2, 5.2));
    padGeo.rotateX(-Math.PI / 2);

    padTs.forEach((t, idx) => {
      const laneOffset = idx % 2 === 0 ? -3.5 : 3.5;
      const { position, tangent } = this.sampleTrack(t, laneOffset);
      const padMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#06b6d4',
          emissive: '#38bdf8',
          emissiveIntensity: 1.4,
          roughness: 0.2,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(position.x, position.y + 0.05, position.z);
      pad.lookAt(position.x + tangent.x, position.y + 0.05 + tangent.y, position.z + tangent.z);
      this.group.add(pad);
      this.boostPadMeshes.push(pad);
      this.boostPads.push({ t, laneOffset, position: position.clone() });
    });
  }

  private buildSkyBlimpAndBalloon() {
    // CRAZY RACE PRO blimp
    const hullGeo = this.trackGeo(new THREE.SphereGeometry(9, 20, 14));
    hullGeo.scale(2.1, 0.85, 0.85);
    const hullMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#4f46e5', roughness: 0.35, metalness: 0.2 })
    );
    const hull = new THREE.Mesh(hullGeo, hullMat);
    this.blimpGroup.add(hull);

    const stripeGeo = this.trackGeo(new THREE.CylinderGeometry(8.1, 8.1, 5, 18, 1, true));
    stripeGeo.rotateZ(Math.PI / 2);
    const stripeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.4, side: THREE.DoubleSide })
    );
    this.blimpGroup.add(new THREE.Mesh(stripeGeo, stripeMat));

    const gondola = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(7, 2.6, 3)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.3 }))
    );
    gondola.position.y = -8.2;
    this.blimpGroup.add(gondola);

    this.blimpGroup.position.set(-18, 48, -32);
    this.group.add(this.blimpGroup);

    // Hot air balloon
    const envGeo = this.trackGeo(new THREE.SphereGeometry(6.5, 16, 14));
    envGeo.scale(0.9, 1.2, 0.9);
    const envMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#9333ea', emissiveIntensity: 0.25, roughness: 0.5 })
    );
    this.balloonGroup.add(new THREE.Mesh(envGeo, envMat));
    const basket = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.4, 2, 2.4)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 }))
    );
    basket.position.y = -10;
    this.balloonGroup.add(basket);
    this.balloonGroup.position.set(55, 42, -55);
    this.group.add(this.balloonGroup);
  }

  public updateJumbotron(title: string, subtitle: string, accentHex = '#facc15') {
    const ctx = this.jumbotronCtx;
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#312e81');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title.slice(0, 26), 256, 108);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(subtitle.slice(0, 32), 256, 174);

    this.jumbotronTexture.needsUpdate = true;
  }

  public update(elapsed: number) {
    // Gentle sky drift for blimp & balloon
    this.blimpGroup.position.x = -15 + Math.sin(elapsed * 0.14) * 28;
    this.blimpGroup.position.z = -30 + Math.cos(elapsed * 0.14) * 16;
    this.blimpGroup.rotation.y = Math.atan2(
      Math.cos(elapsed * 0.14) * 28,
      -Math.sin(elapsed * 0.14) * 16
    );

    this.balloonGroup.position.y = 40 + Math.sin(elapsed * 0.7) * 2.5;
    this.balloonGroup.rotation.y = elapsed * 0.12;

    // Pulse boost pads
    const glow = 1.0 + Math.sin(elapsed * 6) * 0.45;
    for (const pad of this.boostPadMeshes) {
      (pad.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
    }

    // Waterfall shimmer
    for (const wf of this.waterfallMeshes) {
      (wf.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.45 + Math.sin(elapsed * 8) * 0.15;
    }
  }

  public dispose() {
    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
  }
}
