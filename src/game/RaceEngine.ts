import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraMode,
  GameConfig,
  RacerConfig,
  RacerLiveState,
  RacePhase,
  RaceTickerEvent,
  SkillType,
  TrackZoneId,
} from '../types';
import { AudioManager } from './AudioManager';
import { BananaAttack } from './BananaAttack';
import { CameraController } from './CameraController';
import { CollisionEngine, SimRacerPhysics } from './CollisionEngine';
import { PowerUpEngine } from './PowerUpEngine';
import { RacerMeshFactory, RacerVisual } from './RacerController';
import { RankingEngine } from './RankingEngine';
import { RocketAttack } from './RocketAttack';
import { Top5Nameplates } from './Top5Nameplates';
import { TrackEngine } from './TrackEngine';

export interface RaceSnapshot {
  phase: RacePhase;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  elapsedRaceMs: number;
  currentLap: number;
  totalLaps: number;
  activeZone: TrackZoneId;
  standings: RacerLiveState[];
  isPaused: boolean;
}

interface InternalRacer extends SimRacerPhysics {
  config: RacerConfig;
  visual: RacerVisual;
  baseSpeedFactor: number;
  paceWaveSeed: number;
  skillCooldownUntil: number;
  spinAngle: number;
  prevT: number;
  finishTimeMs: number | null;
  activeSkill: RacerLiveState['activeSkill'];
  previousRank: number;
  rank: number;
  rankDelta: number;
}

export interface RaceEngineCallbacks {
  onSnapshot: (snapshot: RaceSnapshot) => void;
  onTickerEvent: (ev: RaceTickerEvent) => void;
  onRaceFinished: (standings: RacerLiveState[], elapsedMs: number) => void;
}

// Pre-allocated math helpers (zero GC inside render loop)
const _samplePos = new THREE.Vector3();
const _sampleTan = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _bananaStart = new THREE.Vector3();
const _bananaTarget = new THREE.Vector3();
const _leaderPos = new THREE.Vector3();
const _followPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class RaceEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private resizeObserver: ResizeObserver;

  private track: TrackEngine;
  private meshFactory: RacerMeshFactory;
  private bananaAttack: BananaAttack;
  private rocketAttack: RocketAttack;
  private powerUpEngine: PowerUpEngine;
  private top5Nameplates: Top5Nameplates;
  private collisionEngine = new CollisionEngine();
  private rankingEngine = new RankingEngine();
  private cameraController = new CameraController();
  public readonly audio = new AudioManager();
  private nextLeaderRocketAt = 0;
  private top5Slots: { rank: number; racerId: string; participantName: string; worldPos: THREE.Vector3 }[] = [];

  private racers: InternalRacer[] = [];
  private racerConfigs: RacerConfig[];
  private gameConfig: GameConfig;
  private callbacks: RaceEngineCallbacks;

  private phase: RacePhase = 'INTRO';
  private countdownTimer = 0;
  private lastCountdownSpoken = 4;
  private raceElapsedMs = 0;
  private lastSnapshotEmitMs = 0;
  private isPaused = false;
  private disposed = false;

  private frameId = 0;
  private clock = new THREE.Clock();
  private totalSimTime = 0;

  private keyLight!: THREE.DirectionalLight;
  private sparkMesh!: THREE.InstancedMesh;
  private sparkPositions: THREE.Vector3[] = [];
  private sparkVelocities: THREE.Vector3[] = [];
  private sparkLife: number[] = [];
  private sparkDummy = new THREE.Object3D();

  constructor(
    private readonly container: HTMLElement,
    racers: RacerConfig[],
    config: GameConfig,
    callbacks: RaceEngineCallbacks
  ) {
    this.racerConfigs = racers;
    this.gameConfig = config;
    this.callbacks = callbacks;
    this.audio.setEnabled(config.soundEnabled);

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && config.graphicsQuality !== 'ECO',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyQualitySettings(config.graphicsQuality);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    this.renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b1536');
    this.scene.fog = new THREE.FogExp2('#0b1536', 0.0024);

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.5, 650);
    this.camera.position.set(0, 18, 122);

    // Procedural Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.setupLighting();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.track = new TrackEngine(maxAniso);
    this.scene.add(this.track.group);

    this.meshFactory = new RacerMeshFactory(maxAniso);
    this.bananaAttack = new BananaAttack(36);
    this.scene.add(this.bananaAttack.group);

    this.rocketAttack = new RocketAttack(18);
    this.scene.add(this.rocketAttack.group);

    this.powerUpEngine = new PowerUpEngine(this.track, maxAniso);
    this.scene.add(this.powerUpEngine.group);

    this.top5Nameplates = new Top5Nameplates(maxAniso);
    this.scene.add(this.top5Nameplates.group);

    this.setupSparksPool();
    this.rebuildRacers(racers, config.racerCount);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.emitSnapshot(true);
    this.clock.start();
    this.tick();
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight('#7dd3fc', '#1e293b', 0.95);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight('#fff7ed', 2.2);
    this.keyLight.position.set(85, 130, 75);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 140;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 350;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight('#6366f1', 0.85);
    rim.position.set(-90, 50, -95);
    this.scene.add(rim);
  }

  private setupSparksPool() {
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const mat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const count = 60;
    this.sparkMesh = new THREE.InstancedMesh(geo, mat, count);
    this.sparkMesh.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.sparkPositions.push(new THREE.Vector3(0, -100, 0));
      this.sparkVelocities.push(new THREE.Vector3());
      this.sparkLife.push(0);
      this.sparkDummy.position.set(0, -100, 0);
      this.sparkDummy.scale.setScalar(0);
      this.sparkDummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
    }
    this.scene.add(this.sparkMesh);
  }

  private spawnSparks(pos: THREE.Vector3, count = 8) {
    let spawned = 0;
    for (let i = 0; i < this.sparkLife.length && spawned < count; i++) {
      if (this.sparkLife[i] <= 0) {
        this.sparkLife[i] = 0.45 + Math.random() * 0.25;
        this.sparkPositions[i].copy(pos).add(new THREE.Vector3(0, 0.7, 0));
        this.sparkVelocities[i].set(
          (Math.random() - 0.5) * 14,
          4 + Math.random() * 7,
          (Math.random() - 0.5) * 14
        );
        spawned++;
      }
    }
  }

  public applyQualitySettings(quality: GameConfig['graphicsQuality']) {
    const maxDpr = quality === 'HIGH' ? 2 : quality === 'BALANCED' ? 1.5 : 1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality !== 'ECO';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public updateConfig(racers: RacerConfig[], config: GameConfig) {
    const countChanged =
      racers.length !== this.racerConfigs.length ||
      config.racerCount !== this.gameConfig.racerCount ||
      config.laps !== this.gameConfig.laps;
    const rosterChanged =
      countChanged ||
      racers.some(
        (r, i) =>
          r.racerId !== this.racerConfigs[i]?.racerId ||
          r.participantName !== this.racerConfigs[i]?.participantName ||
          r.animal !== this.racerConfigs[i]?.animal ||
          r.vehicle !== this.racerConfigs[i]?.vehicle ||
          r.primaryColor !== this.racerConfigs[i]?.primaryColor
      );
    this.racerConfigs = racers;
    this.gameConfig = config;
    this.audio.setEnabled(config.soundEnabled);
    this.applyQualitySettings(config.graphicsQuality);
    if (rosterChanged && this.phase === 'INTRO') {
      this.rebuildRacers(racers, config.racerCount);
    }
  }

  public rebuildRacers(configs: RacerConfig[], count: number) {
    for (const r of this.racers) {
      this.scene.remove(r.visual.root);
    }
    this.racers = [];

    const activeList = configs.slice(0, Math.min(configs.length, count));
    const cols = 5;

    activeList.forEach((cfg, idx) => {
      const visual = this.meshFactory.createRacerVisual(cfg);
      this.scene.add(visual.root);

      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const laneOffset = (col - 2) * 2.8;
      // Staggered starting grid right behind start/finish line
      const startT = (1 - (0.008 + row * 0.0068)) % 1;

      const { position, tangent } = this.track.sampleTrack(startT, laneOffset);
      visual.root.position.copy(position);
      visual.root.lookAt(position.clone().add(tangent));

      this.racers.push({
        racerId: cfg.racerId,
        config: cfg,
        visual,
        lap: 1,
        splineT: startT,
        prevT: startT,
        laneOffset,
        targetLaneOffset: laneOffset,
        worldPos: position.clone(),
        speed: 0,
        baseSpeedFactor: 0.94 + Math.random() * 0.12,
        paceWaveSeed: Math.random() * Math.PI * 2,
        stunnedUntil: 0,
        shieldUntil: 0,
        nitroUntil: 0,
        skillCooldownUntil: 0,
        spinAngle: 0,
        finished: false,
        finishTimeMs: null,
        activeSkill: null,
        previousRank: idx + 1,
        rank: idx + 1,
        rankDelta: 0,
      });
    });

    this.rankingEngine.reset();
    this.emitSnapshot(true);
  }

  public getMinimapPoints() {
    return this.track.minimapPoints;
  }

  public setCameraMode(mode: CameraMode, racerId?: string | null) {
    this.cameraController.setMode(mode, racerId);
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    this.emitSnapshot(true);
  }

  public startCountdownAndRace() {
    this.resetToGrid();
    this.phase = 'COUNTDOWN';
    this.countdownTimer = 3.2;
    this.lastCountdownSpoken = 4;
    this.isPaused = false;
    const count = this.racers.length;
    this.track.updateJumbotron('CHUẨN BỊ XUẤT PHÁT!', `${count} TAY ĐUA SẴN SÀNG`, '#38bdf8');
    this.emitTicker('SYSTEM', '🚦', `${count} tay đua vào vị trí xuất phát! Đếm ngược bắt đầu!`);
    this.emitSnapshot(true);
  }

  public startLiveImmediately() {
    this.resetToGrid();
    this.phase = 'LIVE_RACE';
    this.isPaused = false;
    const count = this.racers.length;
    this.audio.playCountdownBeep(true);
    this.track.updateJumbotron('GO! CUỘC ĐUA BẮT ĐẦU!', 'CRAZY RACE PRO LIVE', '#facc15');
    this.emitTicker('SYSTEM', '🏁', `XUẤT PHÁT! ${count} tay đua bứt tốc vào Jungle Zone!`);
    this.emitSnapshot(true);
  }

  public resetToGrid() {
    this.phase = 'INTRO';
    this.raceElapsedMs = 0;
    this.isPaused = false;
    this.nextLeaderRocketAt = 0;
    this.bananaAttack.resetAll();
    this.rocketAttack.resetAll();
    this.powerUpEngine.resetAll();
    this.collisionEngine.reset();
    this.rankingEngine.reset();
    this.rebuildRacers(this.racerConfigs, this.gameConfig.racerCount);
    this.track.updateJumbotron('CRAZY RACE PRO', `${this.racers.length} TAY ĐUA TRANH TÀI!`, '#facc15');
    this.emitSnapshot(true);
  }

  public triggerManualSkill(skill: 'BANANA' | 'NITRO' | 'LIGHTNING' | 'ROCKET') {
    if (this.phase !== 'LIVE_RACE' && this.phase !== 'FINAL_LAP') return;
    const nowMs = performance.now();
    const candidates = this.racers.filter((r) => !r.finished);
    if (candidates.length < 3) return;

    if (skill === 'NITRO') {
      const target = candidates[Math.floor(Math.random() * Math.min(10, candidates.length))];
      target.nitroUntil = nowMs + 2800;
      target.activeSkill = 'NITRO';
      this.audio.playNitro();
      this.emitTicker('NITRO', '⚡', `${target.racerId} kích hoạt Nitro bứt phá ngoạn mục!`, target.racerId);
    } else if (skill === 'BANANA') {
      const thrower = candidates[0];
      const aheadT = (thrower.splineT + 0.015) % 1;
      const lane = (Math.random() - 0.5) * 8;
      const { position: landPos } = this.track.sampleTrack(aheadT, lane, _bananaTarget);
      _bananaStart.copy(thrower.worldPos).setY(thrower.worldPos.y + 1.1);
      this.bananaAttack.spawnBanana(thrower.racerId, _bananaStart, landPos, aheadT, lane, nowMs);
      this.emitTicker('BANANA', '🍌', `${thrower.racerId} tung vỏ chuối chiến thuật ra đường đua!`, thrower.racerId);
    } else if (skill === 'LIGHTNING') {
      const leader = candidates.find((r) => r.rank === 1) ?? candidates[0];
      this.powerUpEngine.spawnLightningStrike(leader.worldPos, nowMs);
      this.audio.playLightning();
      for (const r of candidates.slice(0, 5)) {
        if (nowMs > r.shieldUntil) {
          r.stunnedUntil = Math.max(r.stunnedUntil, nowMs + 1100);
          r.activeSkill = 'LIGHTNING';
        }
      }
      this.emitTicker('LIGHTNING', '🌩️', `Sét đánh trúng nhóm dẫn đầu gần ${leader.racerId}!`, leader.racerId);
    } else if (skill === 'ROCKET') {
      const leader = candidates.find((r) => r.rank === 1) ?? candidates[0];
      const chasers = candidates.filter((r) => r.racerId !== leader.racerId && r.rank >= 2 && r.rank <= 8);
      const shooter = chasers[Math.floor(Math.random() * Math.max(1, chasers.length))] ?? candidates[1];
      if (shooter && leader) {
        this.launchRocketAtLeader(shooter, leader, nowMs);
      }
    }
  }

  private launchRocketAtLeader(shooter: InternalRacer, leader: InternalRacer, nowMs: number) {
    if (this.rocketAttack.spawnRocket(shooter.racerId, leader.racerId, shooter.worldPos, nowMs)) {
      this.audio.playRocketLaunch();
      this.emitTicker(
        'ROCKET',
        '🚀',
        `${shooter.racerId} (${shooter.config.displayName}) bắn tên lửa truy kích người dẫn đầu ${leader.racerId}!`,
        shooter.racerId,
        leader.racerId
      );
    }
  }

  private emitTicker(type: RaceTickerEvent['type'], icon: string, message: string, racerId?: string, targetRacerId?: string) {
    this.callbacks.onTickerEvent({
      id: `tk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      type,
      icon,
      message,
      racerId,
      targetRacerId,
    });
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth);
    const height = Math.max(240, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (sync && state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.totalSimTime += dt;
    const nowMs = performance.now();

    if (!this.isPaused) {
      this.stepSimulation(dt, nowMs);
    }

    this.track.update(this.totalSimTime);
    this.updateSparks(dt);
    this.updateTop5Nameplates();
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepSimulation(dt: number, nowMs: number) {
    if (this.phase === 'COUNTDOWN') {
      this.countdownTimer -= dt;
      const ceilVal = Math.max(0, Math.ceil(this.countdownTimer));
      if (ceilVal < this.lastCountdownSpoken && ceilVal >= 1 && ceilVal <= 3) {
        this.lastCountdownSpoken = ceilVal;
        this.audio.playCountdownBeep(false);
        this.emitSnapshot(true);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'LIVE_RACE';
        this.audio.playCountdownBeep(true);
        this.track.updateJumbotron('GO! BỨT TỐC!', `${this.racers.length} TAY ĐUA KHAI MẠC`, '#22c55e');
        this.emitTicker('SYSTEM', '🏁', '3 - 2 - 1 - GO! Cuộc đua chính thức bắt đầu!');
        this.emitSnapshot(true);
      }
      return;
    }

    if (this.phase !== 'LIVE_RACE' && this.phase !== 'FINAL_LAP') {
      return;
    }

    this.raceElapsedMs += dt * 1000;
    this.bananaAttack.update(dt, nowMs);
    this.rocketAttack.update(
      dt,
      nowMs,
      (targetId) => {
        const found = this.racers.find((rc) => rc.racerId === targetId && !rc.finished);
        return found ? found.worldPos : null;
      },
      (shooterId, targetId, hitPos) => {
        const target = this.racers.find((rc) => rc.racerId === targetId);
        if (!target || target.finished) return;
        this.spawnSparks(hitPos, 14);
        this.audio.playRocketImpact();
        if (nowMs < target.shieldUntil) {
          this.emitTicker(
            'SHIELD',
            '🛡️',
            `${target.racerId} dùng Khiên Vàng chặn đứng tên lửa của ${shooterId}!`,
            target.racerId
          );
        } else {
          target.stunnedUntil = Math.max(target.stunnedUntil, nowMs + 2200);
          target.activeSkill = 'ROCKET';
          this.emitTicker(
            'ROCKET',
            '💥',
            `${target.racerId} trúng tên lửa từ ${shooterId} và bị choáng quay vòng!`,
            target.racerId,
            shooterId
          );
        }
      }
    );
    this.powerUpEngine.update(dt, this.totalSimTime, nowMs);

    // Chasers periodically launch rockets at the current #1 leader
    if (this.gameConfig.enablePowerUps && this.raceElapsedMs > 4500 && nowMs > this.nextLeaderRocketAt) {
      this.nextLeaderRocketAt = nowMs + 6800 + Math.random() * 4500;
      const leader = this.racers.find((rc) => rc.rank === 1 && !rc.finished);
      const chasers = this.racers.filter(
        (rc) => !rc.finished && rc.rank >= 2 && rc.rank <= 10
      );
      if (leader && chasers.length > 0) {
        const shooter = chasers[Math.floor(Math.random() * chasers.length)];
        this.launchRocketAtLeader(shooter, leader, nowMs);
      }
    }

    const totalLaps = Math.max(1, this.gameConfig.laps);
    // Calculate spline velocity so total race takes ~targetDurationSec
    const avgSplineRate = totalLaps / Math.max(20, this.gameConfig.targetDurationSec);
    const baseRate = avgSplineRate * this.gameConfig.baseSpeed;

    let finishedCount = 0;

    for (const r of this.racers) {
      if (r.finished) {
        finishedCount++;
        // Gently coast after finish line
        r.visual.nitroFlames[0].visible = false;
        r.visual.nitroFlames[1].visible = false;
        r.visual.shieldMesh.visible = false;
        r.visual.stunHalo.visible = false;
        continue;
      }

      // Dynamic rubber-banding + wave pace so pack stays exciting & overtakes happen constantly
      const wave = Math.sin(this.totalSimTime * 0.9 + r.paceWaveSeed) * 0.14;
      const rubberBand = (r.rank - 25) * 0.0032; // slight catch-up for back markers
      let speedMult = r.baseSpeedFactor + wave + rubberBand;

      // Boost pad detection
      for (const pad of this.track.boostPads) {
        if (Math.abs(r.splineT - pad.t) < 0.012 && Math.abs(r.laneOffset - pad.laneOffset) < 2.2) {
          if (nowMs > r.nitroUntil) {
            r.nitroUntil = nowMs + 1400;
            r.activeSkill = 'NITRO';
          }
        }
      }

      // Active skills modifiers
      const hasNitro = nowMs < r.nitroUntil;
      const isStunned = nowMs < r.stunnedUntil;
      const hasShield = nowMs < r.shieldUntil;

      if (hasNitro) speedMult *= 1.38;
      if (isStunned) {
        speedMult *= 0.42;
        r.spinAngle += dt * 14;
      } else {
        r.spinAngle = THREE.MathUtils.damp(r.spinAngle, 0, 10, dt);
      }

      if (!hasNitro && !isStunned && !hasShield) {
        r.activeSkill = null;
      }

      // Advance spline progress
      const deltaT = baseRate * speedMult * dt;
      r.prevT = r.splineT;
      r.splineT += deltaT;

      // Check lap completion (avoid false wrap from starting grid negative offset on lap 1)
      if (r.splineT >= 1.0) {
        r.splineT -= 1.0;
        if (r.prevT > 0.7 && r.prevT < 1.0 && this.raceElapsedMs > 4000) {
          r.lap += 1;
          if (r.lap === totalLaps && this.phase !== 'FINAL_LAP') {
            this.phase = 'FINAL_LAP';
            this.audio.playFinalLap();
            this.track.updateJumbotron('FINAL LAP!', `${r.racerId} DẪN ĐẦU VÒNG CUỐI!`, '#ef4444');
            this.emitTicker('SYSTEM', '🔥', `FINAL LAP! ${r.racerId} bước vào vòng đua cuối cùng!`);
          }
          if (r.lap > totalLaps) {
            r.finished = true;
            r.lap = totalLaps;
            r.splineT = 1.0;
            r.finishTimeMs = this.raceElapsedMs;
          }
        }
      }

      // Smooth lane weaving
      if (Math.random() < dt * 0.45) {
        r.targetLaneOffset = (Math.random() - 0.5) * 12.2;
      }
      r.laneOffset = THREE.MathUtils.damp(r.laneOffset, r.targetLaneOffset, 3.2, dt);

      // Update world position & orientation on track
      this.track.sampleTrack(r.splineT % 1, r.laneOffset, _samplePos, _sampleTan);
      r.worldPos.copy(_samplePos);
      r.speed = speedMult * 120;

      r.visual.root.position.copy(_samplePos);
      _lookTarget.copy(_samplePos).add(_sampleTan);
      r.visual.root.lookAt(_lookTarget);

      // Visual steering, wheel rotation, spin-out, nitro flames & shield
      const steer = THREE.MathUtils.clamp((r.targetLaneOffset - r.laneOffset) * 0.08, -0.35, 0.35);
      r.visual.bodyGroup.rotation.y = r.spinAngle + steer * 0.25;
      r.visual.bodyGroup.rotation.z = -steer * 0.16;

      for (const w of r.visual.wheels) {
        w.rotation.x += dt * 16 * speedMult;
      }
      for (const fw of r.visual.frontWheels) {
        fw.rotation.y = steer;
      }

      r.visual.nitroFlames[0].visible = hasNitro;
      r.visual.nitroFlames[1].visible = hasNitro;
      if (hasNitro) {
        const flicker = 0.8 + Math.sin(this.totalSimTime * 40 + r.paceWaveSeed) * 0.25;
        r.visual.nitroFlames[0].scale.set(1, 1, flicker);
        r.visual.nitroFlames[1].scale.set(1, 1, flicker);
      }
      r.visual.shieldMesh.visible = hasShield;
      if (hasShield) {
        r.visual.shieldMesh.rotation.y += dt * 2.5;
      }
      r.visual.stunHalo.visible = isStunned;
      if (isStunned) {
        r.visual.stunHalo.rotation.y += dt * 7.5;
      }

      // Power-ups & hazards interactions
      if (this.gameConfig.enablePowerUps && !r.finished) {
        // Mystery crate pickup
        const crateSkill = this.powerUpEngine.checkCratePickup(r.worldPos, nowMs);
        if (crateSkill) {
          this.applySkillToRacer(r, crateSkill, nowMs);
        }

        // Ambient probabilistic Banana / Nitro triggers based on Admin config
        if (nowMs > r.skillCooldownUntil) {
          if (Math.random() < (this.gameConfig.bananaFrequency / 100) * dt * 0.045) {
            this.applySkillToRacer(r, 'BANANA', nowMs);
            r.skillCooldownUntil = nowMs + 7000;
          } else if (Math.random() < (this.gameConfig.nitroFrequency / 100) * dt * 0.055) {
            this.applySkillToRacer(r, 'NITRO', nowMs);
            r.skillCooldownUntil = nowMs + 6500;
          }
        }

        // Banana collision
        const bananaHit = this.bananaAttack.checkHit(r.racerId, r.worldPos);
        if (bananaHit) {
          if (hasShield) {
            this.emitTicker('SHIELD', '🛡️', `${r.racerId} dùng Khiên Vàng chặn vỏ chuối của ${bananaHit.throwerId}!`, r.racerId);
          } else {
            r.stunnedUntil = nowMs + 1650;
            r.activeSkill = 'BANANA';
            this.spawnSparks(r.worldPos, 10);
            if (r.rank <= 15) this.audio.playBananaSlip();
            this.emitTicker('BANANA', '💫', `${r.racerId} cán vỏ chuối của ${bananaHit.throwerId} và trượt ngã!`, r.racerId);
          }
        }

        // Tornado collision
        if (nowMs > r.stunnedUntil && this.powerUpEngine.checkTornadoHit(r.worldPos)) {
          if (!hasShield) {
            r.stunnedUntil = nowMs + 1500;
            r.activeSkill = 'TORNADO';
            this.spawnSparks(r.worldPos, 8);
            this.emitTicker('TORNADO', '🌪️', `${r.racerId} bị lốc xoáy cuốn mất kiểm soát!`, r.racerId);
          }
        }
      }
    }

    // Collisions between racers
    if (this.gameConfig.enableCollision) {
      this.collisionEngine.resolveCollisions(this.racers, nowMs, (aId, bId, pos) => {
        this.spawnSparks(pos, 6);
        if (Math.random() < 0.25) {
          this.emitTicker('COLLISION', '💥', `${aId} và ${bId} va chạm nảy lửa trên đường đua!`, aId, bId);
        }
      });
    }

    // Update rankings every ~160ms for React leaderboard smoothness without overhead
    if (nowMs - this.lastSnapshotEmitMs >= 160) {
      this.lastSnapshotEmitMs = nowMs;
      this.emitSnapshot(false);
    }

    // End race once top group finishes cleanly (supports both 50-racer heats and small remaining rosters)
    const leaderFinished = this.racers.some((r) => r.finished);
    const minNeededToFinish = Math.min(5, this.racers.length);
    if (
      finishedCount >= Math.min(12, this.racers.length) ||
      (leaderFinished && this.raceElapsedMs > 8000 && finishedCount >= minNeededToFinish)
    ) {
      this.finishRace();
    }
  }

  private applySkillToRacer(r: InternalRacer, skill: SkillType, nowMs: number) {
    if (skill === 'NITRO') {
      r.nitroUntil = nowMs + 2400;
      r.activeSkill = 'NITRO';
      if (r.rank <= 8) this.audio.playNitro();
      if (r.rank <= 16) {
        this.emitTicker('NITRO', '⚡', `${r.racerId} kích hoạt Nitro!`, r.racerId);
      }
    } else if (skill === 'SHIELD') {
      r.shieldUntil = nowMs + 4800;
      r.activeSkill = 'SHIELD';
      if (r.rank <= 8) this.audio.playShield();
      if (r.rank <= 16) {
        this.emitTicker('SHIELD', '🛡️', `${r.racerId} bật Khiên Vàng bảo vệ!`, r.racerId);
      }
    } else if (skill === 'BANANA') {
      const targetT = (r.splineT + (Math.random() < 0.5 ? 0.012 : -0.012) + 1) % 1;
      const lane = THREE.MathUtils.clamp(r.laneOffset + (Math.random() - 0.5) * 4, -6, 6);
      const { position: landPos } = this.track.sampleTrack(targetT, lane, _bananaTarget);
      _bananaStart.copy(r.worldPos).setY(r.worldPos.y + 1.1);
      if (this.bananaAttack.spawnBanana(r.racerId, _bananaStart, landPos, targetT, lane, nowMs)) {
        if (r.rank <= 18) {
          this.emitTicker('BANANA', '🍌', `${r.racerId} ném vỏ chuối ra đường đua!`, r.racerId);
        }
      }
    } else if (skill === 'LIGHTNING') {
      this.powerUpEngine.spawnLightningStrike(r.worldPos, nowMs);
      if (r.rank <= 12) this.audio.playLightning();
      for (const other of this.racers) {
        if (other.racerId === r.racerId || other.finished) continue;
        if (other.worldPos.distanceToSquared(r.worldPos) < 120 && nowMs > other.shieldUntil) {
          other.stunnedUntil = Math.max(other.stunnedUntil, nowMs + 1100);
          other.activeSkill = 'LIGHTNING';
        }
      }
      if (r.rank <= 18) {
        this.emitTicker('LIGHTNING', '🌩️', `${r.racerId} phóng Sét làm chậm các đối thủ xung quanh!`, r.racerId);
      }
    } else if (skill === 'ROCKET') {
      const leader = this.racers.find((rc) => rc.rank === 1 && !rc.finished);
      if (leader && leader.racerId !== r.racerId) {
        this.launchRocketAtLeader(r, leader, nowMs);
      }
    }
  }

  private finishRace() {
    this.phase = 'FINISH';
    // Lock finishTimeMs for any remaining racers ordered by current progress
    let extraMs = 250;
    const sorted = this.buildLiveStates();
    for (const st of sorted) {
      const internal = this.racers.find((r) => r.racerId === st.racerId);
      if (internal && !internal.finished) {
        internal.finished = true;
        internal.finishTimeMs = this.raceElapsedMs + extraMs;
        extraMs += 180;
      }
    }
    const finalStandings = this.buildLiveStates();
    const champion = finalStandings[0];
    this.audio.playVictoryFanfare();
    this.track.updateJumbotron(
      'CHAMPION!',
      champion ? `${champion.racerId} - ${champion.displayName}` : 'RACE COMPLETED',
      '#facc15'
    );
    this.emitTicker(
      'FINISH',
      '🏆',
      `CUỘC ĐUA KẾT THÚC! Nhà vô địch: ${champion?.racerId} - ${champion?.displayName} (${champion?.participantName})!`
    );
    this.emitSnapshot(true);
    this.callbacks.onRaceFinished(finalStandings, this.raceElapsedMs);
  }

  private buildLiveStates(): RacerLiveState[] {
    const raw: RacerLiveState[] = this.racers.map((r) => ({
      racerId: r.racerId,
      displayName: r.config.displayName,
      participantName: r.config.participantName,
      animal: r.config.animal,
      vehicle: r.config.vehicle,
      primaryColor: r.config.primaryColor,
      rank: r.rank,
      previousRank: r.previousRank,
      rankDelta: r.rankDelta,
      lap: r.lap,
      splineT: r.splineT,
      totalProgress: 0,
      progressPercent: 0,
      speed: Math.round(r.speed),
      worldX: r.worldPos.x,
      worldY: r.worldPos.y,
      worldZ: r.worldPos.z,
      laneOffset: r.laneOffset,
      activeSkill: r.activeSkill,
      stunnedUntil: r.stunnedUntil,
      shieldUntil: r.shieldUntil,
      nitroUntil: r.nitroUntil,
      finished: r.finished,
      finishTimeMs: r.finishTimeMs,
    }));

    const ranked = this.rankingEngine.updateRankings(
      raw,
      Math.max(1, this.gameConfig.laps),
      performance.now(),
      (ev) => this.callbacks.onTickerEvent(ev)
    );

    // Sync rank back onto internal racers for rubber-banding & camera tracking
    for (const s of ranked) {
      const internal = this.racers.find((r) => r.racerId === s.racerId);
      if (internal) {
        internal.previousRank = s.previousRank;
        internal.rank = s.rank;
        internal.rankDelta = s.rankDelta;
      }
    }
    return ranked;
  }

  private emitSnapshot(force: boolean) {
    if (!force && this.disposed) return;
    const standings = this.buildLiveStates();
    const leader = standings[0];
    const currentLap = leader ? Math.min(this.gameConfig.laps, leader.lap) : 1;
    const activeZone = leader ? this.track.getZoneAt(leader.splineT) : 'JUNGLE_ZONE';

    this.callbacks.onSnapshot({
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      elapsedRaceMs: this.raceElapsedMs,
      currentLap,
      totalLaps: this.gameConfig.laps,
      activeZone,
      standings,
      isPaused: this.isPaused,
    });
  }

  private updateSparks(dt: number) {
    let any = false;
    for (let i = 0; i < this.sparkLife.length; i++) {
      if (this.sparkLife[i] > 0) {
        any = true;
        this.sparkLife[i] -= dt;
        this.sparkVelocities[i].y -= 20 * dt;
        this.sparkPositions[i].addScaledVector(this.sparkVelocities[i], dt);
        this.sparkDummy.position.copy(this.sparkPositions[i]);
        const s = Math.max(0, this.sparkLife[i] * 2);
        this.sparkDummy.scale.setScalar(s);
        this.sparkDummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
      } else if (this.sparkDummy.scale.x !== 0) {
        this.sparkDummy.position.set(0, -100, 0);
        this.sparkDummy.scale.setScalar(0);
        this.sparkDummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.sparkDummy.matrix);
      }
    }
    if (any) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCamera(dt: number) {
    const leader = this.racers.find((r) => r.rank === 1) ?? this.racers[0];
    if (!leader) return;
    _leaderPos.copy(leader.worldPos);
    const leaderHasNitro = performance.now() < leader.nitroUntil;

    let followTarget: InternalRacer | undefined;
    if (this.cameraController.followRacerId) {
      followTarget = this.racers.find((r) => r.racerId === this.cameraController.followRacerId);
    }
    if (followTarget) {
      _followPos.copy(followTarget.worldPos);
    }

    this.cameraController.update(
      this.camera,
      dt,
      this.totalSimTime,
      this.phase,
      this.track,
      _leaderPos,
      leader.splineT,
      leaderHasNitro,
      followTarget ? _followPos : null,
      followTarget ? followTarget.splineT : leader.splineT
    );
  }

  private updateTop5Nameplates() {
    this.top5Slots.length = 0;
    for (let rank = 1; rank <= 5; rank++) {
      const r = this.racers.find((rc) => rc.rank === rank);
      if (r) {
        this.top5Slots.push({
          rank: r.rank,
          racerId: r.racerId,
          participantName: r.config.participantName,
          worldPos: r.worldPos,
        });
      }
    }
    const show = this.phase !== 'FINISH';
    this.top5Nameplates.update(this.top5Slots, show);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.track.dispose();
    this.meshFactory.dispose();
    this.bananaAttack.dispose();
    this.rocketAttack.dispose();
    this.powerUpEngine.dispose();
    this.top5Nameplates.dispose();
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
