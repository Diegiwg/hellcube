# HELLCUBE

**A cube-built bullet-hell roguelike for the browser.** Descend through three circles of Hell, dodge walls of glowing cube bullets, turn demons into confetti, hoard questionable loot, and die a lot. Then come back stronger.

Everything you see is assembled from cubes at runtime (WebGL2) and every sound is synthesized live (WebAudio) — there are **zero image or audio assets**.

> **18+ mature content:** gore, blood, profanity and dark humour. No explicit sexual content.

---

## What is in the game (v0.1)

- **Two modes**
  - **Campaign** — create a Heel (roster character + 2 traits + 8 attribute points), keep levels, gear, stash and Ash across runs, spend attribute points in The Block, unlock later circles, and raise **Torment** after every victory for extra difficulty.
  - **Roguelike Run** — pick a Heel, start at level 1, no meta progression, clear all three circles or lose everything.
- **6 playable Heels** with unique passives, starting weapons, palettes and difficulty ratings: The Heel, The Butcher, The Knife, The Preacher, The Sack, The Gravedigger.
- **12 traits** with real trade-offs (Glass Cannon, Leech, Berserker, Sadist, Ascetic, …).
- **3 acts** with distinct palettes, backdrops and bosses: **The Bone Yard** (The Butcher), **The Gilded Maw** (The Glutton), **The Throne of Cubes** (The Crowned).
- **Dynamic arenas** — every room rolls a layout (Open Pit, Colonnade, The Gate, The Cage, Long Lanes, Pyre Ring, The Throne) and battle/elite rooms can roll a **room modifier** (Blood Frenzy, Ember Rain, Swarm, Glass Bodies, Blood Tax).
- **Enemies & bosses** — Pit Grunt, Bile Spitter, Meat Brute, Hex Wisp, elite modifiers (Frenzied, Armored, Volatile, Giant) and three multi-phase bullet-hell bosses with adds, spirals, gap rings, aimed fans, charges and wall slams.
- **Loot** — 5 weapon archetypes (Nailgun, Scattergun, Repeater, Hand Cannon, Hex Orb), 4 armors, 6 trinkets, 2 consumables, 5 rarities (Common → Cursed), item levels, random affixes, procedural names, selling, markets, treasure caches and bonfires (heal or permanently temper your weapon).
- **Branching act maps** — 8 depths per act with battles, elites, markets, bonfires, caches and the Warden; three lanes of choices generated per run.
- **Game feel** — hit-stop, screen shake (toggleable), knockback, critical hits, floating damage numbers, blood decals, gibs, dash afterimages, bloom, procedural SFX and a dark pulsing synth soundtrack.
- **Input** — keyboard + mouse and gamepad (standard mapping), with full UI navigation on both, plus **Auto Shoot** and **Aim Assist** options that can be disabled for fully manual aim + fire.
- **In-game dev console** — freeze, frame stepping, timescale, god mode, spawning, item generation, jumping into rooms and more (see below).
- **Persistence** — campaign and settings are saved in `localStorage`.

---

## Quick start

Requirements: [Bun](https://bun.sh) (1.2+). A browser with WebGL2 (recent Chrome, Edge, Firefox or Safari).

```bash
bun install
bun run dev        # dev server with rebuild + live reload (default http://localhost:3000, override with PORT=3210)
```

Other scripts:

```bash
bun run build      # production build into dist/ (static site, relative paths)
bun run preview    # serve dist/ locally (default http://localhost:4173)
bun run typecheck  # tsc --noEmit
bun run test       # build + headless-Chrome smoke test (needs python3 + playwright + chrome)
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
| Inventory overlay | `I` | `Y` |
| Pause overlay (Character tab) | `Esc` / `P` | `Start` |
| Menus | Arrows / `WASD` + `Enter` / `Space`, `Esc` back | D-pad / left stick + `A`, `B` back |
| Overlay tabs | `E` next / `Q` previous | `RB` or `RT` next · `LB` or `LT` previous |
| Dev console | `F2` or `` ` `` | — |

**Combat assists (Options → Combat Assists)**

- **Auto Shoot (default ON):** fires automatically toward your aim; on a gamepad with the right stick idle it locks onto the nearest enemy. Turn it OFF and you fire only with LMB / RT.
- **Aim Assist (default ON):** softly bends your aim toward nearby enemies. Turn it OFF for raw aim.
- With **both OFF** the game is fully manual: right stick aims, RT fires, mouse aims, LMB fires.

**Gamepad notes:** browsers only expose the Gamepad API after the page has received a click or key press — click the page once, then press any button on the pad. The Options screen shows whether a gamepad is detected. UI focus follows the device you used last and only shows the gold focus ring for keyboard/gamepad navigation.

---

## How a run works

1. **Map** — each act is a branching map of 8 depths. Available nodes pulse; pick your route.
2. **Combat** — waves spawn (telegraphed by red squares). Clear all waves, then step into the cyan portal.
3. **Reward** — pick 1 of 3 items (or skip for extra Ash). Rarity goes Common → Uncommon → Rare → Epic → Cursed; Cursed items are stronger but carry a drawback.
4. **Market** — buy gear and flasks, sell from your bag, soak in a Blood Bath (40% HP heal, once per market).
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
| `kill` · `clear` · `wave` · `bullets` | Kill all enemies / instantly clear room / skip wave / clear enemy bullets |
| `spawn <grunt\|spitter\|brute\|wisp\|boss> [elite]` | Spawn an enemy |
| `dmg <n>` | Damage all enemies |
| `ash <n>` · `xp <n>` · `level [n]` · `points <n>` | Progression shortcuts |
| `attr <might\|vitality\|agility\|guile> <n>` | Change an attribute |
| `give <weapon\|armor\|trinket\|random\|baseId> [rarity] [ilvl]` | Generate an item into your bag (e.g. `give hexorb epic 10`) |
| `consume <blood\|hellfire> [n]` | Add consumables |
| `room <battle\|elite\|boss> [act] [depth]` | Jump straight into an arena |
| `node <battle\|elite\|boss\|treasure\|shop\|rest> [depth] [act]` | Jump straight to a room screen |
| `goto <title\|hub\|map\|roguelike\|create>` | Navigate screens |
| `nextact` · `win` · `die` | Skip to the next act / force victory / force death |
| `tp <x> <z>` | Teleport the player |
| `state` | Print current state |

Item base ids: `nailgun`, `scattergun`, `repeater`, `handcannon`, `hexorb`, `plate`, `leather`, `harness`, `rags`, `sigil`, `fang`, `coin`, `heart`, `feather`, `die`. Rarities: `common`, `uncommon`, `rare`, `epic`, `cursed`.

---

## Project structure

```text
hellcube/
├─ index.html                 static shell
├─ public/                    favicon + self-hosted fonts (Bungee, Rubik)
├─ scripts/                   build.ts, dev.ts (live reload), serve.ts
├─ src/
│  ├─ main.ts                 boot + WebGL2 error fallback
│  ├─ app.ts                  state machine, input routing, focus/navigation, dev commands, screens orchestration
│  ├─ style.css               full UI + HUD styling
│  ├─ engine/
│  │  ├─ renderer.ts          WebGL2 instanced cube renderer, HDR scene target, bloom, ACES tonemap
│  │  ├─ input.ts             keyboard, mouse, gamepad (polling, edges, nav repeat, rumble)
│  │  ├─ audio.ts             procedural SFX + scheduled synth soundtrack
│  │  ├─ math.ts / rng.ts / color.ts
│  ├─ game/
│  │  ├─ types.ts             shared types, rarities, mods, creation constants
│  │  ├─ data/characters.ts   roster, traits, creation rules
│  │  ├─ data/items.ts        weapon/gear bases, affixes, generation, pricing
│  │  ├─ data/acts.ts         acts, palettes, bosses, enemies, room modifiers, wave generation
│  │  ├─ stats.ts             derived stat formulas, XP curve
│  │  ├─ campaign.ts          campaign save/load, settings
│  │  ├─ run.ts               run state, inventory ops, rewards, shops, campaign sync
│  │  ├─ map.ts               branching act map generator
│  │  ├─ layout.ts            arena layouts, obstacle collision
│  │  ├─ arena.ts             combat simulation (player, enemies, bosses, bullets, hazards, particles)
│  │  ├─ models.ts            all cube models, arena shell, VFX drawing
│  ├─ ui/
│  │  ├─ screens.ts           HTML templates for every screen/overlay
│  │  ├─ hud.ts               combat HUD + floating numbers + enemy bars
│  │  ├─ icons.ts             isometric voxel icons drawn on 2D canvas
│  │  ├─ dev.ts               dev console overlay
├─ tests/smoke.py             headless-Chrome end-to-end smoke test (fake gamepad included)
└─ docs/
   ├─ ART_PROMPTS.md          one-prompt-per-image AI art direction pack (characters, enemies, bosses, items, arenas, VFX)
   └─ UI_UX.md                UI/UX rules, player flows and UI mockup prompts
```

---

## Art & audio pipeline

- **In-game art:** every character, enemy, boss, weapon, item, pickup, portal, torch, tile, wall, blood decal and UI icon is drawn from cubes (`src/game/models.ts` for 3D, `src/ui/icons.ts` for 2D isometric icons). No textures are loaded.
- **Reference art:** `docs/ART_PROMPTS.md` contains a coherent prompt pack (one prompt = one image) to generate mood boards and key art with an image AI. It also explains the trade-offs of switching to raster spritesheets.
- **UI/UX:** `docs/UI_UX.md` documents the interface rules (no flashing, fixed-size modals, focus and navigation, gamepad tab switching), the player flows and UI mockup prompts.
- **Audio:** `src/engine/audio.ts` synthesizes all SFX and a looping dark synth groove with WebAudio. Volume and mute live in Options.

---

## Deployment (GitHub Pages)

The repository includes `.github/workflows/deploy.yml`: on every push to `main` it installs with Bun, typechecks, builds `dist/` and deploys it with GitHub Pages Actions.

1. Push to `main`.
2. Repository **Settings → Pages → Build and deployment → Source: GitHub Actions** (or run `gh api -X POST repos/<owner>/hellcube/pages -f build_type=workflow`).
3. For **private** repositories, GitHub Pages requires a plan that supports it (Pro/Team/Enterprise). On a free plan, either make the repository public or upgrade the plan — the workflow and the relative-path build need no changes.

All asset paths are relative (`./bundle.js`, `./style.css`, `./fonts/...`), so the site works from `https://<user>.github.io/hellcube/` without configuration.

---

## Roadmap ideas (next systems to deepen)

- More Heels and unlockable characters with unique mechanics.
- More weapon archetypes (melee, chain, drones), more cursed item drawbacks and set bonuses.
- More room events, a post-run summary screen with damage breakdowns, and daily seeded runs.
- Ascension-style Torment modifiers and a leaderboard-less local hall of fame.
- Optional raster portrait/key-art slots once AI reference art is approved.
- Touch controls (virtual sticks) for tablets.
