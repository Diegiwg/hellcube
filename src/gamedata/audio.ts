// Audio asset manifest shared by the build-time compiler (scripts/compile-audio.ts),
// the runtime pack loader (src/engine/audioPack.ts) and the prompt docs (docs/AUDIO_PROMPTS.md).

export type AudioKind = "music" | "sfx";
export type MusicTrack = "title" | "hub" | "combat" | "boss";

export interface AudioAssetDef {
  id: string;
  kind: AudioKind;
  loop: boolean;
  /** Target duration in seconds (guidance for generation; the compiler keeps whatever length the source has). */
  seconds: number;
  /** Default playback gain (0..1) applied on top of the SFX/Music volume sliders. */
  gain: number;
  /** Short description shown by the dev console and used in the docs. */
  desc: string;
}

/** HCAU v1 codec ids. */
export const AUDIO_CODEC = { OGG: 0, MP3: 1, WAV: 2 } as const;
export const HCAU_VERSION = 1;
export const HCAU_MAGIC = "HCAU";

/** Every audio asset the game knows about. Drop `audio-src/<id>.<ext>` to bake one. */
export const AUDIO_ASSETS: AudioAssetDef[] = [
  // ------------------------------------------------------------------ music (loops)
  {
    id: "music_title",
    kind: "music",
    loop: true,
    seconds: 75,
    gain: 0.6,
    desc: "Title / creation / death: slow, ominous dark-synth loop with a distant bell motif.",
  },
  {
    id: "music_hub",
    kind: "music",
    loop: true,
    seconds: 80,
    gain: 0.55,
    desc: "The Block hub / victory: calm smoky industrial groove for planning and shopping.",
  },
  {
    id: "music_combat",
    kind: "music",
    loop: true,
    seconds: 80,
    gain: 0.6,
    desc: "Map, reward, shop, rest and normal combat: driving 128 BPM industrial synth with bass ostinato.",
  },
  {
    id: "music_boss",
    kind: "music",
    loop: true,
    seconds: 80,
    gain: 0.65,
    desc: "Warden boss fight: heavier 140 BPM, distorted bass, choir stabs, pounding drums.",
  },
  // ------------------------------------------------------------------ sfx
  { id: "shoot", kind: "sfx", loop: false, seconds: 0.09, gain: 0.5, desc: "Default weapon shot: short punchy energy zap with a tiny noise click." },
  { id: "shoot_heavy", kind: "sfx", loop: false, seconds: 0.18, gain: 0.78, desc: "Heavy weapon shot: low cannon thump with a short noise burst." },
  { id: "hit", kind: "sfx", loop: false, seconds: 0.06, gain: 0.55, desc: "Projectile hit on an enemy: short wet slap + low tick." },
  { id: "crit", kind: "sfx", loop: false, seconds: 0.1, gain: 0.68, desc: "Critical hit: bright metallic ping + crunch." },
  { id: "kill", kind: "sfx", loop: false, seconds: 0.28, gain: 0.7, desc: "Enemy killed: wet crunch with a low descending growl." },
  { id: "gore", kind: "sfx", loop: false, seconds: 0.32, gain: 0.58, desc: "Gore splat: squelchy wet noise burst." },
  { id: "hurt", kind: "sfx", loop: false, seconds: 0.28, gain: 1.0, desc: "Player hurt: harsh descending buzz + dull thud." },
  { id: "death", kind: "sfx", loop: false, seconds: 1.1, gain: 1.0, desc: "Player death: long descending roar and collapse." },
  { id: "dash", kind: "sfx", loop: false, seconds: 0.18, gain: 0.8, desc: "Dash: fast airy whoosh sweep." },
  { id: "pickup", kind: "sfx", loop: false, seconds: 0.08, gain: 0.58, desc: "Pickup blip: soft rising chirp." },
  { id: "coin", kind: "sfx", loop: false, seconds: 0.12, gain: 0.48, desc: "Ash / coin pickup: two quick bright metallic blips." },
  { id: "portal", kind: "sfx", loop: false, seconds: 0.5, gain: 0.8, desc: "Portal opens: rising shimmer sweep with an airy tail." },
  { id: "explosion", kind: "sfx", loop: false, seconds: 0.5, gain: 0.9, desc: "Explosion / wall slam: low boom with filtered noise tail." },
  { id: "click", kind: "sfx", loop: false, seconds: 0.04, gain: 0.65, desc: "UI click: tiny soft tick." },
  { id: "confirm", kind: "sfx", loop: false, seconds: 0.14, gain: 0.8, desc: "UI confirm: two-note rising blip." },
  { id: "back", kind: "sfx", loop: false, seconds: 0.09, gain: 0.8, desc: "UI back: two-note falling blip." },
  { id: "levelup", kind: "sfx", loop: false, seconds: 0.55, gain: 0.9, desc: "Level up: rising four-note arpeggio fanfare." },
  { id: "boss_roar", kind: "sfx", loop: false, seconds: 0.95, gain: 1.0, desc: "Boss roar / phase change: deep growling saw roar with rumble." },
  { id: "boss_die", kind: "sfx", loop: false, seconds: 1.2, gain: 1.0, desc: "Boss death: huge explosion with descending distorted tones." },
  { id: "heal", kind: "sfx", loop: false, seconds: 0.32, gain: 0.8, desc: "Heal / Blood Flask: gentle rising shimmer." },
  { id: "hellfire", kind: "sfx", loop: false, seconds: 0.65, gain: 1.0, desc: "Hellfire Flask: whooshing fire burst sweeping upward." },
  { id: "denied", kind: "sfx", loop: false, seconds: 0.14, gain: 0.8, desc: "Denied / not enough Ash: low dull double buzz." },
  { id: "equip", kind: "sfx", loop: false, seconds: 0.07, gain: 0.8, desc: "Equip / temper weapon: short metallic click with a soft chime." },
  { id: "buy", kind: "sfx", loop: false, seconds: 0.14, gain: 0.8, desc: "Purchase: coin clink with a bright chime." },
];

/** SfxName ("shootHeavy") → asset id ("shoot_heavy"). */
export function sfxAssetId(name: string): string {
  return name.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
}

export function getAudioAsset(id: string): AudioAssetDef | undefined {
  return AUDIO_ASSETS.find((a) => a.id === id);
}
