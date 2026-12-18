import { clampEqGain, EQ_FREQUENCIES } from './engine';
import type { EqGains, SynthRecipe, Track } from './types';

export interface AudioEngineCallbacks {
  readonly onTimeUpdate: (currentTimeSec: number, durationSec: number) => void;
  readonly onPlayStateChange: (playing: boolean) => void;
  readonly onEnded: () => void;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Real Web Audio API Studio Engine supporting:
 * 1. Native lossless/compressed local file playback (FLAC/MP3/WAV/OGG/M4A via HTMLAudioElement -> MediaElementAudioSourceNode)
 * 2. Polyphonic ambient/synth/lo-fi composition engine for the 12 curated starter tracks
 * 3. Real 5-Band Parametric BiquadFilter Equalizer (60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz)
 * 4. Real-time FFT AnalyserNode for the HTML5 <canvas> Frequency Spectrum Visualizer
 * 5. Deterministic headless/jsdom fallback clock & spectrum when AudioContext is unavailable
 */
export class NavidromeAudioEngine {
  private audioCtx: AudioContext | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private masterGain: GainNode | null = null;
  private synthBus: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaElement: HTMLAudioElement | null = null;
  private mediaSourceNode: MediaElementAudioSourceNode | null = null;

  private activeTrack: Track | null = null;
  private playing = false;
  private currentTimeSec = 0;
  private durationSec = 0;
  private volume = 0.78;
  private eqGains: EqGains = [2, 0.5, 0, 2, 3];

  private tickIntervalId: ReturnType<typeof setInterval> | null = null;
  private stepIntervalId: ReturnType<typeof setInterval> | null = null;
  private lastTickPerfMs = 0;
  private stepIndex = 0;

  private readonly callbacks: AudioEngineCallbacks;

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureAudioGraph(): boolean {
    if (this.audioCtx) return true;
    if (typeof window === 'undefined') return false;

    const AudioCtxCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return false;

    try {
      const ctx = new AudioCtxCtor();
      const synthBus = ctx.createGain();
      synthBus.gain.value = 0.85;

      const filters: BiquadFilterNode[] = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = freq;
        if (idx === 0) {
          filter.type = 'lowshelf';
        } else if (idx === EQ_FREQUENCIES.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
          filter.Q.value = 1.15;
        }
        filter.gain.value = this.eqGains[idx] ?? 0;
        return filter;
      });

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.volume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;

      // Wire chain: synthBus -> EQ[0..4] -> masterGain -> analyser -> destination
      synthBus.connect(filters[0]);
      for (let i = 0; i < filters.length - 1; i += 1) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      this.audioCtx = ctx;
      this.synthBus = synthBus;
      this.eqFilters = filters;
      this.masterGain = masterGain;
      this.analyser = analyser;

      return true;
    } catch {
      return false;
    }
  }

  private ensureMediaElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.mediaElement) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'metadata';
      el.addEventListener('timeupdate', () => {
        if (this.activeTrack?.sourceKind === 'local-file') {
          this.currentTimeSec = el.currentTime || 0;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            this.durationSec = el.duration;
          }
          this.callbacks.onTimeUpdate(this.currentTimeSec, this.durationSec);
        }
      });
      el.addEventListener('ended', () => {
        if (this.activeTrack?.sourceKind === 'local-file') {
          this.playing = false;
          this.callbacks.onPlayStateChange(false);
          this.callbacks.onEnded();
        }
      });
      this.mediaElement = el;
    }

    if (this.audioCtx && this.eqFilters.length > 0 && !this.mediaSourceNode) {
      try {
        this.mediaSourceNode = this.audioCtx.createMediaElementSource(this.mediaElement);
        this.mediaSourceNode.connect(this.eqFilters[0]);
      } catch {
        // Fallback: native HTMLAudioElement playback volume if already attached
        this.mediaElement.volume = this.volume;
      }
    }

    return this.mediaElement;
  }

  public loadTrack(track: Track, autoPlay: boolean = false): void {
    this.stopTimers();
    if (this.mediaElement) {
      this.mediaElement.pause();
    }

    this.activeTrack = track;
    this.currentTimeSec = 0;
    this.durationSec = Math.max(1, track.durationSec);
    this.stepIndex = 0;

    if (track.sourceKind === 'local-file' && track.objectUrl) {
      this.ensureAudioGraph();
      const el = this.ensureMediaElement();
      if (el) {
        el.src = track.objectUrl;
        el.currentTime = 0;
      }
    }

    this.callbacks.onTimeUpdate(0, this.durationSec);
    if (autoPlay) {
      void this.play();
    } else {
      this.playing = false;
      this.callbacks.onPlayStateChange(false);
    }
  }

  public async play(): Promise<void> {
    if (!this.activeTrack) return;

    this.ensureAudioGraph();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => undefined);
    }

    this.playing = true;
    this.callbacks.onPlayStateChange(true);

    if (this.activeTrack.sourceKind === 'local-file' && this.activeTrack.objectUrl) {
      const el = this.ensureMediaElement();
      if (el) {
        if (!el.src || el.src !== this.activeTrack.objectUrl) {
          el.src = this.activeTrack.objectUrl;
        }
        await el.play().catch(() => {
          // Headless environment may block media playback; keep timer fallback active.
          this.startSynthPlaybackLoop();
        });
        return;
      }
    }

    this.startSynthPlaybackLoop();
  }

  public pause(): void {
    this.playing = false;
    this.stopTimers();
    if (this.mediaElement && !this.mediaElement.paused) {
      this.mediaElement.pause();
    }
    this.callbacks.onPlayStateChange(false);
  }

  public seek(targetSec: number): void {
    if (!this.activeTrack) return;
    const clamped = Math.max(0, Math.min(this.durationSec, targetSec));
    this.currentTimeSec = clamped;

    if (this.activeTrack.sourceKind === 'local-file' && this.mediaElement) {
      try {
        this.mediaElement.currentTime = clamped;
      } catch {
        // Ignore seek before metadata loaded
      }
    } else {
      const bpm = Math.max(50, this.activeTrack.bpm || 80);
      const stepDur = 60 / bpm / 2;
      this.stepIndex = Math.floor(clamped / stepDur);
    }

    this.callbacks.onTimeUpdate(this.currentTimeSec, this.durationSec);
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.audioCtx.currentTime, 0.02);
    }
    if (this.mediaElement && !this.mediaSourceNode) {
      this.mediaElement.volume = this.volume;
    }
  }

  public setEqGains(gains: EqGains): void {
    this.eqGains = gains.map((g) => clampEqGain(g)) as EqGains;
    if (this.audioCtx && this.eqFilters.length === 5) {
      const now = this.audioCtx.currentTime;
      for (let i = 0; i < 5; i += 1) {
        this.eqFilters[i].gain.setTargetAtTime(this.eqGains[i], now, 0.03);
      }
    }
  }

  public setEqBand(bandIndex: number, gainDb: number): void {
    if (bandIndex < 0 || bandIndex > 4) return;
    const next: EqGains = [...this.eqGains] as EqGains;
    next[bandIndex] = clampEqGain(gainDb);
    this.setEqGains(next);
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getCurrentTime(): number {
    return this.currentTimeSec;
  }

  public getDuration(): number {
    return this.durationSec;
  }

  /**
   * Populates `target` with 0..255 FFT frequency magnitudes for the live spectrum visualizer.
   * Uses the live Web Audio AnalyserNode when running, blended with a subtle reactive curve
   * when playing in muted/suspended headless browsers.
   */
  public getFrequencyData(target: Uint8Array<ArrayBuffer>): void {
    if (this.analyser && this.playing && this.audioCtx?.state === 'running') {
      this.analyser.getByteFrequencyData(target);
      let energy = 0;
      for (let i = 0; i < target.length; i += 1) energy += target[i];
      if (energy > 40) {
        return;
      }
    }

    // Deterministic reactive musical spectrum curve influenced by active EQ bands & track BPM
    if (!this.playing) {
      for (let i = 0; i < target.length; i += 1) {
        target[i] = Math.max(0, Math.floor(target[i] * 0.78));
      }
      return;
    }

    const bpm = this.activeTrack?.bpm ?? 84;
    const t = this.currentTimeSec;
    const beatPhase = (t * (bpm / 60)) % 1;
    const kickEnv = Math.exp(-beatPhase * 6.5);

    for (let i = 0; i < target.length; i += 1) {
      const norm = i / Math.max(1, target.length - 1);
      const eqSlot = Math.min(4, Math.floor(norm * 5));
      const eqBoost = 1 + (this.eqGains[eqSlot] ?? 0) / 24;
      const harmonic =
        Math.sin(t * (2.8 + i * 0.27) + i * 0.5) * 0.25 +
        Math.cos(t * (1.4 + i * 0.13)) * 0.2 +
        0.55;
      const tilt = Math.pow(1 - norm * 0.65, 1.15);
      const bassKick = norm < 0.22 ? kickEnv * 0.45 : 0;
      const raw = (harmonic * tilt * 0.72 + bassKick) * eqBoost * (0.45 + this.volume * 0.55);
      target[i] = Math.max(8, Math.min(255, Math.round(raw * 245)));
    }
  }

  public dispose(): void {
    this.stopTimers();
    if (this.mediaElement) {
      this.mediaElement.pause();
      this.mediaElement.src = '';
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }

  private stopTimers(): void {
    if (this.tickIntervalId !== null) {
      clearInterval(this.tickIntervalId);
      this.tickIntervalId = null;
    }
    if (this.stepIntervalId !== null) {
      clearInterval(this.stepIntervalId);
      this.stepIntervalId = null;
    }
  }

  private startSynthPlaybackLoop(): void {
    this.stopTimers();
    this.lastTickPerfMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    // Smooth playback clock tick (~100ms)
    this.tickIntervalId = setInterval(() => {
      if (!this.playing || !this.activeTrack) return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const deltaSec = Math.min(0.5, Math.max(0, (nowMs - this.lastTickPerfMs) / 1000));
      this.lastTickPerfMs = nowMs;

      this.currentTimeSec += deltaSec;
      if (this.currentTimeSec >= this.durationSec) {
        this.currentTimeSec = this.durationSec;
        this.callbacks.onTimeUpdate(this.currentTimeSec, this.durationSec);
        this.playing = false;
        this.stopTimers();
        this.callbacks.onPlayStateChange(false);
        this.callbacks.onEnded();
        return;
      }

      this.callbacks.onTimeUpdate(this.currentTimeSec, this.durationSec);
    }, 100);

    // Musical Web Audio polyphonic step scheduler (eighth-note steps)
    const recipe = this.activeTrack?.synthRecipe;
    const bpm = Math.max(55, this.activeTrack?.bpm ?? 84);
    const stepMs = Math.round((60 / bpm / 2) * 1000);

    if (recipe) {
      this.triggerSynthStep(recipe, stepMs / 1000);
      this.stepIntervalId = setInterval(() => {
        if (!this.playing || !this.activeTrack?.synthRecipe) return;
        this.triggerSynthStep(this.activeTrack.synthRecipe, stepMs / 1000);
      }, stepMs);
    }
  }

  private triggerSynthStep(recipe: SynthRecipe, stepDurationSec: number): void {
    const step = this.stepIndex;
    this.stepIndex += 1;

    if (!this.audioCtx || !this.synthBus || this.audioCtx.state !== 'running') {
      return;
    }

    const now = this.audioCtx.currentTime;
    const scale = recipe.scale;

    const noteForDegree = (degree: number, octaveShift: number = 0): number => {
      const len = scale.length;
      const oct = Math.floor(degree / len) + octaveShift;
      const idx = ((degree % len) + len) % len;
      return midiToFreq(recipe.rootMidi + scale[idx] + oct * 12);
    };

    // Every 8 steps (1 bar), voice a warm polyphonic pad chord + sub bass anchor
    if (step % 8 === 0) {
      const chordIdx = Math.floor(step / 8) % recipe.chordDegrees.length;
      const chord = recipe.chordDegrees[chordIdx];
      const chordDur = stepDurationSec * 7.8;

      const filter = this.audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(recipe.filterCutoffHz, now);
      filter.Q.value = 0.7;

      const padEnv = this.audioCtx.createGain();
      padEnv.gain.setValueAtTime(0.0001, now);
      padEnv.gain.linearRampToValueAtTime(0.075 * recipe.warmth, now + 0.18);
      padEnv.gain.exponentialRampToValueAtTime(0.0008, now + chordDur);

      filter.connect(padEnv);
      padEnv.connect(this.synthBus);

      for (const deg of chord) {
        const osc = this.audioCtx.createOscillator();
        osc.type = recipe.padWave;
        osc.frequency.setValueAtTime(noteForDegree(deg, 0), now);
        osc.detune.setValueAtTime((deg % 2 === 0 ? 1 : -1) * 4, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + chordDur + 0.05);
      }

      // Warm sub-bass note on root of chord
      const bassOsc = this.audioCtx.createOscillator();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(noteForDegree(chord[0], -1), now);
      const bassEnv = this.audioCtx.createGain();
      bassEnv.gain.setValueAtTime(0.0001, now);
      bassEnv.gain.linearRampToValueAtTime(0.14, now + 0.04);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, now + stepDurationSec * 3.8);
      bassOsc.connect(bassEnv);
      bassEnv.connect(this.synthBus);
      bassOsc.start(now);
      bassOsc.stop(now + stepDurationSec * 4);
    }

    // Subtle soft percussion pulse on beats 0 and 4
    if (step % 4 === 0) {
      const pulseOsc = this.audioCtx.createOscillator();
      pulseOsc.type = 'sine';
      pulseOsc.frequency.setValueAtTime(118, now);
      pulseOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      const pulseGain = this.audioCtx.createGain();
      pulseGain.gain.setValueAtTime(0.09, now);
      pulseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      pulseOsc.connect(pulseGain);
      pulseGain.connect(this.synthBus);
      pulseOsc.start(now);
      pulseOsc.stop(now + 0.15);
    }

    // Melodic voice note
    const melodyDegree = recipe.melodySteps[step % recipe.melodySteps.length];
    if (melodyDegree !== null && melodyDegree !== undefined) {
      const voiceOsc = this.audioCtx.createOscillator();
      voiceOsc.type = recipe.voiceWave;
      voiceOsc.frequency.setValueAtTime(noteForDegree(melodyDegree, 1), now);

      const voiceFilter = this.audioCtx.createBiquadFilter();
      voiceFilter.type = 'lowpass';
      voiceFilter.frequency.setValueAtTime(recipe.filterCutoffHz * 1.35, now);

      const voiceEnv = this.audioCtx.createGain();
      voiceEnv.gain.setValueAtTime(0.0001, now);
      voiceEnv.gain.linearRampToValueAtTime(0.075, now + 0.025);
      voiceEnv.gain.exponentialRampToValueAtTime(0.0008, now + stepDurationSec * 1.9);

      voiceOsc.connect(voiceFilter);
      voiceFilter.connect(voiceEnv);
      voiceEnv.connect(this.synthBus);

      voiceOsc.start(now);
      voiceOsc.stop(now + stepDurationSec * 2.0);
    }
  }
}
