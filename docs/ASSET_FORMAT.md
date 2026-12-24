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
| Audio | No | Synthesized live with WebAudio. |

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

## `manifest.json`

Written next to the binaries; fetched first by the runtime (with `cache: "no-cache"`), then all shells and the icon pack are loaded in parallel.

```json
{
  "version": 1,
  "generator": "hellcube-gen-assets v1",
  "shells": {
    "1_open": { "file": "shells/1_open.hcshell", "cubes": 1235, "bytes": 54356, "act": 1, "layout": "open" }
  },
  "icons": { "file": "icons.hcvx", "models": 23, "boxes": 161, "bytes": 2912 }
}
```

Totals at the time of writing: **21 shells · 26,396 cubes · ≈ 1.1 MB**, icons **2.9 KB**. The whole `dist/` is ≈ 1.7 MB.

## Commands

```bash
bun run assets    # regenerate dist/assets and print the file table (cubes, bytes)
bun run build     # bundle + copy static files + bake assets
bun run dev       # rebuild (including assets) on every change + live reload
bun run test      # smoke test: checks shells 21/21, icons from binary, arena shell source == "binary"
```

In the dev console:

- `assets` — shows pack status, manifest generator, icon stats and the shell list; when in combat also whether the current arena shell came from `binary` or `runtime`.
- `state` — arena line ends with `shell=binary` (or `shell=runtime` if the fallback was used).

## Determinism & versioning

- Obstacle seeds are deterministic per act × layout (`shellSeed(actId, layout)` in `src/game/layout.ts`), so the baked shell and the runtime arena are identical.
- The manifest contains no timestamps: rebuilding the same sources produces byte-identical assets.
- Bump `SHELL_VERSION` (in `src/game/shell.ts`) or the HCVX version byte (in `src/ui/icons.ts` and `scripts/gen-assets.ts`) whenever the layout of a format changes; old files are then rejected and the runtime falls back safely.
- The runtime accepts the pack only when `manifest.version === 1` and every file passes its magic/version/size checks.

## Why not bake the entity models too?

Entity rigs are evaluated from live state every frame (velocity, aim yaw, walk phase, attack state, hit flash, act palette, elite modifier, boss phase). Baking them would mean designing a part/animation format and losing the cheap per-frame parametrisation. A future HCVX v2 could add `parts` (named boxes + pivot + animation channel) if static voxel meshes are ever needed — the current pipeline leaves room for it, and everything static is already binary.
