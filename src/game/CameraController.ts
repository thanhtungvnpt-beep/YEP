import * as THREE from 'three';
import type { CameraMode, RacePhase } from '../types';
import type { TrackEngine } from './TrackEngine';

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _curLook = new THREE.Vector3(0, 2, 0);
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();

export class CameraController {
  public mode: CameraMode = 'BROADCAST';
  public followRacerId: string | null = null;
  private broadcastCycle = 0;
  private lastCycleSwitch = 0;

  public setMode(mode: CameraMode, racerId?: string | null) {
    this.mode = mode;
    if (racerId !== undefined) {
      this.followRacerId = racerId;
    }
  }

  public update(
    camera: THREE.PerspectiveCamera,
    dt: number,
    elapsed: number,
    phase: RacePhase,
    track: TrackEngine,
    leaderPos: THREE.Vector3,
    leaderSplineT: number,
    leaderHasNitro: boolean,
    followPos: THREE.Vector3 | null,
    followSplineT: number
  ) {
    let targetFov = 54;

    if (phase === 'INTRO') {
      // Sweeping stadium showcase angle over starting grid
      const angle = elapsed * 0.25;
      _desiredPos.set(Math.sin(angle) * 32, 16 + Math.sin(elapsed * 0.4) * 2, 62 + Math.cos(angle) * 18);
      _desiredLook.set(0, 3, 88);
      targetFov = 50;
    } else if (phase === 'COUNTDOWN') {
      // Dramatic low hero angle in front of starting grid looking back at the 50 karts
      _desiredPos.set(-14, 7.5, 108);
      _desiredLook.set(2, 2.5, 80);
      targetFov = 52;
    } else if (phase === 'FINISH') {
      // Hero podium/finish gantry orbit
      const orbit = elapsed * 0.35;
      _desiredPos.set(Math.sin(orbit) * 28, 12, 88 + Math.cos(orbit) * 20);
      _desiredLook.set(0, 3, 88);
      targetFov = 50;
    } else if (this.mode === 'PACK_AERIAL') {
      _desiredPos.set(leaderPos.x * 0.45, 76, leaderPos.z * 0.45 + 32);
      _desiredLook.copy(leaderPos);
      targetFov = 56;
    } else if (this.mode === 'FOLLOW_RACER' && followPos) {
      track.sampleTrack(followSplineT, 0, undefined, _tan);
      _desiredPos.copy(followPos).addScaledVector(_tan, -10.5);
      _desiredPos.y += 5.2;
      _desiredLook.copy(followPos).addScaledVector(_tan, 12);
      _desiredLook.y += 1.4;
      targetFov = leaderHasNitro ? 62 : 55;
    } else if (this.mode === 'LEADER' || phase === 'FINAL_LAP') {
      track.sampleTrack(leaderSplineT, 0, undefined, _tan);
      _right.set(-_tan.z, 0, _tan.x).normalize();
      _desiredPos.copy(leaderPos).addScaledVector(_tan, -13).addScaledVector(_right, 4.5);
      _desiredPos.y += 6.2;
      _desiredLook.copy(leaderPos).addScaledVector(_tan, 14);
      _desiredLook.y += 1.6;
      targetFov = leaderHasNitro ? 63 : 56;
    } else {
      // BROADCAST mode: smoothly cycle dynamic TV angles every 7 seconds
      if (elapsed - this.lastCycleSwitch > 7) {
        this.lastCycleSwitch = elapsed;
        this.broadcastCycle = (this.broadcastCycle + 1) % 3;
      }

      track.sampleTrack(leaderSplineT, 0, undefined, _tan);
      _right.set(-_tan.z, 0, _tan.x).normalize();

      if (this.broadcastCycle === 0) {
        // Low dynamic action chase behind/beside lead pack (matches reference illustration feel!)
        _desiredPos.copy(leaderPos).addScaledVector(_tan, 16).addScaledVector(_right, -7);
        _desiredPos.y += 5.8;
        _desiredLook.copy(leaderPos).addScaledVector(_tan, -4);
        _desiredLook.y += 1.5;
      } else if (this.broadcastCycle === 1) {
        // Rear chase view over the pack
        _desiredPos.copy(leaderPos).addScaledVector(_tan, -15).addScaledVector(_right, 5);
        _desiredPos.y += 7.5;
        _desiredLook.copy(leaderPos).addScaledVector(_tan, 15);
        _desiredLook.y += 1.5;
      } else {
        // Elevated stadium crane pan
        _desiredPos.copy(leaderPos).addScaledVector(_right, 24).addScaledVector(_tan, 8);
        _desiredPos.y += 16;
        _desiredLook.copy(leaderPos);
        _desiredLook.y += 1.5;
      }
      targetFov = leaderHasNitro ? 61 : 54;
    }

    const lambda = 4.2;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, lambda, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, lambda, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, lambda, dt);

    _curLook.x = THREE.MathUtils.damp(_curLook.x, _desiredLook.x, lambda + 1.2, dt);
    _curLook.y = THREE.MathUtils.damp(_curLook.y, _desiredLook.y, lambda + 1.2, dt);
    _curLook.z = THREE.MathUtils.damp(_curLook.z, _desiredLook.z, lambda + 1.2, dt);
    camera.lookAt(_curLook);

    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
      camera.updateProjectionMatrix();
    }
  }
}
