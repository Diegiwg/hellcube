# Agent skills used on HELLCUBE

Skills are installed locally for OpenCode (it reads `.opencode/skills/`, `.agents/skills/` and
`~/.config/opencode/skills/`). Nothing here is required to build or play the game.

## Installed in this project

- **Curated set (committed): `.opencode/skills/`**
  - `roguelike-game-designer` — roguelike run structure, decisions, balance, difficulty/accessibility ([Hanjo92/roguelike-game-designer-skill](https://github.com/Hanjo92/roguelike-game-designer-skill), MIT).
  - `agd-*` — engine-neutral game-dev disciplines from [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills): game-feel, game-ui-ux, game-ai, level-design, audio-design, input-systems, procedural-gen, performance-optimization, save-systems, game-visuals, camera-systems, roguelike, router.
- **Full GameSkill pack (local only, gitignored): `.agents/skills/`**
  - 271 free skills from [gameskill.dev](https://gameskill.dev/agents/opencode). Re-install with:
    ```bash
    mkdir -p .agents/skills && curl -fsSL https://gameskill.dev/dl/all-skills.zip -o /tmp/gameskill-skills.zip \
      && unzip -oq /tmp/gameskill-skills.zip -d .agents/skills && rm /tmp/gameskill-skills.zip
    ```
  - Only a curated subset keeps model auto-invocation; the rest are marked `metadata.opencode/autoinvoke: false` so they stay available on demand without flooding the skill list.

## Studio principles from Claude Code Game Studios

The separate [Claude Code Game Studios](https://github.com/donchitos/claude-code-game-studios) analysis
is kept in `docs/STUDIO_PRINCIPLES.md` (local clone in gitignored `references/`). Only lightweight
practices were adapted — interaction patterns, run-and-observe evidence, playtest/soak reporting,
genre checks and regression discipline — not its Claude-specific agent/hook machinery.

## How they were applied to the game

- **roguelike-game-designer / agd-roguelike:** purge meter + surges, run perks (triggered abilities), altar risk/reward node, Torment rules, telemetry, build snapshot on end screens.
- **game-feel / agd-game-feel:** layered hit feedback (hit-stop, decaying camera shake, flashes, knockback, damage numbers), impact VFX models.
- **game-ui-de-ai / agd-game-ui-ux:** UI lint pass (see below), one primary action per screen, tabular numbers, visible focus, reduced-flash accessibility option.
- **agd-performance-optimization:** object pools, in-place compaction, shared model ctx, preallocated nav grid, baked static shells.
- **agd-game-ai:** LOS checks, flow-field pathfinding, squad orders.

## UI lint (`game-ui-de-ai`)

Run `tools/ui-lint.mjs` from `.agents/skills/game-ui-de-ai` against `http://localhost:4173/`.
Passing: `no-glass`, `no-emoji-icons`, `two-or-three-typefaces`, `no-cliche-copy`, `not-everything-centred`, `not-one-big-radius`, `one-primary-action`, `tabular-numbers`, `visible-keyboard-focus`.

Documented waivers:
- `no-gradient-panels` — HELLCUBE's panels use subtle vertical metal gradients as the game's material language (the 3D scene stays the only full background). Removing them is a visual redesign, not a bug fix.
- `no-glow` — remaining shadows are focus rings and short pulse animations required for keyboard/gamepad focus visibility.
- `readable-contrast` — the lint cannot measure text over the game canvas/panel gradients; contrast is verified manually in screenshots and Options offers reduced flashes.
