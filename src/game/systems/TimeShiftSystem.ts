import { CHRONO } from '../constants';
import { AudioManager } from './AudioManager';

export class TimeShiftSystem {
  public energy: number = CHRONO.MAX_ENERGY;
  public active = false;
  public cooldownRemaining = 0;
  private regenDelayRemaining = 0;
  private exhausted = false;

  reset(): void {
    this.energy = CHRONO.MAX_ENERGY;
    this.active = false;
    this.cooldownRemaining = 0;
    this.regenDelayRemaining = 0;
    this.exhausted = false;
    AudioManager.setChronoState(false);
    this.syncDomTint();
  }

  get isExhausted(): boolean {
    return this.exhausted || this.cooldownRemaining > 0;
  }

  get normalizedEnergy(): number {
    return this.energy / CHRONO.MAX_ENERGY;
  }

  toggle(): { changed: boolean; active: boolean; denied: boolean } {
    if (this.active) {
      this.deactivate();
      return { changed: true, active: false, denied: false };
    }
    if (this.cooldownRemaining > 0 || this.energy < CHRONO.MIN_ACTIVATE_ENERGY) {
      AudioManager.playChronoDenied();
      return { changed: false, active: false, denied: true };
    }
    this.active = true;
    this.regenDelayRemaining = CHRONO.REGEN_DELAY;
    AudioManager.playChronoToggle(true);
    AudioManager.setChronoState(true);
    this.syncDomTint();
    return { changed: true, active: true, denied: false };
  }

  deactivate(fromExhaustion = false): void {
    if (!this.active) return;
    this.active = false;
    this.regenDelayRemaining = fromExhaustion ? CHRONO.EXHAUST_COOLDOWN : CHRONO.REGEN_DELAY;
    if (fromExhaustion) {
      this.exhausted = true;
      this.cooldownRemaining = CHRONO.EXHAUST_COOLDOWN;
    }
    AudioManager.playChronoToggle(false);
    AudioManager.setChronoState(false);
    this.syncDomTint();
  }

  forceOff(): void {
    this.active = false;
    AudioManager.setChronoState(false);
    this.syncDomTint();
  }

  update(dtSec: number): boolean {
    const wasActive = this.active;

    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dtSec);
      if (this.cooldownRemaining === 0) {
        this.exhausted = false;
      }
    }

    if (this.active) {
      this.energy = Math.max(0, this.energy - CHRONO.DRAIN_PER_SEC * dtSec);
      if (this.energy <= 0.01) {
        this.energy = 0;
        this.deactivate(true);
      }
    } else {
      if (this.regenDelayRemaining > 0) {
        this.regenDelayRemaining = Math.max(0, this.regenDelayRemaining - dtSec);
      } else if (this.energy < CHRONO.MAX_ENERGY) {
        this.energy = Math.min(CHRONO.MAX_ENERGY, this.energy + CHRONO.REGEN_PER_SEC * dtSec);
      }
    }

    return wasActive !== this.active;
  }

  private syncDomTint(): void {
    const tint = document.getElementById('chrono-tint');
    if (tint) {
      tint.classList.toggle('active', this.active);
    }
  }
}
