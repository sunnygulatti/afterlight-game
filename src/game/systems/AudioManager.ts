import { SaveManager } from './SaveManager';
import type { SectorId } from '../types';

/**
 * Procedural Web Audio synthesizer delivering atmospheric ambient music,
 * rain/wind ambience, Chrono Shift acoustic time-dilation, and crisp foley.
 * Zero external audio files — works offline and never throws missing asset errors.
 */
class AudioManagerImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private padInterval: number | null = null;
  private currentSector: SectorId | 'menu' = 'menu';
  private chronoActive = false;
  private initialized = false;
  private stepIndex = 0;

  unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 1800;
      this.musicFilter.Q.value = 1.2;

      this.musicGain.connect(this.musicFilter);
      this.musicFilter.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.initialized = true;
      this.applyVolumes();
      this.startAmbientBed();
    } catch {
      // Audio unavailable
    }
  }

  applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const s = SaveManager.getSettings();
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(s.masterVolume, now, 0.04);
    this.musicGain.gain.setTargetAtTime(s.musicVolume * 0.65, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(s.sfxVolume * 0.85, now, 0.04);
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.musicGain) return;

    // 1. Filtered pink-ish rain noise bed
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.06 * white) / 1.06;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 920;
    rainFilter.Q.value = 0.7;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.14;

    noise.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.musicGain);
    noise.start();

    // 2. Warm sub-bass drone pair
    const subFreqs = [55, 82.41];
    this.droneOscs = subFreqs.map((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      gain.gain.value = idx === 0 ? 0.16 : 0.06;
      osc.connect(gain);
      gain.connect(this.musicGain!);
      osc.start();
      return osc;
    });

    // 3. Evolving melancholic sci-fi arpeggio/pad pulse
    if (this.padInterval !== null) window.clearInterval(this.padInterval);
    this.padInterval = window.setInterval(() => this.triggerAmbientNote(), 2100);
    this.triggerAmbientNote();
  }

  setSectorAmbience(sector: SectorId | 'menu'): void {
    this.currentSector = sector;
    if (!this.ctx || !this.droneOscs.length) return;
    const now = this.ctx.currentTime;
    const roots: Record<SectorId | 'menu', [number, number]> = {
      menu: [55, 82.41],
      1: [55, 82.41], // A1
      2: [49, 73.42], // G1
      3: [61.74, 92.5], // B1
    };
    const [f1, f2] = roots[sector];
    this.droneOscs[0]?.frequency.setTargetAtTime(f1, now, 1.2);
    this.droneOscs[1]?.frequency.setTargetAtTime(f2, now, 1.2);

    if (this.rainGain) {
      const targetRain = sector === 2 ? 0.19 : sector === 3 ? 0.08 : 0.14;
      this.rainGain.gain.setTargetAtTime(this.chronoActive ? 0.025 : targetRain, now, 0.4);
    }
  }

  setChronoState(active: boolean): void {
    this.chronoActive = active;
    if (!this.ctx || !this.musicFilter || !this.rainGain) return;
    const now = this.ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(active ? 540 : 1850, now, 0.18);
    this.musicFilter.Q.setTargetAtTime(active ? 3.2 : 1.0, now, 0.18);
    const baseRain = this.currentSector === 2 ? 0.19 : this.currentSector === 3 ? 0.08 : 0.14;
    this.rainGain.gain.setTargetAtTime(active ? 0.02 : baseRain, now, 0.18);
  }

  private triggerAmbientNote(): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const scales: Record<SectorId | 'menu', number[]> = {
      menu: [220, 261.63, 329.63, 392, 493.88, 329.63],
      1: [220, 246.94, 261.63, 329.63, 392, 329.63, 246.94],
      2: [196, 220, 261.63, 293.66, 392, 349.23, 293.66],
      3: [246.94, 293.66, 369.99, 440, 493.88, 369.99, 329.63],
    };
    const seq = scales[this.currentSector];
    const freq = seq[this.stepIndex % seq.length] * (this.chronoActive ? 0.5 : 1);
    this.stepIndex++;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.003, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.musicGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 3.0);
    osc2.stop(now + 3.0);
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMenuHover(): void {
    this.playTone(540, 620, 0.055, 'sine', 0.05);
  }

  playMenuClick(): void {
    this.unlock();
    this.playTone(380, 680, 0.09, 'triangle', 0.12);
    this.playTone(760, 1020, 0.12, 'sine', 0.07, 0.02);
  }

  playFootstep(running = false): void {
    const pitch = (running ? 115 : 95) + Math.random() * 28;
    this.playTone(pitch, 45, 0.06, 'triangle', running ? 0.06 : 0.042);
  }

  playJump(): void {
    this.playTone(170, 390, 0.14, 'sine', 0.12);
    this.playTone(260, 520, 0.1, 'triangle', 0.05, 0.01);
  }

  playLand(hard = false): void {
    this.playTone(hard ? 130 : 95, 38, hard ? 0.14 : 0.09, 'triangle', hard ? 0.14 : 0.09);
  }

  playChronoToggle(active: boolean): void {
    if (active) {
      // Deep time-stop bass drop + glass shimmer
      this.playTone(320, 72, 0.34, 'sine', 0.22);
      this.playTone(880, 660, 0.28, 'triangle', 0.09, 0.02);
      this.playTone(1320, 990, 0.38, 'sine', 0.06, 0.04);
    } else {
      // Time resumes upward sweep
      this.playTone(90, 360, 0.26, 'sine', 0.16);
      this.playTone(520, 920, 0.2, 'triangle', 0.06, 0.02);
    }
  }

  playChronoDenied(): void {
    this.playTone(160, 120, 0.12, 'sawtooth', 0.07);
  }

  playFragmentCollect(countInSector: number): void {
    const base = 440 * Math.pow(1.12246, countInSector - 1);
    this.playTone(base, base, 0.45, 'sine', 0.18, 0);
    this.playTone(base * 1.25, base * 1.25, 0.5, 'triangle', 0.12, 0.07);
    this.playTone(base * 1.5, base * 1.5, 0.65, 'sine', 0.14, 0.14);
    this.playTone(base * 2, base * 2, 0.8, 'sine', 0.1, 0.22);
  }

  playCheckpoint(): void {
    this.playTone(392, 392, 0.22, 'sine', 0.12, 0);
    this.playTone(587.33, 587.33, 0.35, 'triangle', 0.1, 0.08);
  }

  playTerminal(): void {
    this.playTone(620, 740, 0.08, 'sine', 0.08, 0);
    this.playTone(820, 980, 0.12, 'sine', 0.08, 0.07);
    this.playTone(1040, 1040, 0.2, 'triangle', 0.06, 0.15);
  }

  playBeaconUnlock(): void {
    const notes = [261.63, 329.63, 392, 523.25, 659.25];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.75, 'sine', 0.12, i * 0.08);
    });
  }

  playHazardHit(): void {
    this.playTone(220, 58, 0.26, 'sawtooth', 0.16, 0);
    this.playTone(140, 42, 0.3, 'triangle', 0.18, 0.03);
  }

  playCinematicFinale(): void {
    const chord = [110, 164.81, 220, 277.18, 329.63, 440, 554.37, 659.25];
    chord.forEach((f, idx) => {
      this.playTone(f, f * 1.002, 3.6, idx < 2 ? 'triangle' : 'sine', idx < 2 ? 0.12 : 0.08, idx * 0.14);
    });
  }
}

export const AudioManager = new AudioManagerImpl();
