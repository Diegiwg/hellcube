# HELLCUBE — Audio Direction & Prompt Pack (music + SFX)

This pack tells you exactly **what to generate** (with a music/SFX AI or a DAW) and **where to put the files** so the build compiles them into HELLCUBE's binary audio pack. One prompt = one asset. Prompts are in English because most audio AIs are tuned for it.

> **How the game uses audio**
> 1. You generate a track/sound and save it as `audio-src/<asset-id>.<ext>` in the repo root (`.ogg`, `.mp3`, `.wav`, `.flac`, `.m4a`, `.opus`, `.aiff` — any of these; stereo music, mono or stereo SFX).
> 2. `bun run build` (or `bun run audio`) runs `scripts/compile-audio.ts`: it transcodes with ffmpeg (music → stereo 44.1 kHz Ogg Vorbis q3; SFX → mono 44.1 kHz Ogg Vorbis q4; set `HELLCUBE_AUDIO_CODEC=mp3` or `wav` for other browsers/formats), packs everything into `dist/assets/audio.hcaud` (HCAU v1) and records it in `dist/assets/manifest.json`.
> 3. At boot the game loads `audio.hcaud`, decodes each baked buffer once, and plays it via WebAudio buffers. **Nothing is synthesized at runtime for assets that exist in the pack.**
> 4. Assets without a source file simply stay absent from the pack; for those ids only, the engine keeps its old procedural WebAudio synth as a fallback, so partial packs work and the game is never silent.
> 5. In-game: `audio` in the dev console (F2 / `` ` ``) shows `mode=pack|synth`, which assets are baked and which music track is playing. `bun run audio` prints the compile table (id, kind, seconds, bytes, source file).
>
> **Licensing:** use generators/plans that allow commercial use in games, and keep the generated files in `audio-src/` (they are committed to the repo).

## Global sound identity

- **Genre:** dark industrial synth / dungeon-synth / hellish arcade. Think heavy analog-style saw and square basses, tight gated drums, metallic percussion, eerie bells and choirs, low drones, tape-ish grit.
- **Mood:** dirty, mean, playful and fast — a cube-built hell that never takes itself too seriously. 18+ gore-comedy energy, not grimdark solemnity.
- **Instrument palette:** saw/square bass, FM bells, detuned pads, noise snare/hats, kick, metallic hits, choir "aah" stabs, reverse swells, sub drops.
- **No vocals/lyrics** (wordless choir pads are fine). No long fade-ins on loops; music must loop seamlessly.
- **Mastering:** music peaks around −1 dBFS, integrated loudness around −14 LUFS; SFX peak around −1 to −3 dBFS and feel punchy/close. Export WAV or high-quality OGG/MP3, 44.1 kHz.
- **Loops:** music is played with `loop = true`. Make the file a clean loop: start immediately on beat 1 (no intro silence), and end on the exact bar boundary so the tail wraps into the start. 60–90 seconds is ideal.

## Asset list (28 total: 4 music + 24 SFX)

Music tracks (looping):

| Asset id | Plays on | Length | Prompt file |
|---|---|---|---|
| `music_title` | Title, character creation, How to Play, Options, death screen | 60–90 s loop | below |
| `music_hub` | The Block hub, victory screen | 60–90 s loop | below |
| `music_combat` | Map, reward, shop, rest and normal survival rooms | 60–90 s loop | below |
| `music_boss` | Warden boss rooms | 60–90 s loop | below |

SFX (one-shots): `shoot`, `shoot_heavy`, `hit`, `crit`, `kill`, `gore`, `hurt`, `death`, `dash`, `pickup`, `coin`, `portal`, `explosion`, `click`, `confirm`, `back`, `levelup`, `boss_roar`, `boss_die`, `heal`, `hellfire`, `denied`, `equip`, `buy`.

Save files as `audio-src/<id>.<ext>`, for example `audio-src/music_combat.ogg`, `audio-src/shoot.wav`, `audio-src/boss_roar.mp3`.

---

## 1. Music prompts

### `music_title` — title / creation / death · 60–90 s seamless loop · save as `audio-src/music_title.ogg`
```text
Instrumental dark industrial dungeon-synth loop for a hellish voxel roguelike title screen. Slow and ominous, 84 BPM, D minor. Deep analog saw bass drone pulsing on the beat, distant detuned FM bell motif repeating every four bars, cold airy pad chords (Dm – Bb – Gm – A), sparse metallic percussion with a slow heavy kick and soft noise hats, occasional reversed cymbal swells and low rumble. No vocals, no lyrics. Dark, hypnotic, menacing but with a playful arcade sparkle. Seamless loop: starts on beat 1 with no intro silence and ends on the exact bar boundary so it loops cleanly. 60 to 90 seconds, 44.1 kHz stereo, loudness around -14 LUFS, peaks at -1 dBFS.
```

### `music_hub` — The Block hub / victory · 60–90 s seamless loop · save as `audio-src/music_hub.ogg`
```text
Instrumental smoky industrial groove loop for the safe-haven hub of a hellish voxel roguelike. Laid-back but with a crooked grin, 96 BPM, D minor with bluesy bends. Warm round analog bass walking line, dusty lo-fi drum machine with brushed noise snare and swung hats, muted electric-piano style FM chords (Dm9 – G7 – Cm7 – F7), a lonely brass-like synth lead answering in short phrases, soft crackling vinyl texture and distant metal clanks. No vocals, no lyrics. Feels like a shady market at the bottom of Hell where everything has a price. Seamless loop, starts on beat 1, ends exactly on the bar boundary. 60 to 90 seconds, 44.1 kHz stereo, around -14 LUFS, peaks at -1 dBFS.
```

### `music_combat` — map, reward, shop, rest and normal survival rooms · 60–90 s seamless loop · save as `audio-src/music_combat.ogg`
```text
Instrumental driving dark industrial synth loop for fast top-down bullet-hell survival combat in a hellish voxel roguelike. 128 BPM, D minor. Punchy gated saw bass ostinato in sixteenth notes (D – D – F – D – Ab – G), hard four-on-the-floor kick with industrial noise snare on beats 2 and 4, tight sixteenth hi-hats, metallic anvil hits, aggressive detuned square lead stabs, rising filtered noise sweeps every eight bars and a menacing wordless choir pad. Urgent, relentless, arcade energy, a bit dirty and fun. No vocals, no lyrics. Seamless loop: starts on beat 1, no intro, ends on the exact bar boundary. 60 to 90 seconds, 44.1 kHz stereo, around -14 LUFS, peaks at -1 dBFS.
```

### `music_boss` — Warden boss fights · 60–90 s seamless loop · save as `audio-src/music_boss.ogg`
```text
Instrumental heavy boss-fight loop for a hellish voxel bullet-hell roguelike. 140 BPM, D Phrygian / D minor, darker and heavier than the normal combat music. Distorted growling saw bass riff in sixteenths, pounding double-time kick and big gated noise snare, crashing metal percussion, dramatic wordless choir stabs in D minor, low brass-like synth swells, screaming detuned lead in the second half, sub drops on phrase changes. Epic, furious, terrifying but still arcade and fun. No vocals, no lyrics. Seamless loop: starts on beat 1, no intro, ends exactly on the bar boundary. 60 to 90 seconds, 44.1 kHz stereo, around -13 LUFS, peaks at -1 dBFS.
```

---

## 2. SFX prompts

Each prompt is self-contained: one sound, short, punchy, game-ready. Generate mono, trim silence at the start/end, normalize to about −1 dBFS peak.

### `shoot` — default weapon shot · ~0.09 s · save as `audio-src/shoot.wav`
```text
Short punchy retro sci-fi game weapon shot, about 90 milliseconds: quick descending square-wave energy zap from 760 Hz down to 260 Hz with a tiny high-passed noise click on top. Dry, crisp, punchy, arcade style, no tail, no reverb, mono.
```

### `shoot_heavy` — heavy weapon shot · ~0.18 s · save as `audio-src/shoot_heavy.wav`
```text
Heavy cannon shot for a chunky voxel gun, about 180 milliseconds: low sawtooth thump dropping from 170 Hz to 55 Hz, layered with a short low-passed noise burst and a subtle click transient. Weighty, meaty, dry, arcade style, no reverb, mono.
```

### `hit` — projectile hits an enemy · ~0.06 s · save as `audio-src/hit.wav`
```text
Short wet impact sound for a projectile hitting a cube creature, about 60 milliseconds: band-passed noise slap around 900 Hz dropping to 480 Hz plus a tiny low triangle tick. Crisp, squishy, satisfying, dry, no reverb, mono.
```

### `crit` — critical hit · ~0.10 s · save as `audio-src/crit.wav`
```text
Critical hit sound for an arcade game, about 100 milliseconds: bright metallic ping sliding from 1300 Hz to 520 Hz on a square wave with a crunchy band-passed noise snap. Sharp, rewarding, punchy, dry, no reverb, mono.
```

### `kill` — enemy killed · ~0.28 s · save as `audio-src/kill.wav`
```text
Enemy death sound for a gory arcade roguelike, about 280 milliseconds: wet low-passed noise crunch sliding from 800 Hz to 140 Hz layered with a short descending sawtooth growl from 150 Hz to 42 Hz. Chunky, squelchy, satisfying, no long tail, mono.
```

### `gore` — gore splat · ~0.32 s · save as `audio-src/gore.wav`
```text
Wet gore splat sound, about 320 milliseconds: squelchy band-passed noise burst sweeping down from about 420 Hz to 110 Hz with a soft initial thud. Gross, juicy, cartoony horror, dry, no reverb, mono.
```

### `hurt` — player hurt · ~0.28 s · save as `audio-src/hurt.wav`
```text
Player damage sound for an arcade roguelike, about 280 milliseconds: harsh descending sawtooth buzz from 230 Hz to 65 Hz with a dull low-passed noise thud. Painful, attention-grabbing, slightly distorted, dry, no reverb, mono.
```

### `death` — player death · ~1.1 s · save as `audio-src/death.wav`
```text
Player death sound, about 1.1 seconds: long collapsing sawtooth tone falling from 260 Hz to 40 Hz with a wide low-passed noise wash fading from 900 Hz to 80 Hz and a soft final thump. Dramatic, heavy, slightly comedic doom, mono.
```

### `dash` — dash whoosh · ~0.18 s · save as `audio-src/dash.wav`
```text
Fast dash whoosh, about 180 milliseconds: airy band-passed noise sweeping upward from 380 Hz to 2400 Hz with a tight envelope. Quick, slick, arcade style, dry, mono.
```

### `pickup` — pickup blip · ~0.08 s · save as `audio-src/pickup.wav`
```text
Soft pickup blip, about 80 milliseconds: gentle rising triangle wave chirp from 880 Hz to 1320 Hz. Pleasant, light, short, arcade style, mono.
```

### `coin` — Ash / coin pickup · ~0.12 s · save as `audio-src/coin.wav`
```text
Classic coin pickup sound, about 120 milliseconds: two quick bright square-wave blips, first 1050 to 1500 Hz then 1500 to 1900 Hz. Crisp, sparkly, satisfying, arcade style, mono.
```

### `portal` — portal opens · ~0.5 s · save as `audio-src/portal.wav`
```text
Magical portal opening sound, about 500 milliseconds: rising sine sweep from 180 Hz to 720 Hz layered with a shimmering triangle sweep from 360 Hz to 1440 Hz and a soft airy tail. Ethereal, inviting, sci-fi arcade, mono.
```

### `explosion` — explosion / wall slam · ~0.5 s · save as `audio-src/explosion.wav`
```text
Explosion sound, about 500 milliseconds: low-passed noise burst sweeping from 700 Hz down to 55 Hz with a deep sawtooth boom dropping from 95 Hz to 28 Hz. Big, punchy, dry-ish with a short natural tail, arcade style, mono.
```

### `click` — UI click · ~0.04 s · save as `audio-src/click.wav`
```text
Tiny UI click, about 40 milliseconds: soft square-wave tick from 520 Hz to 420 Hz. Clean, subtle, not annoying when clicked repeatedly, mono.
```

### `confirm` — UI confirm · ~0.14 s · save as `audio-src/confirm.wav`
```text
UI confirm sound, about 140 milliseconds: two-note rising square-wave blip, 440 to 660 Hz then 660 to 880 Hz. Snappy, positive, retro arcade menu style, mono.
```

### `back` — UI back · ~0.09 s · save as `audio-src/back.wav`
```text
UI back / cancel sound, about 90 milliseconds: two-note falling square-wave blip from 420 Hz down to 250 Hz. Soft, short, retro arcade menu style, mono.
```

### `levelup` — level up · ~0.55 s · save as `audio-src/levelup.wav`
```text
Level-up fanfare, about 550 milliseconds: quick rising four-note arpeggio on bright triangle waves (C5, E5, G5, C6) with a soft square octave underneath. Triumphant, sparkly, retro arcade style, mono.
```

### `boss_roar` — boss roar / phase change · ~0.95 s · save as `audio-src/boss_roar.wav`
```text
Monstrous boss roar, about 950 milliseconds: deep growling sawtooth sliding from 72 Hz down to 36 Hz layered with a gritty square wave from 108 to 52 Hz and a low-passed noise rumble sweeping from 320 Hz to 70 Hz. Huge, terrifying, slightly distorted, mono.
```

### `boss_die` — boss death · ~1.2 s · save as `audio-src/boss_die.wav`
```text
Huge boss death explosion, about 1.2 seconds: massive low-passed noise blast from 900 Hz to 45 Hz, deep sawtooth boom from 120 Hz to 24 Hz, followed by a descending cascade of distorted square tones falling from 440 Hz down to 110 Hz. Epic, crunchy, arcade style, mono.
```

### `heal` — heal / Blood Flask · ~0.32 s · save as `audio-src/heal.wav`
```text
Healing sound, about 320 milliseconds: gentle rising sine shimmer from 330 Hz to 660 Hz layered with a second sine from 495 Hz to 990 Hz a moment later. Warm, soothing, magical, soft tail, mono.
```

### `hellfire` — Hellfire Flask · ~0.65 s · save as `audio-src/hellfire.wav`
```text
Hellfire burst sound, about 650 milliseconds: big whooshing band-passed noise sweep from 280 Hz up to 2000 Hz layered with a low sawtooth roar sliding from 110 Hz to 50 Hz. Fiery, aggressive, dramatic, mono.
```

### `denied` — denied / not enough Ash · ~0.14 s · save as `audio-src/denied.wav`
```text
Denied / error buzz, about 140 milliseconds: low dull square-wave double buzz from 170 Hz down to 120 Hz. Blunt, slightly annoyed, short, retro UI style, mono.
```

### `equip` — equip / temper weapon · ~0.07 s · save as `audio-src/equip.wav`
```text
Quick equip sound, about 70 milliseconds: short metallic click transient with a tiny rising triangle chime from 520 Hz to 720 Hz and a soft high-passed noise tick. Crisp, satisfying, subtle, mono.
```

### `buy` — purchase · ~0.14 s · save as `audio-src/buy.wav`
```text
Purchase sound, about 140 milliseconds: two bright coin-like square blips (1100 to 1500 Hz, then 1500 to 2000 Hz) with a soft high-passed noise clink. Cheerful, crisp, arcade shop style, mono.
```

---

## 3. Generating & compiling workflow

1. Copy one prompt block into your music/SFX AI (Suno, Udio, Stable Audio, MusicGen, ElevenLabs SFX, AudioGen, Riffusion, or record it yourself in a DAW).
2. Pick the best take. For loops, trim to a whole number of bars if the tool adds silence.
3. Save it as `audio-src/<asset-id>.<ext>` using the exact ids from the table above.
4. Run `bun run audio` to compile and inspect the table (id, kind, seconds, bytes, source) or `bun run build` for the full build. You can check the browser with the dev console `audio` command.
5. Iterate: replace a file, rebuild, reload. Only the changed assets need regenerating.

### Mixing notes & troubleshooting

- **Volume balance** is handled per asset by the `gain` values in `src/gamedata/audio.ts` (music 0.55–0.65, big SFX 0.9–1.0, small UI ticks 0.65–0.8) on top of the Music/SFX sliders in Options. If a generated sound is much louder/quieter than the rest, normalize the file itself.
- **Loop clicks/gaps:** most music AIs add a short fade or silence. Trim so the file starts right on the first transient and ends on the bar line; avoid fade-outs. Ogg Vorbis is gapless; MP3 adds a few ms of padding (use `HELLCUBE_AUDIO_CODEC=ogg` for loops if you care).
- **Codec fallback:** the default compile target is Ogg Vorbis (Chrome, Edge, Firefox, Brave, Opera). Safari/iOS do not decode Ogg in `decodeAudioData`; build with `HELLCUBE_AUDIO_CODEC=mp3` (or `wav`) for those browsers — anything without a decodable buffer falls back to the procedural synth automatically.
- **ffmpeg missing?** The compiler needs `ffmpeg` and `ffprobe` on PATH (present on GitHub's ubuntu runners). Without them no audio pack is produced and the synth fallback stays active.
- **No audio-src folder yet?** Nothing breaks: `bun run build` prints `[audio] no audio-src files — procedural WebAudio fallback active`.

See [`ASSET_FORMAT.md`](ASSET_FORMAT.md) for the HCAU v1 binary layout.
