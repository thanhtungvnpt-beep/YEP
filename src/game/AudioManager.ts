export class AudioManager {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.08,
    endFreq?: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCountdownBeep(isGo = false) {
    if (isGo) {
      this.playTone(880, 0.38, 'triangle', 0.14, 1320);
      this.playTone(587.33, 0.35, 'sawtooth', 0.06, 880);
    } else {
      this.playTone(440, 0.18, 'triangle', 0.11, 415);
    }
  }

  public playNitro() {
    this.playTone(220, 0.35, 'sawtooth', 0.06, 780);
    this.playTone(330, 0.3, 'triangle', 0.05, 990, 0.03);
  }

  public playBananaSlip() {
    this.playTone(620, 0.16, 'sine', 0.08, 180);
    this.playTone(480, 0.18, 'triangle', 0.06, 140, 0.08);
  }

  public playLightning() {
    this.playTone(950, 0.09, 'square', 0.07, 160);
    this.playTone(720, 0.14, 'sawtooth', 0.05, 110, 0.05);
  }

  public playShield() {
    this.playTone(523.25, 0.2, 'sine', 0.07, 784);
    this.playTone(659.25, 0.25, 'triangle', 0.05, 1046, 0.06);
  }

  public playFinalLap() {
    this.playTone(523.25, 0.14, 'triangle', 0.1, undefined, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.1, undefined, 0.13);
    this.playTone(783.99, 0.14, 'triangle', 0.1, undefined, 0.26);
    this.playTone(1046.5, 0.4, 'triangle', 0.12, undefined, 0.4);
  }

  public playVictoryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.36, 0.56, 0.72];
    notes.forEach((n, i) => {
      this.playTone(n, i === notes.length - 1 ? 0.55 : 0.16, 'triangle', 0.1, undefined, times[i]);
    });
  }

  public playRocketLaunch() {
    this.playTone(180, 0.28, 'sawtooth', 0.06, 620);
    this.playTone(320, 0.22, 'triangle', 0.05, 880, 0.03);
  }

  public playRocketImpact() {
    this.playTone(160, 0.34, 'sawtooth', 0.11, 48);
    this.playTone(540, 0.26, 'sine', 0.07, 190, 0.05);
  }

  public playLotteryTick() {
    this.playTone(700 + Math.random() * 200, 0.045, 'triangle', 0.04);
  }

  public playLotteryWin() {
    this.playVictoryFanfare();
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
