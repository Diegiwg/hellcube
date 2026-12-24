# HELLCUBE

**A cube-built bullet-hell roguelike for the browser.** Descend through three circles of Hell, dodge walls of glowing cube bullets, turn demons into confetti, hoard questionable loot, and die a lot. Then come back stronger.

Everything you see in combat is assembled from cubes (WebGL2). Static arena shells, item icons, UI art thumbnails and the audio pack are baked at build time into compact binaries (`dist/assets/`), while the game keeps procedural fallbacks for anything missing — no hand-made sprites or recordings are required.

> **18+ mature content:** gore, blood, profanity and dark humour. No explicit sexual content.

---

## What is in the game (v0.1)

- **Two modes**
  - **Campaign** — create a Heel (roster character + 2 traits + 8 attribute points), keep levels, gear, stash and Ash across runs, unlock later circles, and raise **Torment** after every victory for extra difficulty. Every level-up opens a mandatory attribute-choice modal and pauses combat: nothing is assigned automatically, the player picks which stat to raise (attributes cap at 15, so all 30 levels stay spendable).
  - **Roguelike Run** — pick a Heel, no meta progression, **no XP, no levels and no bag**: every item you take immediately changes your Heel for that run (weapons replace your gun, armor and trinkets stack permanently). **Ash** is run-only currency spent at markets (items, flasks, Blood Bath heals) and also powers the Gravedigger's Bone Picker (+1% damage per 20 Ash carried, up to +60%). Clear all three circles or lose everything.
- **6 playable Heels**, each with a passive, a palette and a **unique signature weapon** that defines how they build:

| Heel | Passive | Signature weapon & perk |
|---|---|---|
| **The Heel** | Second Wind: survive one killing blow per run (25% HP) | **Hell Nail** — *Showstopper*: every 6th shot deals ×2.6 damage, pierces +2 and is a guaranteed crit |
| **The Butcher** | Bloodthirst: heal 2 HP per kill, +10% max HP, −6% speed | **Meat Grinder** — *Execute*: 7 pellets, ×1.8 damage to enemies below 35% HP |
| **The Knife** | Paper Cut: −35% dash cooldown, +15% speed, +10% fire rate, −15% max HP | **Barber's Whisk** — *Afterimage*: for 0.85s after a dash every shot is a guaranteed crit with +35% projectile speed |
| **The Preacher** | Wrath: +10% crit chance, +50% crit damage | **Sermon** — *Hexed*: homing triple shot marks enemies for 2.5s, they take +22% damage from every source |
| **The Sack** | Meat Shield: +30% max HP, +8% armor, −12% speed | **Dead Weight** — *Dead Weight*: heavy piercing slug that staggers non-boss enemies for 0.55s |
| **The Gravedigger** | Bone Collector: +50% Ash, +2.5 pickup radius, +10% fire rate, −10% damage | **Bone Picker** — *Greedy*: +1% damage per 20 Ash carried (max +60%), kills drop +1 extra Ash cube |

- **Loot builds around your Heel** — weapons that drop as rewards, in markets or from the hub merchant are always **your Heel's own signature weapon** at a higher item level and rarity with random affixes, while armor, trinkets and consumables add generic and build-defining stats on top. There is no reason to swap to another character's gun: your kit *is* the build.
- **12 traits** with real trade-offs (Glass Cannon, Leech, Berserker, Sadist, Ascetic, …).
- **3 acts** with distinct palettes, backdrops and bosses: **The Bone Yard** (The Butcher), **The Gilded Maw** (The Glutton), **The Throne of Cubes** (The Crowned).
- **Dynamic arenas** — every room rolls a layout (Open Pit, Colonnade, The Gate, The Cage, Long Lanes, Pyre Ring, The Throne) and battle/elite rooms can roll a **room modifier** (Blood Frenzy, Ember Rain, Swarm, Glass Bodies, Blood Tax).
- **Enemies & bosses** — Pit Grunt, Bile Spitter, Meat Brute, Hex Wisp, elite modifiers (Frenzied, Armored, Volatile, Giant) and three multi-phase bullet-hell bosses with adds, spirals, gap rings, aimed fans, charges and wall slams.
- **Smart(er) enemies** — grid flow-field pathfinding around walls and pillars, line-of-sight checks (shooting and auto-aim never work through walls), and a **squad command system**: bosses, brutes and elites command lower-ranked enemies with orders like RUSH, FLANK, HOLD, CIRCLE, SPREAD and REGROUP (visible as a diamond over the commander and coloured pips over squad members).
- **Torment with rules** — each Torment level adds +16% HP, +12% damage, +5% bullet speed and tighter pack pacing; Torment 2+ adds elites to packs and Torment 4+ guarantees a room modifier in every survival room.
- **Telemetry** — finished runs are aggregated locally in `localStorage` (deaths by act/node, weapons, perks, items, DPS) and readable from the dev console with `telemetry`.
- **Performance-minded** — object pools for bullets, shots, particles, floating texts, pickups and enemies; static room geometry loaded from baked binary files; single reusable model transform context; preallocated navigation grid; HUD updated in place. Includes a toggleable **Performance Overlay**.
- **Build-time asset pipeline** — during `bun run build` the static arena shells (21 files, one per act × layout, ~26k cubes), item icon voxel models (23 models, 161 boxes), UI art thumbnails (from `docs/reference/`) and the audio pack (`audio-src/*` → `audio.hcaud`, HCAU v1) are generated and saved as compact binaries in `dist/assets/`. The browser loads them at boot; if any asset is missing the game falls back to runtime generation / procedural synth. Formats & tooling: [`docs/ASSET_FORMAT.md`](docs/ASSET_FORMAT.md), [`docs/AUDIO_PROMPTS.md`](docs/AUDIO_PROMPTS.md).
- **Everything is a data-driven voxel model + visual modeler** — `src/gamedata/models3d.json` holds **54 models / 1,098 parts / 82 animations**: 6 Heels, 4 enemies, 3 Wardens, 6 signature weapons, 23 item icons, arena props (flames, braziers, pillars, runes, banners), pickups (Ash, Blood Heart) and power VFX (dash shockwave, Hex detonation, Purge burst, Surge warning, Blood Rush aura). Keyframe animations (idle, walk, dash, shoot, attack, windup, charge, cast, die, burst) are evaluated by `src/game/voxel.ts`. The in-repo **HELLCUBE Modeler** (`bun run modeler`) has category filters + search, orbit/isometric viewport, turntable, click-to-pick parts, part inspector, animation/keyframe editor, palette preview (all 6 Heels / 3 acts including arena palettes) and reference-art overlay, and saves straight back to the JSON the game uses (icons bake into `icons.hcvx` from the same file).
- **Loot** — 6 signature Heel weapons (plus legacy bases usable via dev tools), 4 armors, 6 trinkets, 2 consumables, 5 rarities (Common → Cursed), item levels, random affixes, procedural names, selling, markets, treasure caches and bonfires (heal or permanently temper your weapon).
- **Branching act maps** — 8 depths per act with battles, elites, markets, bonfires, caches, **altars** and the Warden; every run starts on the single centre node and branches upward. Battle and elite rooms are **timed survival onslaughts**: true hordes (50–140+ enemies on screen at once, with ranged bullet patterns layered on top) never stop spawning until the clock hits 0:00, then the remaining pack is purged and the gate opens. Boss rooms stay kill-the-Warden.
- **Active survival objective** — kills fill a **PURGE** meter; when full it burns seconds off the survival clock, so fighting the horde is a real way to win, not just survive. Every ~15s a **SURGE!** spawns a coordinated ranged pack led by an elite, so danger comes in readable spikes. Rapid kills build a **RAMPAGE streak** (MASSACRE → CARNAGE → HELL UNLEASHED) shown in the HUD. Boss health bars mark the two phase thresholds.
- **Run perks (triggered abilities)** — 10 build-defining perks (Shrapnel Crits, Impact Dash, Hex Detonation, Blood Rush, Cornered Rat, Grave Harvest, Bloodletter, Quick Hands, Point Blank, Last Stand) offered as reward cards, from elites/caches and at altars. Perks stack for the run and appear as HUD chips, in the character sheet and in the end-of-run build snapshot.
- **Reward decisions** — item cards show **stat deltas vs your current build** (`IF EQUIPPED` / `NOW`), rewards sometimes offer two items of the same slot, and elite/cache rooms frequently include a perk card.
- **Distinct bosses** — each Warden has a signature pattern (Butcher's blade-line **Cleave**, Glutton's bullet-eating **Devour**, Crowned's counter-rotating **Mirror** spirals) and every pattern is preceded by a visible **cast telegraph** on the floor.
- **Game feel** — hit-stop, screen shake (toggleable), knockback, critical hits, floating damage numbers, blood decals, gibs, dash afterimages, HDR bloom, baked SFX/music pack (4 looping tracks + 24 SFX, with a procedural WebAudio fallback) and a dark pulsing soundtrack.
- **Input** — keyboard + mouse and gamepad (standard mapping), with full UI navigation on both, plus **Auto Shoot** and **Aim Assist** options that can be disabled for fully manual aim + fire.
- **Accessibility & QoL** — screen shake, damage numbers, reduce-flashes toggle, full keyboard + gamepad navigation with visible focus, scalable UI, auto-pause when the tab is hidden, and a “Descend Again” shortcut on the campaign death screen.
- **In-game dev console** — freeze, frame stepping, timescale, god mode, spawning, item generation, jumping into rooms and more (see below).
- **Agent skills** — a curated game-dev/UI/roguelike skill set lives in `.opencode/skills/` and the full GameSkill pack is installed locally in `.agents/skills/`; see [`docs/SKILLS.md`](docs/SKILLS.md).
- **Persistence** — campaign and settings are saved in `localStorage`.
- **Verification** — `bun run test` (critical-path smoke suite) and `bun run fullgame` (automated full-campaign playthrough with retained screenshots and a QA report; see `docs/STUDIO_PRINCIPLES.md` for the checks adopted from the Claude Code Game Studios analysis).

---

## Quick start

Requirements: [Bun](https://bun.sh) (1.2+). A browser with WebGL2 (recent Chrome, Edge, Firefox or Safari).

```bash
bun install
bun run dev        # dev server with rebuild + live reload (default http://localhost:3000, override with PORT=3210)
```

Other scripts:

```bash
bun run build      # production build into dist/ (bundle + static files + baked assets/audio/art)
bun run assets     # regenerate dist/assets only and print the cube/byte table
bun run audio      # compile audio-src/* into dist/assets/audio.hcaud and print the asset table
bun run modeler    # open the visual 3D voxel modeler/editor (default http://localhost:3220)
bun run preview    # serve dist/ locally (default http://localhost:4173)
bun run typecheck  # tsc --noEmit
bun run test       # build + headless-Chrome smoke test (needs python3 + playwright + chrome)
bun run fullgame   # automated full campaign run with a gamepad bot, screenshots and QA report
```

The build output in `dist/` is a completely static site (`index.html`, `bundle.js`, `style.css`, fonts, favicon) — drop it on any static host.

---

## Controls

| Action | Keyboard + Mouse | Gamepad (standard mapping) |
|---|---|---|
| Move | `W` `A` `S` `D` | Left stick |
| Aim | Mouse (or arrow keys — aiming never fires) | Right stick (aims only) |
| Fire | Left mouse button | `RT` |
| Dash (i-frames) | `Space` / `Shift` | `A` |
| Blood Flask (heal 35%) | `Q` | `B` |
| Hellfire Flask (AoE + clears bullets) | `F` | `LB` |
| Character / Inventory overlay (also opens and toggles from the map and markets) | `I` | `Y` |
| Pause overlay (Character tab) | `Esc` / `P` | `Start` |
| Menus | Arrows / `WASD` + `Enter` / `Space`, `Esc` back | D-pad / left stick + `A`, `B` back |
| Overlay tabs | `E` next / `Q` previous | `RB` or `RT` next · `LB` or `LT` previous |
| Dev console | `F2` or `` ` `` | — |

**Combat assists (Options → Combat Assists)**

- **Auto Shoot (default ON):** fires automatically toward your aim; on a gamepad with the right stick idle it locks onto the nearest enemy. Turn it OFF and you fire only with LMB / RT.
- **Aim Assist (default ON):** softly bends your aim toward nearby enemies. Turn it OFF for raw aim.
- With **both OFF** the game is fully manual: right stick aims, RT fires, mouse aims, LMB fires.

**Gamepad notes:** browsers only expose the Gamepad API after the page has received a click or key press — click the page once, then press any button on the pad. The Options screen shows whether a gamepad is detected. As soon as a gamepad is detected/connected the button prompts and controls switch to gamepad glyphs; pressing a key or moving the mouse switches them back. UI focus only shows the gold focus ring for keyboard/gamepad navigation.

---

## How a run works

1. **Map** — each act is a branching map of 8 depths. Every run starts at the single centre node; available nodes pulse, pick your route.
2. **Combat** — battle and elite rooms are **SURVIVE** onslaughts: horde packs keep spawning (telegraphed by red squares), filling the arena with dozens to 140+ enemies and layered bullet patterns, until the timer reaches 0:00. Then the rest of the pack is purged and the cyan portal opens. Boss rooms are kill-the-Warden instead.
3. **Reward** — pick 1 of 3 items, sometimes a **perk** card, or skip for extra Ash. Cards show stat deltas vs your current build. Rarity goes Common → Uncommon → Rare → Epic → Cursed; Cursed items are stronger but carry a drawback. Campaign: items go to your bag. Roguelike: items apply immediately — weapons replace your gun, armor/trinkets stack permanently on your Heel.
   - **Altar** — a blood bargain node: take a permanent run perk for 25% of your current HP, or walk away with Ash.
4. **Market** — buy gear and flasks, soak in a Blood Bath (40% HP heal, once per market). Campaign also sells from your bag; in roguelike purchases modify your Heel right away and there is nothing to sell.
5. **Bonfire** — heal 45% HP or permanently give your equipped weapon +8% damage.
6. **Boss** — every act ends with a three-phase Warden. Clearing it advances to the next circle and heals 25% HP.
7. **Death** — Campaign: you keep gear, levels, stash and 80% of your carried Ash. Roguelike: run over.
8. **The Block (hub)** — spend attribute points, equip and sell loot, buy from the market, choose your starting circle (once unlocked) and descend again.

Damage formula (for tinkerers): `weapon.damage × (1 + 0.06 × (Might − 5)) × (1 + damagePct)`, crits multiply by `1.5 + critMult`. Vitality adds `14` max HP per point; Agility adds `+2.5%` move speed and `−3.5%` dash cooldown per point; Guile adds `+1.5%` crit chance and `+2.5%` Ash per point.

---

## Dev console

Press `F2` or `` ` `` anywhere (except while typing in another field). Type `help` for the full list. Commands are also callable from code via `window.__HC__.devExec("…")`.

| Command | Effect |
|---|---|
| `freeze [on\|off\|toggle]` | Freeze / unfreeze the simulation |
| `tick [n]` / `step [n]` | Advance `n` simulation frames immediately (combat) or while frozen |
| `speed <x>` | Simulation speed multiplier (0.05–8) |
| `god [on\|off]` | Invulnerability |
| `heal` · `hurt <n>` | Heal to full / take damage |
| `kill` · `clear` · `wave` · `bullets` | Kill all enemies / instantly clear room / finish the survival timer / clear enemy bullets |
| `timer <seconds>` | Set the remaining survival time in a survival room |
| `spawn <grunt\|spitter\|brute\|wisp\|boss> [elite]` | Spawn an enemy |
| `dmg <n>` | Damage all enemies |
| `ash <n>` · `xp <n>` · `level [n]` · `points <n>` | Progression shortcuts |
| `attr <might\|vitality\|agility\|guile> <n>` | Change an attribute |
| `give <weapon\|armor\|trinket\|random\|baseId> [rarity] [ilvl]` | Generate an item into your bag (e.g. `give hexorb epic 10`) |
| `consume <blood\|hellfire> [n]` | Add consumables |
| `room <battle\|elite\|boss> [act] [depth]` | Jump straight into an arena |
| `kit <heel> [act] [depth]` | Restart a roguelike arena as a specific Heel (`heel`, `butcher`, `knife`, `preacher`, `sack`, `gravedigger`) |
| `node <battle\|elite\|boss\|treasure\|shop\|rest> [depth] [act]` | Jump straight to a room screen |
| `goto <title\|hub\|map\|roguelike\|create>` | Navigate screens |
| `nextact` · `win` · `die` | Skip to the next act / force victory / force death |
| `tp <x> <z>` | Teleport the player |
| `perf [on\|off\|toggle\|reset]` | Toggle the performance overlay / print a perf snapshot / reset its window |
| `assets` | Show the baked binary asset pack status (shells, icon models, audio pack, current shell source) |
| `audio` | Show audio pipeline status (baked pack vs procedural synth, decoded buffers, current music track) |
| `perk [id\|list]` | List run perks or grant one to the current run |
| `telemetry [reset]` | Show or reset aggregated run telemetry |
| `state` | Print current state |

Signature weapon ids: `hellnail`, `meatgrinder`, `whisk`, `sermon`, `deadweight`, `bonepicker`. Legacy weapon ids: `nailgun`, `scattergun`, `repeater`, `handcannon`, `hexorb`. Gear ids: `plate`, `leather`, `harness`, `rags`, `sigil`, `fang`, `coin`, `heart`, `feather`, `die`. Rarities: `common`, `uncommon`, `rare`, `epic`, `cursed`.

---

## Performance & rendering (GPU vs CPU)

HELLCUBE renders with **WebGL2 on the GPU**; the CPU runs the simulation and packs cubes into one instanced buffer per frame.

**GPU side (one draw call for the whole world):**
- A unit cube (36 vertices) is drawn with `drawArraysInstanced`. Each instance carries position, size, yaw, colour and an emissive flag.
- Scene pass → RGBA16F HDR target when `EXT_color_buffer_float` is available (RGBA8 fallback) → bright-pass at half resolution → 2× separable Gaussian blur ping-pong → composite pass with ACES filmic tonemap, saturation, vignette, damage flash and film grain.
- Lighting is a cheap directional + hemisphere model with distance haze; emissive cubes feed the bloom. All cubes — floor, walls, torches, characters, enemies, bullets, gore, portal, backdrop — share this single pipeline.

**CPU side (measured by the overlay):**
- `simulation` — arena update: player, enemy AI, flow field, squads, bullets, particles, collisions.
- `cube building` — turning the frame into cube instances. Static room geometry (floor, walls, obstacles, backdrop bodies) is captured **once per room** into a `Float32Array` and appended raw every frame; only animated flames, ambient embers, entities, VFX and decals are emitted per frame.
- `GL submit` — the JavaScript cost of issuing the 5 GPU passes (the GPU work itself happens asynchronously).
- `HUD / UI` — DOM HUD text/bars, floating numbers, overlays, focus handling.

**Allocation discipline (arena-style):**
- Object pools with free lists: enemy shots, enemy bullets, pickups, particles, floating texts, non-boss enemies.
- Particles and floating texts use ring overwrite at capacity instead of shifting arrays.
- Arrays are compacted in place (no `filter()` per frame).
- One shared `ModelCtx` for all entity models; no per-entity allocations while drawing.
- `NavGrid` preallocates its blocked/dist/direction arrays and a binary heap; rebuilding allocates nothing.
- The renderer preallocates a single `Float32Array` instance buffer (26 000 cubes) and one GPU buffer per target.

**Performance Overlay** (Options → Gameplay → *Performance Overlay*, or `perf on` in the dev console):
- FPS now/average, **1% low** and **0.1% low** (mean of the slowest 1% / 0.1% frames in the rolling window), worst/best frame, jank % (frames > 33 ms) and a frame-time graph with 16.7 ms / 33.4 ms guide lines.
- CPU total (ms and % of frame) with the breakdown above, plus the GPU renderer string, draw resolution/HDR/passes, cube count and scene entity counts.
- A **bottleneck verdict**: if CPU work is ≥ 65% of the frame time it names the heaviest CPU segment; if frames are slow while CPU is light it reports GPU/vsync-bound (in headless tests the GPU string is *SwiftShader*, a software rasterizer, which is why the overlay reports low FPS there while CPU stays around 1–3 ms).

The dev console `perf` command prints the same snapshot as text (useful for automated tests and bug reports).

---

## Enemy AI, navigation & squads

- **Line of sight:** segments vs obstacle AABBs (`segmentBlocked`). Auto-target and aim assist skip enemies behind walls; spitters and wisps only fire with line of sight; homing shots ignore hidden targets.
- **Flow-field pathfinding:** a 0.5-unit grid (49×29) is rebuilt with Dijkstra only when the player moves to a different cell. Every enemy reads `nav.dirAt(x, z)` when its straight path is blocked, so grunts, brutes, spitters and wisps walk around pillars and walls instead of grinding against them. Corner cutting is forbidden and obstacles are inflated by the enemy radius.
- **Charging** brutes and bosses slam into obstacles and get stunned/damaged-state feedback instead of passing through them.
- **Squad command hierarchy:** ranks — grunt 1, spitter/wisp 2, brute 3, elite +2, boss 9. Any living unit with rank ≥ 3 is a commander; lower-ranked units within 12 units are assigned to the nearest commander.

| Order | Issued by | Effect |
|---|---|---|
| `RUSH!` | boss (phase 3), brute, elite grunt | Squad charges faster in a straight line (flow field around walls). |
| `FLANK!` | boss (phase 2), brute, elite grunt | Grunts swing wide to points beside the player relative to the commander's approach line. |
| `HOLD!` | boss (phase 2), spitter commander | Spitters keep 5–8 units away, strafe, and volley-fire in sync. |
| `CIRCLE!` | wisp commander | Wisps orbit at a wider radius in a shared direction. |
| `SPREAD!` | boss (phase 1 / 3) | Adds surround the player from every side. |
| `REGROUP!` | derived for grunts under HOLD | Grunts pull back to the commander. |

Commanders show a floating diamond in the order colour (gold when idle), squad members show a small coloured pip, and orders are announced as floating text over the commander. Orders adapt per unit type (spitters never flank, wisps always circle, grunts regroup).

---

## Project structure

```text
hellcube/
├─ index.html                 static shell
├─ public/                    favicon + self-hosted fonts (Bungee, Rubik)
├─ scripts/                   build.ts, dev.ts (live reload), serve.ts, gen-assets.ts (cube baker), compile-audio.ts (HCAU baker), gen-art.ts (UI thumbnails), modeler.ts (modeler server)
├─ tools/                     modeler.html + modeler.ts — visual voxel model/animation editor (part inspector, keyframes, palettes, reference overlay)
├─ audio-src/                 generated/recorded audio sources (music_*.ogg, *.wav) baked into audio.hcaud
├─ src/
│  ├─ main.ts                 boot + WebGL2 error fallback
│  ├─ app.ts                  state machine, input routing, focus/navigation, dev commands, screens orchestration
│  ├─ style.css               full UI + HUD styling
│  ├─ engine/
│  │  ├─ renderer.ts          WebGL2 instanced cube renderer, HDR scene target, bloom, ACES tonemap, capture/appendRaw
│  │  ├─ assets.ts            runtime AssetLibrary (loads baked shells + icon pack, graceful fallback)
│  │  ├─ cubesink.ts          CubeSink interface (renderer or build-time recorder)
│  │  ├─ perf.ts              PerfMeter: frame-time ring buffer, 1%/0.1% lows, CPU segment EMAs
│  │  ├─ input.ts             keyboard, mouse, gamepad (polling, edges, nav repeat, rumble)
│  │  ├─ audio.ts             baked pack playback (HCAU buffers) + procedural SFX/synth fallback
│  │  ├─ audioPack.ts         HCAU v1 binary decoder
│  │  ├─ math.ts / rng.ts / color.ts
│  ├─ game/
│  │  ├─ types.ts             shared types, rarities, mods, creation constants
│  │  ├─ data/characters.ts   roster, traits, creation rules
│  │  ├─ data/items.ts        weapon/gear bases, affixes, generation, pricing
│  │  ├─ data/acts.ts         acts, palettes, bosses, enemies, room modifiers, survival pacing + spawn packs
│  │  ├─ stats.ts             derived stat formulas, XP curve
│  │  ├─ campaign.ts          campaign save/load, settings
│  │  ├─ run.ts               run state, inventory ops, rewards, shops, campaign sync
│  │  ├─ map.ts               branching act map generator
│  │  ├─ layout.ts            arena layouts, obstacles, collision, line-of-sight segments, shell seeds
│  │  ├─ nav.ts               NavGrid flow field (Dijkstra, preallocated) + line-of-sight helper
│  │  ├─ orders.ts            squad order definitions (RUSH, FLANK, HOLD, CIRCLE, SPREAD, REGROUP)
│  │  ├─ voxel.ts             voxel model compiler + keyframe animation evaluator (shared by game and modeler)
│  │  ├─ shell.ts             HCSH v1 shell encoder/decoder + CubeRecorder + buildShellInstances
│  │  ├─ arena.ts             combat simulation (player, enemies, squads, bosses, bullets, hazards, pools)
│  │  ├─ models.ts            all cube models, static arena shell, dynamic dressing, VFX drawing
│  ├─ gamedata/
│  │  ├─ icon-models.ts       voxel box models for item icons (build-time source for icons.hcvx)
│  │  ├─ models3d.json        data-driven voxel entity rigs + keyframe animations (edited by the modeler)
│  │  └─ audio.ts             audio asset manifest (4 music tracks + 24 SFX), HCAU constants, gains
│  ├─ ui/
│  │  ├─ screens.ts           HTML templates for every screen/overlay
│  │  ├─ hud.ts               combat HUD + floating numbers + enemy bars
│  │  ├─ icons.ts             isometric voxel icon painter + HCVX decoder/loader
│  │  ├─ perf.ts              Performance Overlay (FPS, lows, graph, CPU breakdown, GPU info)
│  │  ├─ dev.ts               dev console overlay
├─ tests/smoke.py             headless-Chrome end-to-end smoke test (fake gamepad included)
└─ docs/
   ├─ ART_PROMPTS.md          one-prompt-per-image AI art direction pack (characters, enemies, bosses, items, arenas, VFX)
   ├─ AUDIO_PROMPTS.md        music/SFX direction + one prompt per asset + how to compile audio-src/
   ├─ UI_UX.md                UI/UX rules, player flows and UI mockup prompts
   ├─ ASSET_FORMAT.md         build-time asset pipeline + binary format specs (HCSH, HCVX, HCAU, manifest)
   └─ reference/              approved AI reference art (44 images + contact sheet + index README)
```

---

## Art & audio pipeline

- **In-game art:** every character, enemy, boss, weapon, item, pickup, portal, torch, tile, wall, blood decal and combat icon is drawn from cubes (`src/game/models.ts` for 3D, `src/ui/icons.ts` for 2D isometric icons). Static arena shells and icon voxel models are baked to binary at build time (`docs/ASSET_FORMAT.md`); animated entity rigs, VFX and arena dressing stay runtime-generated.
- **UI art from reference images:** `scripts/gen-art.ts` optimizes the approved reference art in `docs/reference/` into small JPEG thumbnails in `dist/assets/art/` — Heel portraits in the roster/HUD/hub, act cards, the merchant, end screens, title banner and How-to-Play banner. Missing images silently fall back to the voxel icons/gradients.
- **Reference art:** `docs/ART_PROMPTS.md` contains a coherent prompt pack (one prompt = one image) to generate mood boards and key art with an image AI. It also explains the trade-offs of switching to raster spritesheets. Approved generations live in `docs/reference/` (with `_contact-sheet.jpg` and an index README) — currently **44 images**: key art (KEY-01…03), arenas (ARENA-01…06), the six Heels (CHAR-01…06), enemies (ENE-01…05), the three bosses (BOSS-01…03), weapon/armor/trinket/consumable sheets, VFX (VFX-01…06) and story vignettes (STORY-01…03). Still to generate: UI mockups (UI-01…14).
- **UI/UX:** `docs/UI_UX.md` documents the interface rules (no flashing, fixed-size modals, focus and navigation, live roster previews, gamepad prompt switching), the player flows and UI mockup prompts.
- **3D models, items, arena props & power VFX:** everything is a data-driven voxel rig in `src/gamedata/models3d.json` evaluated by `src/game/voxel.ts` with per-group keyframe tracks (translation offset, scale, yaw around pivot). Edit them with `bun run modeler` — category filters/search, orbit or isometric camera, turntable, click-to-pick parts, part inspector (position, size, role/hex color, shade, glow, yaw, pivot), animation/keyframe editor, palette preview (Heels / acts / arena), reference-art overlay; **Save** writes back to the JSON the game loads (and `bun run build` bakes item icons into `icons.hcvx` from it).
- **Audio:** `audio-src/` holds the 4 looping music tracks + 24 SFX; `scripts/compile-audio.ts` (`bun run audio` / `bun run build`) transcodes them with ffmpeg and packs `dist/assets/audio.hcaud` (HCAU v1). At runtime `src/engine/audio.ts` plays the baked buffers (music crossfades per screen: title/hub/combat/boss) and only falls back to the procedural WebAudio synth for assets missing from the pack. Prompts for every asset are in `docs/AUDIO_PROMPTS.md`; volume and mute live in Options.

---

## Deployment (GitHub Pages)

The repository includes `.github/workflows/deploy.yml`: on every push to `main` it installs with Bun, typechecks, builds `dist/` (including the baked binary assets) and deploys it with GitHub Pages Actions.

1. Push to `main`.
2. Repository **Settings → Pages → Build and deployment → Source: GitHub Actions** (or run `gh api -X POST repos/<owner>/hellcube/pages -f build_type=workflow`).
3. For **private** repositories, GitHub Pages requires a paid plan (Pro/Team/Enterprise); on the free plan the API answers *"Your current plan does not support GitHub Pages for this repository."* The workflow detects this, stays **green**, and skips the deploy steps with a notice. To publish: make the repository public (or upgrade the plan), enable Pages with Source = GitHub Actions, and push again — the workflow and the relative-path build need no changes.

All asset paths are relative (`./bundle.js`, `./style.css`, `./fonts/...`), so the site works from `https://<user>.github.io/hellcube/` without configuration.

---

## Roadmap ideas (next systems to deepen)

- More Heels and unlockable characters with unique mechanics.
- More weapon archetypes (melee, chain, drones), more cursed item drawbacks and set bonuses.
- More room events, a post-run summary screen with damage breakdowns, and daily seeded runs.
- Ascension-style Torment modifiers and a leaderboard-less local hall of fame.
- Optional raster portrait/key-art slots once AI reference art is approved.
- Touch controls (virtual sticks) for tablets.
