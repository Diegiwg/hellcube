# Studio principles adapted from Claude Code Game Studios

Reference analysed: [`donchitos/claude-code-game-studios`](https://github.com/donchitos/claude-code-game-studios)
v1.3.0 (commit `abc0de7`), MIT. A local clone lives in `references/claude-code-game-studios/`
(gitignored, ~13 MB). It was built for Claude Code's agent/command model; HELLCUBE uses
OpenCode and is a single browser game, so **nothing was imported 1:1**. This file records the
intelligence worth keeping and how it is applied here.

## What was worth taking

| Idea from the reference | What it actually means | How HELLCUBE applies it |
|---|---|---|
| **Interaction patterns before screens** (`templates/interaction-pattern-library.md`, `agents/ux-designer.md`, `skills/ux-review/`) | Every screen reuses defined behaviors for modal, cancel/back, focus, destructive actions and input parity instead of inventing them. | `docs/UI_UX.md` is our pattern library. One active dialog at a time; the screen behind a modal is `inert`; Esc/B/Start/backdrop rules are uniform; destructive actions confirm; every hint is true for keyboard, mouse and gamepad. Implemented in `src/app.ts`. |
| **Run and observe** (`docs/run-and-observe.md`, `docs/coding-standards.md`) | "A parse check is not a run." Player-observable work is launched, looked at and kept as evidence; Visual/UI evidence blocks. | `tests/smoke.py` + retained screenshots; `tests/fullgame.py` plays a whole run and saves screenshots under `production/qa/evidence/`. Reports state plainly that they are automated, not a human playtest. |
| **Playtest report structure** (`skills/playtest-report/`) | Separate blockers from feel: bugs go in a bug table; pain points, confusion and delight are recorded separately; route findings to design / balance / bugs / polish. | Our QA notes and reports use the same separation. We do not call a green bot run "fun"; difficulty and feel still need a person. |
| **Soak observability** (`skills/soak-test/`) | Long sessions are watched for state accumulation, late errors, heap/FPS drift and audio/input silence; thresholds are deltas against the run's own baseline. | The full-game run logs FPS, heap start/end, max enemies/bullets, deaths, rooms, audio track changes and observed SFX while playing every act. |
| **Genre chipsets** (`genres/chipsets/action-roguelite.md`, `twin-stick-shooter.md`, `survivors-like.md`) | A compact list of default mechanics and feel checks for the genre. | Used as a checklist, not a spec: dash has i-frames from its first moment, spawn warnings exist, loot pops and magnetises, room-clear has a quiet beat + portal, and builds visibly change the Heel. |
| **Smoke/regression/balance discipline** (`smoke-check`, `regression-suite`, `balance-check`) | Critical paths run as a blocking gate; every bug fix gets a regression test; missing data yields `NOT ASSESSED`, never a false pass. | `tests/smoke.py` covers critical paths; each controls/modal fix has its own check. Balance claims only come from data we actually measured. |
| **Cut/polish thinking** (`skills/cut`, `skills/team-polish`) | Finishing is choosing what not to build; polish list over endless new systems; close findings with evidence. | Bugs and feel fixes in this pass were prioritized over new mechanics; the fullgame report lists remaining issues instead of hiding them. |

## What was deliberately left out

- 49 role agents, story/epic/sprint documents, phase gates and 60+ templates — too much process
  for a small solo browser game, and many assumptions target Godot/Unity/Unreal projects.
- Claude Code hooks, `.claude/settings.json`, shell permission rules, model-tier routing and
  `/slash` command packaging — they do not load in OpenCode. Our reusable skills stay in
  `.opencode/skills/` (see `docs/SKILLS.md`).
- 1:1 copying of wording or templates — our docs keep HELLCUBE's voice and structure.

## Controls/modal contract (the concrete result of this pass)

- **Single modal:** `openOverlay` refuses to open if any dialog is already open; a level-up modal
  replaces an open dialog instead of stacking; leaving for another screen clears stale overlays;
  the screen root becomes `inert` while a dialog is open.
- **Mandatory choice:** the campaign level-up modal only closes after every attribute point is
  spent and `CONTINUE` is pressed. Esc, P, B, Start, I/Y, E/Q and clicking the backdrop cannot
  dismiss it.
- **Optional pause overlay:** closes with Esc, P, B, Start or a backdrop click; `Q/E · LB/RB ·
  LT/RT` switch tabs and the footer says so.
- **Real shortcuts:** `I/Y` opens the inventory/character sheet from the map **and** from markets,
  toggles it closed when repeated inside the overlay; `P` opens/closes the map run menu like
  Esc/Start; the market `LEAVE` button displays its `Esc/B` shortcut; the combat hotkeys still
  work as documented.
- **Input hygiene:** opening a modal drops buffered combat edges (dash/confirm) so a held button
  cannot click a choice; mouse clicks hide the keyboard/gamepad focus ring.

## Reference limits

The upstream project's README itself says its games are deliberately not shipped (it is a
template) and several routes are "not yet shown" in blind tests. It also warns against writing a
robot player to judge challenge or feel. We keep that boundary: `tests/fullgame.py` exists for
**logic, regression, animation-state and audio-event evidence**, never to tune difficulty or
declare the game fun. Treat the reference as a source of process and checklists; human play is
still the final test.
