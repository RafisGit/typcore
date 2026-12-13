export type SoundMode = "off" | "thock" | "mechanical" | "typewriter";

export type KeySoundType = "click" | "space" | "error" | "cycle" | "complete";

export const SOUND_MODE_STORAGE_KEY = "typcore-sound-mode";
export const SOUND_MUTED_STORAGE_KEY = "typcore-muted";
export const DEFAULT_SOUND_MODE: Exclude<SoundMode, "off"> = "thock";

export interface SoundModeOption {
  id: SoundMode;
  label: string;
  subtitle: string;
}

export const SOUND_MODE_OPTIONS: readonly SoundModeOption[] = [
  { id: "off", label: "Off", subtitle: "Muted" },
  { id: "thock", label: "Thock", subtitle: "Cream linear" },
  { id: "mechanical", label: "Mechanical", subtitle: "Tactile click" },
  { id: "typewriter", label: "Typewriter", subtitle: "Retro strike" },
];

export function isValidSoundMode(value: unknown): value is SoundMode {
  return (
    value === "off" ||
    value === "thock" ||
    value === "mechanical" ||
    value === "typewriter"
  );
}

/**
 * Resolves persisted sound mode with safe fallback and legacy `typcore-muted` migration.
 */
export function resolveStoredSoundMode(
  storedMode: string | null | undefined,
  legacyMuted: string | null | undefined
): SoundMode {
  if (isValidSoundMode(storedMode)) {
    return storedMode;
  }
  if (legacyMuted === "true") {
    return "off";
  }
  return DEFAULT_SOUND_MODE;
}

function readSoundModeFromStorage(): SoundMode {
  if (typeof window === "undefined") {
    return DEFAULT_SOUND_MODE;
  }
  try {
    return resolveStoredSoundMode(
      window.localStorage.getItem(SOUND_MODE_STORAGE_KEY),
      window.localStorage.getItem(SOUND_MUTED_STORAGE_KEY)
    );
  } catch {
    return DEFAULT_SOUND_MODE;
  }
}

class MechanicalSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private mode: SoundMode = DEFAULT_SOUND_MODE;
  private lastEnabledMode: Exclude<SoundMode, "off"> = DEFAULT_SOUND_MODE;
  private listeners = new Set<() => void>();

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getSoundMode(): SoundMode {
    return this.mode;
  }

  public isMuted(): boolean {
    return this.mode === "off";
  }

  public setSoundMode(mode: SoundMode, persist = false): void {
    const cleanMode = isValidSoundMode(mode) ? mode : DEFAULT_SOUND_MODE;
    this.mode = cleanMode;
    if (cleanMode !== "off") {
      this.lastEnabledMode = cleanMode;
    }

    if (persist && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SOUND_MODE_STORAGE_KEY, cleanMode);
        window.localStorage.setItem(
          SOUND_MUTED_STORAGE_KEY,
          String(cleanMode === "off")
        );
      } catch {
        // Ignore storage errors
      }
    }

    this.notifyListeners();
  }

  public setMuted(muted: boolean, persist = false): void {
    this.setSoundMode(muted ? "off" : this.lastEnabledMode, persist);
  }

  /**
   * Pure snapshot readers for React useSyncExternalStore (no storage reads during SSR/render).
   */
  public getSoundModeSnapshot = (): SoundMode => {
    return this.mode;
  };

  public getServerSoundModeSnapshot = (): SoundMode => {
    return DEFAULT_SOUND_MODE;
  };

  public getMutedSnapshot = (): boolean => {
    return this.mode === "off";
  };

  public getServerMutedSnapshot = (): boolean => {
    return false;
  };

  public subscribeSoundMode = (callback: () => void): (() => void) => {
    this.listeners.add(callback);
    if (typeof window === "undefined") {
      return () => {
        this.listeners.delete(callback);
      };
    }

    const stored = readSoundModeFromStorage();
    if (stored !== this.mode) {
      this.mode = stored;
      if (stored !== "off") {
        this.lastEnabledMode = stored;
      }
      callback();
    }

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === SOUND_MODE_STORAGE_KEY ||
        e.key === SOUND_MUTED_STORAGE_KEY
      ) {
        const next = readSoundModeFromStorage();
        if (next !== this.mode) {
          this.mode = next;
          if (next !== "off") {
            this.lastEnabledMode = next;
          }
          callback();
        }
      }
    };
    window.addEventListener("storage", handleStorage);

    return () => {
      this.listeners.delete(callback);
      window.removeEventListener("storage", handleStorage);
    };
  };

  public subscribeMuted = this.subscribeSoundMode;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.45;
        this.masterGain.connect(this.ctx.destination);

        // Pre-generate an 80ms noise buffer once for low-latency keystroke transients.
        const length = Math.floor(this.ctx.sampleRate * 0.08);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      } catch {
        this.ctx = null;
        this.masterGain = null;
        this.noiseBuffer = null;
        return null;
      }
    }

    return this.ctx;
  }

  /**
   * Pre-warms and resumes AudioContext on early user gestures so the first keystroke is crisp.
   */
  public warmUp(): void {
    if (this.mode === "off") return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  }

  private scheduleSound(
    type: KeySoundType,
    profileOverride?: Exclude<SoundMode, "off">
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const activeProfile =
      profileOverride ?? (this.mode === "off" ? this.lastEnabledMode : this.mode);

    const now = ctx.currentTime;
    // Organic ±4–5% pitch & gain micro-variation so rapid bursts never sound robotic
    const pitchJitter = 0.955 + Math.random() * 0.09;
    const gainJitter = 0.95 + Math.random() * 0.1;

    if (type === "complete") {
      this.triggerCompletionChime(ctx, this.masterGain, now);
      return;
    }

    if (type === "cycle") {
      this.triggerCycleTick(ctx, this.masterGain, now, pitchJitter);
      return;
    }

    if (type === "error") {
      this.triggerErrorTick(
        ctx,
        this.masterGain,
        this.noiseBuffer,
        now,
        pitchJitter,
        gainJitter
      );
      return;
    }

    if (activeProfile === "thock") {
      if (type === "space") {
        this.triggerThockSpace(
          ctx,
          this.masterGain,
          this.noiseBuffer,
          now,
          pitchJitter,
          gainJitter
        );
      } else {
        this.triggerThockKey(
          ctx,
          this.masterGain,
          this.noiseBuffer,
          now,
          pitchJitter,
          gainJitter
        );
      }
      return;
    }

    if (activeProfile === "mechanical") {
      if (type === "space") {
        this.triggerMechanicalSpace(
          ctx,
          this.masterGain,
          this.noiseBuffer,
          now,
          pitchJitter,
          gainJitter
        );
      } else {
        this.triggerMechanicalKey(
          ctx,
          this.masterGain,
          this.noiseBuffer,
          now,
          pitchJitter,
          gainJitter
        );
      }
      return;
    }

    // Typewriter profile
    if (type === "space") {
      this.triggerTypewriterSpace(
        ctx,
        this.masterGain,
        this.noiseBuffer,
        now,
        pitchJitter,
        gainJitter
      );
    } else {
      this.triggerTypewriterKey(
        ctx,
        this.masterGain,
        this.noiseBuffer,
        now,
        pitchJitter,
        gainJitter
      );
    }
  }

  public play(type: KeySoundType): void {
    if (this.mode === "off") return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (this.mode !== "off") {
            this.scheduleSound(type);
          }
        })
        .catch(() => {});
      return;
    }

    this.scheduleSound(type);
  }

  public previewMode(mode: SoundMode): void {
    this.setSoundMode(mode, true);
    if (mode === "off") return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          this.scheduleSound("click", mode);
        })
        .catch(() => {});
      return;
    }

    this.scheduleSound("click", mode);
  }

  /** Cream Linear / Deep Thock: 400-650 Hz band-pass burst + 145 -> 54 Hz triangle thump */
  private triggerThockKey(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(525 * pitchJitter, now);
    filter.Q.setValueAtTime(1.65, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.24 * gainJitter, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.028);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(145 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(54 * pitchJitter, now + 0.028);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.32 * gainJitter, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  private triggerThockSpace(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420 * pitchJitter, now);
    filter.Q.setValueAtTime(1.2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.28 * gainJitter, now + 0.003);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.044);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.048);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(116 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(43 * pitchJitter, now + 0.045);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.38 * gainJitter, now + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.054);
  }

  /** Crisp Tactile Switch: high-pass 2.2 kHz click transient + 185 -> 68 Hz thud */
  private triggerMechanicalKey(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(2200 * pitchJitter, now);
    filter.Q.setValueAtTime(1.1, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.34 * gainJitter, now + 0.0015);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.02);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(185 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(68 * pitchJitter, now + 0.022);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.24 * gainJitter, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.029);
  }

  private triggerMechanicalSpace(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(860 * pitchJitter, now);
    filter.Q.setValueAtTime(1.3, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.28 * gainJitter, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.04);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(148 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(54 * pitchJitter, now + 0.038);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.32 * gainJitter, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.046);
  }

  /** Retro Typewriter: crisp metallic transient + fuller mid-body platen clack */
  private triggerTypewriterKey(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2850 * pitchJitter, now);
    filter.Q.setValueAtTime(2.6, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.38 * gainJitter, now + 0.0015);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.028);

    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(360 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(135 * pitchJitter, now + 0.024);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = "lowpass";
    bodyFilter.frequency.setValueAtTime(1350 * pitchJitter, now);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.14 * gainJitter, now + 0.0015);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(bodyFilter);
    bodyFilter.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  private triggerTypewriterSpace(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(920 * pitchJitter, now);
    filter.Q.setValueAtTime(1.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.34 * gainJitter, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.044);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.048);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(160 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(56 * pitchJitter, now + 0.044);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.34 * gainJitter, now + 0.0025);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  /** Non-jarring muted low-mid double tap (~180 Hz) so learners stay focused */
  private triggerErrorTick(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    pitchJitter: number,
    gainJitter: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(520 * pitchJitter, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.14 * gainJitter, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.026);

    const tapOffsets = [0, 0.024];
    for (let i = 0; i < tapOffsets.length; i++) {
      const start = now + tapOffsets[i];
      const baseFreq = (i === 0 ? 184 : 152) * pitchJitter;
      const peakGain = (i === 0 ? 0.22 : 0.14) * gainJitter;

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, start + 0.028);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.001, start);
      oscGain.gain.exponentialRampToValueAtTime(peakGain, start + 0.002);
      oscGain.gain.exponentialRampToValueAtTime(0.001, start + 0.032);

      osc.connect(oscGain);
      oscGain.connect(dest);
      osc.start(start);
      osc.stop(start + 0.036);
    }
  }

  /** Subtle warm tick on completing a clean 30x drill cycle in odd /learn lessons */
  private triggerCycleTick(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    pitchJitter: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(659.25 * pitchJitter, now + 0.015); // Soft E5 accent

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.021);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now + 0.015);
    osc.stop(now + 0.09);
  }

  /** Warm ascending two-note completion chime (C5 -> G5, ~120 ms each) */
  private triggerCompletionChime(
    ctx: AudioContext,
    dest: AudioNode,
    now: number
  ): void {
    const notes = [
      { freq: 523.25, offset: 0, duration: 0.14, peak: 0.18 }, // C5
      { freq: 783.99, offset: 0.115, duration: 0.22, peak: 0.2 }, // G5
    ];

    for (const note of notes) {
      const t0 = now + note.offset;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(note.peak, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + note.duration);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(t0);
      osc.stop(t0 + note.duration + 0.02);
    }
  }
}

export const soundEngine = new MechanicalSoundEngine();
