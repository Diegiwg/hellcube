import { getAudioAsset, sfxAssetId, type AudioKind, type MusicTrack } from "../gamedata/audio";

export interface AudioPackAsset {
  id: string;
  kind: AudioKind;
  loop: boolean;
  gain: number;
  codec: number;
  bytes: ArrayBuffer;
}

export type SfxName =
  | "shoot"
  | "shootHeavy"
  | "hit"
  | "crit"
  | "kill"
  | "gore"
  | "hurt"
  | "dash"
  | "pickup"
  | "coin"
  | "portal"
  | "explosion"
  | "click"
  | "confirm"
  | "back"
  | "levelup"
  | "bossRoar"
  | "bossDie"
  | "heal"
  | "hellfire"
  | "denied"
  | "equip"
  | "buy"
  | "death";

export interface AudioSettings {
  music: number;
  sfx: number;
  muted: boolean;
}

const STEP_DUR = 60 / 104 / 4; // 16th note at 104 BPM
const D2 = 73.42;
const F2 = 87.31;
const G2 = 98.0;
const AB2 = 103.83;
const BB1 = 58.27;

const BASS_A: number[] = [
  D2, 0, 0, D2, 0, 0, D2, 0, D2, 0, 0, D2, 0, 0, F2, 0,
  D2, 0, 0, D2, 0, 0, D2, 0, AB2, 0, 0, G2, 0, 0, F2, 0,
];
const KICK_STEPS = new Set([0, 3, 8, 11, 16, 19, 24, 26, 30]);
const SNARE_STEPS = new Set([4, 12, 20, 28]);
const CHORDS: number[][] = [
  [146.83, 174.61, 220.0], // D minor
  [116.54, 146.83, 174.61], // Bb major
];

/**
 * Fully procedural audio: synthesized SFX and a dark, pulsing ambient loop.
 * No audio assets needed, everything is generated with WebAudio.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private nextStepTime = 0;
  private step = 0;
  private musicWanted = false;
  private lastPlay: Record<string, number> = {};
  settings: AudioSettings = { music: 0.5, sfx: 0.8, muted: false };

  // Baked audio pack (assets/audio.hcaud): when a buffer exists for an id, it is played instead of the synth.
  private packAssets: AudioPackAsset[] = [];
  private packInflight = new Set<string>();
  private buffers = new Map<string, AudioBuffer>();
  private packTotal = 0;
  private packDecoded = 0;
  private musicTrack: MusicTrack = "title";
  private bufferMusic: { source: AudioBufferSourceNode; gain: GainNode; id: string } | null = null;

  /** Must be called from a user gesture (click, key or gamepad button). */
  unlock(): void {
    if (!this.ctx) {
      try {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.sfxBus = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.musicBus.connect(this.master);
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1.0);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.applyVolumes();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.decodePack();
    if (this.musicWanted) this.syncMusic();
  }

  // -------------------------------------------------------------------------
  // Baked audio pack playback (HCAU v1). Assets without a baked buffer fall
  // back to the procedural synth below, so partial packs work fine.
  // -------------------------------------------------------------------------

  /** Registers the decoded pack entries (called once at boot from src/app.ts). */
  setAudioPack(pack: AudioPackAsset[]): void {
    this.packAssets = pack;
    this.packTotal = pack.length;
    this.decodePack();
    if (this.musicWanted) this.syncMusic();
  }

  private decodePack(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const asset of this.packAssets) {
      if (this.buffers.has(asset.id) || this.packInflight.has(asset.id)) continue;
      this.packInflight.add(asset.id);
      // decodeAudioData detaches the buffer it receives, so hand it a copy.
      ctx
        .decodeAudioData(asset.bytes.slice(0))
        .then((buffer) => {
          this.buffers.set(asset.id, buffer);
          this.packDecoded++;
          this.packInflight.delete(asset.id);
          if (asset.kind === "music") this.syncMusic();
        })
        .catch(() => {
          // Unsupported codec or corrupt file: keep the synth fallback for this asset.
          this.packInflight.delete(asset.id);
        });
    }
  }

  private playBuffer(id: string, gain: number, rate = 1): boolean {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    const buf = this.buffers.get(id);
    if (!ctx || !bus || !buf) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.5, Math.min(2, rate));
      const g = ctx.createGain();
      g.gain.value = Math.max(0.0001, gain);
      src.connect(g);
      g.connect(bus);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  /** Switches the music track ("title" | "hub" | "combat" | "boss"). Baked loops crossfade; synth ignores it. */
  setMusicTrack(track: MusicTrack): void {
    if (this.musicTrack === track) return;
    this.musicTrack = track;
    if (this.musicWanted) this.syncMusic();
  }

  private stopBufferMusic(fade = 0.3): void {
    const bm = this.bufferMusic;
    const ctx = this.ctx;
    this.bufferMusic = null;
    if (!bm || !ctx) return;
    try {
      const t = ctx.currentTime;
      bm.gain.gain.cancelScheduledValues(t);
      bm.gain.gain.setValueAtTime(Math.max(0.0001, bm.gain.gain.value), t);
      bm.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
      bm.source.stop(t + fade + 0.06);
    } catch {
      // already stopped
    }
  }

  /** Chooses between a baked looping buffer and the procedural synth loop. */
  private syncMusic(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.musicWanted) {
      this.stopBufferMusic(0.25);
      if (this.musicTimer !== null) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      return;
    }
    const wantId = `music_${this.musicTrack}`;
    const buf = this.buffers.get(wantId);
    if (buf) {
      if (this.musicTimer !== null) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      if (this.bufferMusic && this.bufferMusic.id === wantId) return;
      this.stopBufferMusic(0.4);
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = ctx.createGain();
        const vol = getAudioAsset(wantId)?.gain ?? 0.55;
        const t = ctx.currentTime;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.45);
        src.connect(g);
        if (this.musicBus) g.connect(this.musicBus);
        src.start(t);
        this.bufferMusic = { source: src, gain: g, id: wantId };
      } catch {
        this.bufferMusic = null;
      }
    } else {
      // No baked loop for this track: use the procedural synth loop.
      this.stopBufferMusic(0.2);
      this.ensureMusicTimer();
    }
  }

  /** Audio pipeline status for the dev console and tests. */
  status(): { mode: "synth" | "pack" | "pack-loading"; decoded: number; total: number; track: MusicTrack; bufferMusic: string | null; baked: string[] } {
    const mode = this.packTotal === 0 ? "synth" : this.packDecoded > 0 ? "pack" : "pack-loading";
    return {
      mode,
      decoded: this.packDecoded,
      total: this.packTotal,
      track: this.musicTrack,
      bufferMusic: this.bufferMusic ? this.bufferMusic.id : null,
      baked: Array.from(this.buffers.keys()).sort(),
    };
  }

  setSettings(s: Partial<AudioSettings>): void {
    Object.assign(this.settings, s);
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : 0.9, t, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfx, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.settings.music * 0.62, t, 0.05);
  }

  // -------------------------------------------------------------------------
  // Synth primitives
  // -------------------------------------------------------------------------

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    when = 0,
    bus?: GainNode,
    attack = 0.004,
  ): void {
    const ctx = this.ctx;
    const target = bus ?? this.sfxBus;
    if (!ctx || !target) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(target);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(
    dur: number,
    vol: number,
    filterType: BiquadFilterType,
    f0: number,
    f1: number,
    q = 1,
    when = 0,
    bus?: GainNode,
  ): void {
    const ctx = this.ctx;
    const target = bus ?? this.sfxBus;
    if (!ctx || !target || !this.noiseBuf) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, f0), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(target);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  // -------------------------------------------------------------------------
  // SFX
  // -------------------------------------------------------------------------

  sfx(name: SfxName, opts: { pitch?: number; vol?: number } = {}): void {
    if (!this.ctx || this.settings.muted || this.settings.sfx <= 0) return;
    // Throttle identical sounds fired in the same few milliseconds.
    const now = performance.now();
    // Hordes trigger hundreds of hits/kills per second: keep the mix clean with per-sound gaps.
    const gaps: Partial<Record<SfxName, number>> = { shoot: 42, hit: 40, kill: 45, gore: 60, crit: 45, pickup: 40, coin: 45, explosion: 55, hurt: 90, heal: 120 };
    const minGap = gaps[name] ?? 14;
    if (now - (this.lastPlay[name] ?? -1e9) < minGap) return;
    this.lastPlay[name] = now;
    const p = opts.pitch ?? 1;
    const v = opts.vol ?? 1;
    // Prefer the baked binary sample when available; fall back to the synth below otherwise.
    const assetId = sfxAssetId(name);
    if (this.playBuffer(assetId, v * (getAudioAsset(assetId)?.gain ?? 0.9), p)) return;
    switch (name) {
      case "shoot":
        this.tone(760 * p, 260 * p, 0.065, "square", 0.05 * v);
        this.noise(0.045, 0.045 * v, "highpass", 1800 * p, 1200 * p, 0.8);
        break;
      case "shootHeavy":
        this.tone(170 * p, 55 * p, 0.17, "sawtooth", 0.11 * v);
        this.noise(0.13, 0.1 * v, "lowpass", 1100, 260, 1);
        break;
      case "hit":
        this.noise(0.05, 0.075 * v, "bandpass", 1000 * p, 480 * p, 1.6);
        this.tone(320 * p, 170 * p, 0.05, "triangle", 0.045 * v);
        break;
      case "crit":
        this.noise(0.06, 0.085 * v, "bandpass", 1500 * p, 600 * p, 1.8);
        this.tone(1300 * p, 520 * p, 0.09, "square", 0.05 * v);
        break;
      case "kill":
        this.noise(0.26, 0.15 * v, "lowpass", 800, 140, 1);
        this.tone(150, 42, 0.22, "sawtooth", 0.09 * v);
        break;
      case "gore":
        this.noise(0.32, 0.13 * v, "bandpass", 420 * p, 110 * p, 0.7);
        break;
      case "hurt":
        this.tone(230, 65, 0.26, "sawtooth", 0.16 * v);
        this.noise(0.2, 0.13 * v, "lowpass", 600, 180, 1);
        break;
      case "death":
        this.tone(260, 40, 1.1, "sawtooth", 0.18 * v);
        this.noise(1.0, 0.2 * v, "lowpass", 900, 80, 1);
        break;
      case "dash":
        this.noise(0.17, 0.09 * v, "bandpass", 380, 2400, 2.2);
        break;
      case "pickup":
        this.tone(880 * p, 1320 * p, 0.07, "triangle", 0.05 * v);
        break;
      case "coin":
        this.tone(1050 * p, 1500 * p, 0.05, "square", 0.03 * v);
        this.tone(1500 * p, 1900 * p, 0.06, "square", 0.025 * v, 0.045);
        break;
      case "portal":
        this.tone(180, 720, 0.45, "sine", 0.09 * v);
        this.tone(360, 1440, 0.5, "triangle", 0.04 * v, 0.05);
        break;
      case "explosion":
        this.noise(0.5, 0.22 * v, "lowpass", 700, 55, 1);
        this.tone(95, 28, 0.45, "sawtooth", 0.17 * v);
        break;
      case "click":
        this.tone(520, 420, 0.035, "square", 0.035 * v);
        break;
      case "confirm":
        this.tone(440, 660, 0.08, "square", 0.045 * v);
        this.tone(660, 880, 0.08, "square", 0.035 * v, 0.06);
        break;
      case "back":
        this.tone(420, 250, 0.08, "square", 0.04 * v);
        break;
      case "denied":
        this.tone(170, 120, 0.14, "square", 0.06 * v);
        break;
      case "levelup":
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone(f, f * 1.01, 0.16, "triangle", 0.075 * v, i * 0.075);
          this.tone(f / 2, f / 2, 0.16, "square", 0.025 * v, i * 0.075);
        });
        break;
      case "bossRoar":
        this.tone(72, 36, 0.95, "sawtooth", 0.2 * v);
        this.tone(108, 52, 0.9, "square", 0.06 * v, 0.03);
        this.noise(0.85, 0.17 * v, "lowpass", 320, 70, 1.2);
        break;
      case "bossDie":
        this.noise(1.2, 0.26 * v, "lowpass", 900, 45, 1);
        this.tone(120, 24, 1.1, "sawtooth", 0.2 * v);
        [440, 330, 247, 165, 110].forEach((f, i) => this.tone(f, f * 0.5, 0.35, "square", 0.055 * v, 0.15 + i * 0.12));
        break;
      case "heal":
        this.tone(330, 660, 0.26, "sine", 0.085 * v);
        this.tone(495, 990, 0.3, "sine", 0.05 * v, 0.07);
        break;
      case "hellfire":
        this.noise(0.65, 0.2 * v, "bandpass", 280, 2000, 0.8);
        this.tone(110, 50, 0.55, "sawtooth", 0.13 * v);
        break;
      case "equip":
        this.tone(520, 720, 0.06, "triangle", 0.055 * v);
        this.noise(0.045, 0.045 * v, "highpass", 2200, 1500, 0.8);
        break;
      case "buy":
        this.tone(1100, 1500, 0.06, "square", 0.035 * v);
        this.tone(1500, 2000, 0.08, "square", 0.03 * v, 0.06);
        this.noise(0.05, 0.04 * v, "highpass", 3000, 2000, 0.8);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Music: a looping, procedurally scheduled dark industrial groove.
  // -------------------------------------------------------------------------

  startMusic(): void {
    this.musicWanted = true;
    if (!this.ctx) return;
    this.syncMusic();
  }

  stopMusic(): void {
    this.musicWanted = false;
    if (!this.ctx) return;
    this.syncMusic();
  }

  private ensureMusicTimer(): void {
    if (this.musicTimer !== null || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 30);
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    if (ctx.state !== "running") return;
    while (this.nextStepTime < ctx.currentTime + 0.14) {
      this.playStep(this.step, Math.max(this.nextStepTime, ctx.currentTime + 0.01));
      this.step = (this.step + 1) % 32;
      this.nextStepTime += STEP_DUR;
    }
  }

  private playStep(step: number, when: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const delay = Math.max(0, when - ctx.currentTime);
    const bass = BASS_A[step];
    if (bass > 0) {
      // Bass: saw through an enveloped low-pass.
      const t = when;
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(bass, t);
      const sub = ctx.createOscillator();
      sub.type = "square";
      sub.frequency.setValueAtTime(bass / 2, t);
      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.Q.value = 5;
      flt.frequency.setValueAtTime(520, t);
      flt.frequency.exponentialRampToValueAtTime(150, t + 0.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(flt);
      sub.connect(flt);
      flt.connect(g);
      g.connect(bus);
      o.start(t);
      sub.start(t);
      o.stop(t + 0.3);
      sub.stop(t + 0.3);
    }
    if (KICK_STEPS.has(step)) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(42, when + 0.14);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.5, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
      o.connect(g);
      g.connect(bus);
      o.start(when);
      o.stop(when + 0.24);
    }
    if (SNARE_STEPS.has(step)) {
      this.noise(0.14, 0.11, "bandpass", 1900, 900, 0.9, delay, bus);
      this.tone(190, 120, 0.09, "triangle", 0.05, delay, bus);
    }
    if (step % 2 === 0) {
      this.noise(0.035, step % 4 === 2 ? 0.05 : 0.03, "highpass", 6500, 5000, 0.8, delay, bus);
    }
    // Pad chord every two bars.
    if (step % 32 === 0) {
      const chord = CHORDS[(step / 32) % CHORDS.length];
      const dur = STEP_DUR * 32 * 0.98;
      for (const f of chord) {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(f, when);
        o.detune.value = Math.random() * 8 - 4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(0.035, when + 0.9);
        g.gain.linearRampToValueAtTime(0.0001, when + dur);
        o.connect(g);
        g.connect(bus);
        o.start(when);
        o.stop(when + dur + 0.05);
      }
    }
    // Eerie bell every 4 bars.
    if (step === 24) {
      const f = (step / 32) % 2 === 0 ? 880 : 698.46;
      this.tone(f, f * 0.995, 1.1, "sine", 0.03, delay, bus, 0.01);
      this.tone(f * 1.5, f * 1.49, 0.7, "sine", 0.014, delay, bus, 0.01);
    }
  }
}
