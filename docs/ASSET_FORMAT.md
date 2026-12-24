# HELLCUBE — Build-time Cube Asset Pipeline

HELLCUBE is made of cubes. Instead of building every cube in the browser on every load, the **static cube assets are generated at build time and saved as compact binary files**; the game loads and uses those binaries at runtime.

```text
src/gamedata/icon-models.ts ─┐
src/game/models.ts (drawArenaShell) ─┐
src/game/data/acts.ts, layout.ts ────┼─► scripts/gen-assets.ts (Bun, build time)
                                     │       │
                                     │       ├─► dist/assets/icons.hcvx          (HCVX v1 voxel box models)
                                     │       ├─► dist/assets/shells/<act>_<layout>.hcshell  (HCSH v1 cube instances)
                                     │       └─► dist/assets/manifest.json      (index: files, cubes, bytes)
                                     ▼
                         dist/ static site (bundle.js, style.css, assets/, fonts/)
                                     │
                                     ▼
browser boot: src/main.ts ─► AssetLibrary.load("./assets/") ─► App
                                     │
              ┌──────────────────────┴───────────────────────┐
              ▼                                              ▼
 arena shells: renderer.appendRaw(Float32Array)     item icons: 2D iso painter reads HCVX models
 (zero runtime capture; 1 copy per frame)           (no voxel box arrays shipped in bundle.js)
```

If the asset pack is missing or fails to load (for example opening `index.html` without `assets/`), the game still runs: arena shells are captured once per room at runtime with the same builder, and icons fall back to a tiny built-in cube model. Nothing breaks — the binary pack is an optimization and a cleaner pipeline, not a hard dependency.

## What is baked vs. what stays runtime

| Asset | Baked to binary? | Why |
|---|---|---|
| Arena static shell — floor tiles, inlays, walls, gate, banners, towers, obstacles, backdrop, abyss (per act × layout, 3 × 7 = 21 files) | **Yes** (`*.hcshell`) | ~1,250 cubes per room never change during a room. Baking removes ~1,500 hash lookups + ~1,250 cube emissions from every frame. |
| Item / weapon / consumable icon voxel models (23 models, 161 boxes) | **Yes** (`icons.hcvx`) | Pure data; the runtime only needs the boxes to paint a 64 px canvas. The box tables are no longer part of `bundle.js`. |
| Character, enemy, boss and weapon rigs | No (parametric code) | They are animated every frame (walk swing, aim yaw, bob, hit flash, charge lean, casting pose, act palettes, elite crowns…). A rig is a function of entity state, not a static mesh. |
| Flames, embers, spores, floating debris, portal, bullets, particles, decals | No | Animated / dynamic. |
| UI, HUD, fonts | No | DOM/CSS; fonts are static files copied from `public/`. |
| Audio — 4 looping music tracks + 24 SFX (`audio-src/*` → `audio.hcaud`) | **Yes** (`audio.hcaud`) | Compile-time transcode to Ogg Vorbis (or MP3/WAV via env) and pack into one binary; runtime decodes once and plays buffers. Missing ids keep the procedural WebAudio fallback. |
| UI art thumbnails from `docs/reference/` (portraits, act cards, merchant, end screens, banners) | **Yes** (`assets/art/*.jpg`) | `scripts/gen-art.ts` resizes approved reference images to small web JPEGs with ffmpeg; the UI shows them over the voxel-icon fallback and removes them on error if missing. |

## `*.hcshell` — arena static shell (HCSH v1)

One file per act × layout: `assets/shells/<actId>_<layout>.hcshell` (e.g. `1_open.hcshell`, `3_throne.hcshell`). Little-endian.

**Header — 16 bytes**

| Offset | Size | Type | Meaning |
|---|---|---|---|
| 0 | 4 | bytes | magic `HCSH` (`0x48 0x43 0x53 0x48`) |
| 4 | 2 | u16 | format version (`1`) |
| 6 | 1 | u8 | act id (1–3) |
| 7 | 1 | u8 | reserved (0) |
| 8 | 4 | u32 | `cubeCount` |
| 12 | 4 | u32 | reserved (0) |

**Payload — `cubeCount` × 44 bytes (11 × f32 little-endian), exactly the renderer's instance layout**

| Index | Floats | Meaning |
|---|---|---|
| 0–2 | `x, y, z` | cube center in world space (floor top is `y = 0`) |
| 3–5 | `sx, sy, sz` | cube size |
| 6 | `yaw` | rotation around Y in radians |
| 7–9 | `r, g, b` | colour (0..1) |
| 10 | `glow` | emissive amount (0 = lit cube, 1 = feeds bloom) |

Because the payload has the same layout as the renderer's `Float32Array` instance buffer, loading is zero-copy: `new Float32Array(arrayBuffer, 16, cubeCount * 11)` and then `renderer.appendRaw(view)` each frame. The buffer size is always a multiple of 4, so the view is correctly aligned.

**Example header (hexdump of `1_open.hcshell`, 54,356 bytes, 1,235 cubes)**

```text
00000000  48 43 53 48 01 00 01 00  d3 04 00 00 00 00 00 00  |HCSH....Ó.......|
          └ magic ─┘ └ver┘ act  rsv  cubeCount=1235   reserved
00000010  <1235 × 44 bytes of cube instances>
```

## `icons.hcvx` — icon voxel models (HCVX v1)

Little-endian. Models are stored as axis-aligned boxes in model space (x right, y up, z toward the viewer; roughly −1.6…3.2 units), the same coordinate space used by `src/ui/icons.ts` to paint the isometric canvas icons.

**Header — 8 bytes**

| Offset | Size | Type | Meaning |
|---|---|---|---|
| 0 | 4 | bytes | magic `HCVX` (`0x48 0x43 0x56 0x58`) |
| 4 | 2 | u16 | format version (`1`) |
| 6 | 2 | u16 | `modelCount` |

**Directory — `modelCount` entries**

| Size | Type | Meaning |
|---|---|---|
| 1 | u8 | `nameLen` |
| `nameLen` | ASCII | model name (`nailgun`, `hellnail`, `meatgrinder`, `whisk`, `sermon`, `deadweight`, `bonepicker`, `plate`, `blood_flask`, …) |
| 2 | u16 | `boxCount` |
| 4 | u32 | `dataOffset` (bytes from the start of the file) |

**Box data — `boxCount` × 16 bytes per model**

| Offset | Size | Type | Meaning |
|---|---|---|---|
| 0 | 2 | i16 | `x0` × 64 (fixed point 1/64) |
| 2 | 2 | i16 | `x1` × 64 |
| 4 | 2 | i16 | `y0` × 64 |
| 6 | 2 | i16 | `y1` × 64 |
| 8 | 2 | i16 | `z0` × 64 |
| 10 | 2 | i16 | `z1` × 64 |
| 12 | 1 | u8 | red |
| 13 | 1 | u8 | green |
| 14 | 1 | u8 | blue |
| 15 | 1 | u8 | reserved / glow (0 for icons) |

23 models and 161 boxes fit in **2,912 bytes** (about 18 bytes per box including the directory). Hero portrait icons (`data-icon="hero"`) are still generated from the character palette at runtime and are not part of this file.

## `audio.hcaud` — baked audio pack (HCAU v1)

Built by `scripts/compile-audio.ts` (`bun run audio` or as part of `bun run build`) from files in `audio-src/<asset-id>.(ogg|mp3|wav|flac|m4a|opus|aiff)`. Each source is transcoded with `ffmpeg` (music: stereo 44.1 kHz Ogg Vorbis q3; SFX: mono 44.1 kHz Ogg Vorbis q4; `HELLCUBE_AUDIO_CODEC=mp3|wav` switches the target) and packed into a single little-endian binary. All ids, kinds, loop flags and gains come from `src/gamedata/audio.ts`.

**Header — 8 bytes**

| Offset | Size | Type | Meaning |
|---|---|---|---|
| 0 | 4 | ASCII | Magic `HCAU` |
| 4 | 2 | u16 | Version (`1`) |
| 6 | 2 | u16 | Asset count |

**Directory — one entry per asset, immediately after the header**

| Offset | Size | Type | Meaning |
|---|---|---|---|
| 0 | 1 | u8 | `idLen` |
| 1 | `idLen` | ASCII | Asset id (e.g. `music_combat`, `shoot`, `boss_roar`) |
| +0 | 1 | u8 | `kind`: `1` = music, `0` = SFX |
| +1 | 1 | u8 | `loop` (1 = looping music) |
| +2 | 1 | u8 | `codec`: `0` = Ogg Vorbis, `1` = MP3, `2` = PCM WAV |
| +3 | 1 | u8 | reserved (`0`) |
| +4 | 4 | u32 | `byteLength` of the payload |
| +8 | 4 | u32 | `dataOffset` (bytes from the start of the file) |
| +12 | 4 | f32 | `gain` multiplier applied on top of the Options sliders |

Payloads follow the directory back-to-back in directory order. The runtime (`src/engine/audioPack.ts`) validates magic/version/bounds and hands each payload to `decodeAudioData`; undecodable entries are skipped and fall back to the synth for that id only.

With the current `audio-src/` pack: **28 assets (4 music + 24 SFX) · 3.44 MB · codec=ogg**. Without `audio-src/` files the compiler emits nothing and the game uses its procedural WebAudio synth. Prompts for every asset: [`AUDIO_PROMPTS.md`](AUDIO_PROMPTS.md).

## `src/gamedata/models3d.json` — voxel entity rigs + animations

All voxel models (6 Heels, 4 enemies, 3 bosses, 6 signature weapons, 23 item icons, arena props, pickups and power VFX — 54 models, 1,098 parts, 82 animations) live as plain JSON and are edited with the visual modeler (`bun run modeler` → `tools/modeler.html` + `tools/modeler.ts`, served by `scripts/modeler.ts`). Both the game (`src/game/models.ts`) and the modeler compile the same file through `src/game/voxel.ts`; `scripts/gen-assets.ts` bakes the `icon` category into `assets/icons.hcvx`.

```json
{
  "version": 1,
  "models": [
    {
      "id": "heel_heel", "name": "The Heel", "category": "heel", "palette": "heel", "ref": "char-01_the-heel.png",
      "parts": [
        { "id": "torso", "group": "torso", "pos": [0, 1.02, 0], "size": [0.58, 0.5, 0.38], "color": "@armor", "shade": 1, "glow": 0 }
      ],
      "anims": [
        { "name": "idle", "duration": 2.4, "loop": true, "tracks": { "torso": [{ "t": 0, "pos": [0, 0, 0] }, { "t": 0.6, "pos": [0, 0.028, 0] }] } }
      ]
    }
  ]
}
```

- **Coordinates:** local `x` = right, `y` = up, `z` = forward; `pos` is the cube center, `size` its dimensions. `group` is the animation group a part belongs to (e.g. `torso`, `head`, `armL`, `legR`, `cape`, `weapon`, `core`).
- **Colors:** palette roles `@body`, `@armor`, `@accent`, `@glow`, `@skin`, `@bone`, `@tint`, `@core` resolved from the entity palette (Heel palette, act enemy tint, or boss palette), or fixed `#rrggbb`. `shade` multiplies the resolved color, `glow` feeds bloom.
- **Transforms:** `yaw` (degrees) rotates a part around its `pivot` (default model origin). Keyframes interpolate linearly per group: `pos` = translation offset, `scale` = multiplier, `yaw` = extra rotation in degrees (e.g. an `orbit` group with all orbiters sharing the orb pivot spins around it).
- **Runtime animation mapping:** Heels pick `idle` / `walk` / `dash` / `shoot`; enemies pick `idle` / `walk` / `attack` / `windup` / `charge` / `die`; bosses pick `idle` / `walk` / `cast` / `windup` / `charge` / `die`; weapons pick `idle` / `shoot`; arena props/pickups use `idle`; power VFX use `burst` sampled by their short lifetime.
- **Modeler features:** category filters + search, orbit/pan/zoom viewport, isometric camera preset + turntable, click-to-pick parts, part inspector, part add/duplicate/delete, animation list + track/keyframe editor, live palette preview (Heels, acts, arena palettes), reference-art overlay, undo/redo, **Save** writes back to `src/gamedata/models3d.json` (POST `/api/models`).

## `assets/art/` — UI art thumbnails

`scripts/gen-art.ts` converts selected approved images from `docs/reference/` into small JPEG thumbnails (`char-*.jpg`, `boss-*.jpg`, `act-1..3.jpg`, `merchant.jpg`, `end-death.jpg`, `end-victory.jpg`, `title.jpg`). They are referenced by relative URL from `src/ui/screens.ts` / `src/ui/icons.ts` and are always optional: a missing file triggers `onerror` and the voxel icon/gradient fallback remains visible.

## `manifest.json`

Written next to the binaries; fetched first by the runtime (with `cache: "no-cache"`), then all shells and the icon pack are loaded in parallel.

```json
{
  "version": 1,
  "generator": "hellcube-gen-assets v1",
  "shells": {
    "1_open": { "file": "shells/1_open.hcshell", "cubes": 1235, "bytes": 54356, "act": 1, "layout": "open" }
  },
  "icons": { "file": "icons.hcvx", "models": 23, "boxes": 161, "bytes": 2912 },
  "audio": {
    "file": "audio.hcaud",
    "count": 28,
    "bytes": 3520000,
    "codec": "ogg",
    "assets": {
      "music_combat": { "kind": "music", "loop": true, "gain": 0.55, "codec": 0, "bytes": 753000 }
    }
  }
}
```

`audio` is `null` when no audio sources were compiled. Totals at the time of writing: **21 shells · 26,396 cubes · ≈ 1.1 MB**, icons **2.9 KB**, audio **28 assets · ≈ 3.4 MB**, UI art thumbnails **16 JPEGs · ≈ 1.3 MB**.

## Commands

```bash
bun run assets    # regenerate dist/assets (cubes) and print the file table (cubes, bytes)
bun run audio     # compile audio-src/* into dist/assets/audio.hcaud and print the asset table
bun run build     # bundle + copy static files + bake cubes, audio and UI art thumbnails
bun run dev       # rebuild (including assets) on every change + live reload
bun run test      # smoke test: shells 21/21, icons from binary, audio pack loaded/decoded, UI art, arena shell source == "binary"
```

In the dev console:

- `assets` — shows pack status, manifest generator, icon/audio stats and the shell list; when in combat also whether the current arena shell came from `binary` or `runtime`.
- `audio` — audio pipeline status: `mode=pack|pack-loading|synth`, decoded/total buffers, current music track, baked ids.
- `state` — arena line ends with `shell=binary` (or `shell=runtime` if the fallback was used).

## Determinism & versioning

- Obstacle seeds are deterministic per act × layout (`shellSeed(actId, layout)` in `src/game/layout.ts`), so the baked shell and the runtime arena are identical.
- The manifest contains no timestamps: rebuilding the same sources produces byte-identical assets.
- Bump `SHELL_VERSION` (in `src/game/shell.ts`) or the HCVX version byte (in `src/ui/icons.ts` and `scripts/gen-assets.ts`) whenever the layout of a format changes; old files are then rejected and the runtime falls back safely.
- The runtime accepts the pack only when `manifest.version === 1` and every file passes its magic/version/size checks.

## Why not bake the entity models too?

Entity rigs are evaluated from live state every frame (velocity, aim yaw, walk phase, attack state, hit flash, act palette, elite modifier, boss phase). Baking them would mean designing a part/animation format and losing the cheap per-frame parametrisation. A future HCVX v2 could add `parts` (named boxes + pivot + animation channel) if static voxel meshes are ever needed — the current pipeline leaves room for it, and everything static is already binary.
