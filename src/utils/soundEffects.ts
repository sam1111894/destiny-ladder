class GameShowSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playStartFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, 'triangle', 0.09, idx * 0.075);
    });
  }

  playRungTurn(stepIndex = 0): void {
    const base = 480 + (stepIndex % 5) * 65;
    this.playTone(base, 0.075, 'sine', 0.045);
  }

  playSuspensePulse(): void {
    this.playTone(95, 0.22, 'sine', 0.13, 0);
    this.playTone(130, 0.14, 'triangle', 0.07, 0.14);
  }

  playRevealSlot(isSpecial: boolean): void {
    if (isSpecial) {
      this.playTone(659.25, 0.14, 'triangle', 0.08, 0);
      this.playTone(880, 0.2, 'triangle', 0.09, 0.08);
    } else {
      this.playTone(523.25, 0.12, 'sine', 0.06, 0);
    }
  }

  playCelebration(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.42, 'triangle', 0.08, idx * 0.055);
    });
  }
}

export const soundEngine = new GameShowSoundEngine();
