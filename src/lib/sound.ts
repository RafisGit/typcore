export type KeySoundType = "click" | "space" | "error";

export const SOUND_MUTED_STORAGE_KEY = "typcore-muted";

class MechanicalSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private listeners = new Set<() => void>();

  public setMuted(muted: boolean, persist = false): void {
    this.muted = muted;
    if (persist && typeof window !== "undefined") {
      try {
        localStorage.setItem(SOUND_MUTED_STORAGE_KEY, String(muted));
      } catch {
        // Ignore storage errors
      }
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * Pure snapshot reader for React useSyncExternalStore (no storage reads or mutations during render).
   */
  public getMutedSnapshot = (): boolean => {
    return this.muted;
  };

  public getServerMutedSnapshot = (): boolean => {
    return false;
  };

  public subscribeMuted = (callback: () => void): (() => void) => {
    this.listeners.add(callback);
    if (typeof window === "undefined") {
      return () => {
        this.listeners.delete(callback);
      };
    }

    try {
      const stored = localStorage.getItem(SOUND_MUTED_STORAGE_KEY) === "true";
      if (stored !== this.muted) {
        this.muted = stored;
        callback();
      }
    } catch {
      // Ignore storage errors
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === SOUND_MUTED_STORAGE_KEY) {
        this.muted = e.newValue === "true";
        callback();
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      this.listeners.delete(callback);
      window.removeEventListener("storage", handleStorage);
    };
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate a 60ms white-noise buffer once for zero-allocation keystrokes.
      const length = Math.floor(this.ctx.sampleRate * 0.06);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    return this.ctx;
  }

  /**
   * Pre-warms and resumes AudioContext on early user gestures so the first keystroke sound is not clipped.
   */
  public warmUp(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  }

  private scheduleSound(type: KeySoundType): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    if (type === "space") {
      this.triggerSpaceThock(ctx, this.masterGain, this.noiseBuffer, now, jitter);
    } else if (type === "error") {
      this.triggerErrorTick(ctx, this.masterGain, this.noiseBuffer, now, jitter);
    } else {
      this.triggerSwitchClick(ctx, this.masterGain, this.noiseBuffer, now, jitter);
    }
  }

  public play(type: KeySoundType): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (!this.muted) {
            this.scheduleSound(type);
          }
        })
        .catch(() => {});
      return;
    }

    this.scheduleSound(type);
  }

  private triggerSwitchClick(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    jitter: number
  ): void {
    // Tactile housing transient (filtered noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2150 * jitter, now);
    filter.Q.setValueAtTime(2.2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.32, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.026);

    // Subtle stem bottom-out body thump
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(250 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(92 * jitter, now + 0.024);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.16, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  private triggerSpaceThock(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    jitter: number
  ): void {
    // Deeper stabilizer low-pass noise thump
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(680 * jitter, now);
    filter.Q.setValueAtTime(1.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.38, now + 0.003);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.046);

    // Warm resonant stabilizer thock
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(142 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(48 * jitter, now + 0.046);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.34, now + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.054);
  }

  private triggerErrorTick(
    ctx: AudioContext,
    dest: AudioNode,
    noiseBuffer: AudioBuffer,
    now: number,
    jitter: number
  ): void {
    // Crisp high-mid mistake tick
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1100 * jitter, now);
    filter.Q.setValueAtTime(3.2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.24, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.03);

    // Distinct muted double-harmonic tick
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(280 * jitter, now + 0.034);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.18, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.04);
  }
}

export const soundEngine = new MechanicalSoundEngine();
