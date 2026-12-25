# HELLCUBE | Playability review and implementation manual

**Baseline** · a2447b4 · browser build 0.1.0 · desktop keyboard, mouse and standard gamepad
**Release recommendation** · Hold public promotion until the navigation and combat input gates below pass. Use a private build for playtesting.
**Primary audience** · An implementation agent working in this repository. Use the delivery log for current status. Ticket descriptions preserve the original findings.

**Revision 2 · Agent entry point.** Copy [the implementation prompt](HELLCUBE_IMPLEMENT.md) into the coding agent. Run one work unit at a time. The order below expresses severity. The execution queue in section 2 defines scope and dependencies. Completing the release fixes does not automatically authorize enabling experimental rules.

### Delivery log

**F1 · Implemented and verified in Chrome.** Native and visual focus now agree after confirmation. Focus reveal, modal return, slider input and held-input safeguards are implemented. Original smoke suite 192/192. Strict focus probe 28/28 across seven sizes including Full HD. [Interaction tests](../tests/focus.py) passed at default size and with `--full-hd`. Full HD combat, dash, pause and resume also passed. Controller input was simulated. Physical pad and live embed remain unverified. Small screens still scroll to reveal the selected control. Screen redesign belongs to U1–U10.

**F2 · Resolver implemented.** [Navigation module](../src/ui/navigation.ts) and [synthetic tests](../tests/navigation.test.ts) completed. Run `bun run test:nav` for 34 cases and 104 assertions. Typecheck includes the new tests. Smoke passed 192/192. This unit intentionally leaves the live screen handlers unchanged. Migrate individual screens starting in U1.

**Input test note.** Two keyboard probe runs with host devices exposed failed 20/28 and 22/28 steps respectively. The roster changed without corresponding scripted commands. A host controller was connected. These runs do not establish whether the extra input was intentional, drift or another source. With physical input devices isolated for the test process only, the unchanged keyboard probe passed 28/28 across seven sizes through 1920 × 1080. The baseline file is unchanged. Use a separate keyboard-only environment and repeat with a controlled pad in F3. Keep the mixed-device scenario open until verified.

**Next unit:** F3 (N03), menu repeat, directional arbitration and device handoff.

### Contents

- [1. What is actually hurting the game](#1-what-is-actually-hurting-the-game)
- [2. Instructions for the implementing agent](#2-instructions-for-the-implementing-agent)
- [3. Navigation system](#3-navigation-system)
- [4. Screen-by-screen movement contract](#4-screen-by-screen-movement-contract)
- [5. Combat quality](#5-combat-quality)
- [6. Art direction, graphics and model quality](#6-art-direction-graphics-and-model-quality)
- [7. Map generation, arena design and encounter quality](#7-map-generation-arena-design-and-encounter-quality)
- [8. Audio quality](#8-audio-quality)
- [9. Living arenas and enemy intelligence](#9-living-arenas-and-enemy-intelligence)
- [10. Asset-specific production orders](#10-asset-specific-production-orders)
- [11. Simulation mathematics and memory ownership](#11-simulation-mathematics-and-memory-ownership)
- [12. Campaign safety and portable binary saves](#12-campaign-safety-and-portable-binary-saves)
- [13. Release plan and acceptance](#13-release-plan-and-acceptance)

## 1. What is actually hurting the game

The best idea in HELLCUBE is that killing faster buys safety **and time**. A player can choose a dangerous firing lane to complete a Purge, dash out, then use a signature weapon to turn that escape into an attack. The game has enough material to make this choice interesting. It spends too much of the player's attention on finding controls, reading scattered numbers and recovering their place after a decision.

The most damaging problem is loss of control continuity. In the roster I could move right, confirm, lose sight of my cursor, confirm again and lose sight of it again. Even with everything visible, Right can mean “next character” or “jump to a button below the cards.” Left can then point at a different row. A player learns to check the whole screen after every press. That habit ruins fast menu play.

**Order of work**

| Priority | Work | Player outcome | Completion gate |
|---|---|---|---|
| P0 | N01–N05 | I can predict where my next press will land. | Every supported layout passes the focus traces. |
| P0 | N06–N09 | I can change a build and get back to the run without losing my place. | Every reversible transition restores its origin. No accidental transactions. |
| P0 | G01–G03 | I can trust dash, read my position and understand a hit. | Input replay and collision checks pass. Review dense footage at actual embed size. |
| P0 | R01 | I know whether progress will survive a reload. | Storage failure is visible and recoverable. |
| P1 | G04–G09, R02 | I understand why I survived, what I gained and what to try next. | Blind playtest and balance review. |
| P0 | V01, C01 | I can see threats and my animation follows my actions. | Dense-frame review and pose samples. |
| P1 | V02–V03, C02–C04, A01 | I can distinguish characters, weapons and warnings. | Compare actual runtime captures and controlled listening tests. |
| P1 | T01–T03, M01–M03, R03 | My runs are stable, varied and portable. | Replay, workload, route and restore fixtures. |
| Expansion | D01–D08 | I can outsmart a squad using the room. | Prove each rule alone before mixing. |
| P2 | Experiments marked optional | More variety after the basic loop works. | Keep only changes that improve the stated measure. |

Do not add another character, currency, crafting tree, permanent upgrade or screen transition effect during P0. Preserve the cube silhouettes, ridiculous names, fast kills, six signature weapons, two progression models and separate manual controls. The first quality pass should reduce the work required to enjoy those features.

### Evidence and limits

- Fresh local build via `bun run test` on headless Chrome with SwiftShader at 1024 × 576. **192/192 checks passed**. `bun run typecheck` exited 0. Smoke uses a simulated pad and developer operations for parts of the run, including outcomes. Passing these assertions is compatible with an invisible cursor.
- Separate 960 × 540 Chrome runs accessed the built site over localhost. Mouse route through Roguelike → default Heel → Start → Slaughter, then D, Space, release D and observation without further movement. Observed a dash cooldown, HP dropping from 168 to 2, recovery to 42 consistent with Second Wind, then 0. The sample ended before the terminal screen. The smoke suite separately verified death and retry. This is a control probe, not a difficulty estimate.
- Separate keyboard trace below. Screenshots are local captures. Playwright clicks automatically scroll targets into view, so a click-only test can conceal this defect.
- [Earlier campaign report](../production/qa/fullgame-report.md) recorded one Preacher bot victory, 14 combat visits, 18 level-ups and zero deaths. Its hazard flag was false. These data cannot establish average player skill, hazard quality or class balance. The earlier [late Warden frame](../production/qa/evidence/fullgame/03b-act3-boss-late.png) illustrates visual competition.
- No physical controller, live itch.io iframe, representative hardware benchmark, listening session or human enjoyment study was verified. All new timings, dimensions and targets below are proposed starting values. Record actual results separately.

## 2. Instructions for the implementing agent

### Execution queue and stop conditions

Treat a work unit as the largest change to attempt before a verified checkpoint. Ranges in the final checklist are milestones. Never submit the whole range as one undifferentiated patch. Each dash-separated or comma-separated sequence below is ordered left to right within its row.

| Milestone | Work units in order | Boundary |
|---|---|---|
| Foundation | F1 focus ownership and visibility (N01), F2 pure directional routing (N02), F3 menu repeat (N03) | F1 preserves all directional destinations. F2 introduces the resolver with synthetic tests. Screen migrations start in U1. |
| Interface | U1 N04 title, U2 N04 roster, U3 N05 creation, U4 N05 map, U5 N06 tabs and inventory, U6 N06 help and options, U7 N07 rewards and market, U8 N07 rest and altar, U9 N08 level and end, U10 N09 cross-screen audit | Apply N09 locally with each screen. Do not postpone small-viewport checks to U10. |
| Integrity | R01, G01, G02, G03, V01, C01 | Give each ID a separate patch. Run R01 before testing with any non-disposable profile. |
| Core quality | G04, G05 aim, G05 cadence, G06 observation, G07 one Heel at a time, G08, G09 one boss at a time | Preserve baseline defaults for experiments until human review. |
| Technology | T03 counters, T01 replay, T02 reference, T03 soak, R03 codec, R03 preview, R03 recovery | Add measurement before optimization. Keep storage changes isolated from simulation changes. |
| Content | M01, M02, M03, V02, V03, C02, C03 attachments, A01, C04 | Each art or audio change needs a named runtime event and fallback. Sidegrades require a separate balance decision. |
| Expansion | D01, D02, D03, D04, D05 cover, D05 gate, D06, D07, D08 | Require G01 and T01 replay fixtures before D01. Keep new rooms out of normal generation until D08 passes. |
| Release | R02 private candidate, human tests, R02 final audit | Test the exact selected feature set. Unshipped experiments stay disabled. Never publish from this prompt. |

**Scope decisions.** Maintain two lists in the handoff, shipped candidates and experimental prototypes. Never hide a failed check by marking a previously enabled feature experimental. A release may omit an unfinished expansion only when the omitted code is unreachable in ordinary play and its absence is explicit in the handoff. Physical controller tests, listening and human enjoyment cannot be marked passed by a simulated pad, log or screenshot.

1. Read the execution queue, evidence limits, active ticket and its direct dependencies before editing. Run `git status --short`. Preserve unrelated work. Find functions by name because line numbers will drift. Start with F1 unless a later unit is explicitly assigned with its prerequisites already satisfied. Finish and test one work unit at a time. Do not replace the UI framework, engine or save schema.
2. Use `src/app.ts` for screen transitions, focus ownership and action dispatch, `src/engine/input.ts` for physical input, `src/ui/screens.ts` for semantic controls, `src/style.css` for layout, `src/ui/hud.ts` for HUD updates and `src/game/arena.ts` for combat rules. Modify sources only. Rebuild with Bun. Never patch bundle.js.
3. For each ticket add a failing regression first. Save a before trace. Implement. Run `bun run typecheck` and `bun run test`. Run the new trace at all applicable sizes. Report changed files, expected and actual focus IDs, screenshots, input device, failures and remaining risks. A skipped environment stays unverified.
4. Some current tests deliberately encode behavior this review recommends changing. Search `tests/smoke.py` for “roster:”, “create-nav:” and “pad:”. Replace each conflicting assertion with a stricter equivalent covering the new destination **and return path**. Keep unrelated assertions. Do not weaken a test to “some element is focused.”
5. For a gameplay experiment keep a local switch and the original path until comparison. Avoid changing damage, spawn rate and room duration together. If a save migration, destructive reset or change of campaign rules becomes necessary, document it separately and leave it out of the navigation patch.

## 3. Navigation system

### N01 · Reproduce invisible focus and make it impossible

![Fresh roster at 960 × 540. All six portraits fit. The action button is below the viewport.](hellcube-review/roster.png)

Start a clean browser context at 960 × 540. Click Roguelike Run once. Move the pointer into empty space. Use keyboard only thereafter. Wait for entrance motion to settle after each press. Read the active screen's .focused element with getBoundingClientRect(). Do not scroll from the test.

| Input | Selected Heel | Observed logical focus | Observed vertical bounds in CSS px |
|---|---|---|---|
| Enter roster by click | Heel | rl-heel | 139–219 |
| Right | Heel | rl-butcher | 131–211 |
| Enter | Butcher | rl-start | **812–868** |
| Enter | Butcher | node-n_0_1 | **639–705** |

The viewport ends at 540. Native focus remained on BODY in this trace. Previewing Butcher also moved Start from y≈765 to y≈812. A changing description should never move a primary action.

**Cause.** In app.ts, the screen rendering block replaces screenRoot.innerHTML. applyFocus resolves preferred ID, old ID or first enabled item, then calls setFocus(next, false). This bypasses the only reveal step. setFocus changes a CSS class. It generally does not synchronize native focus. In style.css the roster stacks at 980 px, then a later .map-layout sets two columns and .map-board-wrap has a minimum height of at least 520 px before the header. Correct both geometry and focus.

**Second-pass reproduction.** Run `bun run build` and `python3 docs/hellcube-review/focus_probe.py --sizes 960x540 1024x576 1280x720`. Requires Python Playwright and Chrome or Chromium. The [probe](hellcube-review/focus_probe.py) serves dist on an ephemeral loopback port and uses a fresh page per size. [Baseline trace](hellcube-review/focus-baseline.jsonl) contains 12 steps and no page errors. Nine steps failed the combined contract. Four of those nine had clipped or offscreen targets. Native focus disagreed with the custom target on every directional or confirmation step. The other three steps were initial pointer entries, for which the check allows pointer mode. These are overlapping conditions, not nine independent defects.

| Size | Start bounds | Map bounds | kb-nav after each Enter |
|---|---|---|---|
| 960 × 540 | 812–868 | 631–697 | false |
| 1024 × 576 | 570–626 | 634–700 | false |
| 1280 × 720 | 545–601 | 647–713 | false |

The second trace has slightly different map positions from the earlier trace. Test containment instead of exact pixels. The probe checks settled geometry, center hit testing, native focus, keyboard mode and selection. It does not test transition latency, ring contrast, controller navigation or every possible clip. Keep those as separate checks.

**Three interacting defects.** activateFocus calls el.click(). onDelegatedClick clears navActive and removes kb-nav on **every** click, including that programmatic activation. The keyboard ring can disappear even when the button is inside the viewport. Separately, input.ts intercepts Tab despite a comment promising browser handling. Finally, isTypingTarget treats every INPUT as text. Simply focusing a range would cause later keyboard events to bypass the menu. Fix these together.

**F1 implementation boundary**

- Carry input origin through one action dispatcher. A real pointer press may switch to pointer mode. An activation triggered by keyboard, pad or assistive technology must preserve its origin. Do not rely on isTrusted alone. Keep disabled guards, action payloads, audio unlock and backdrop behavior. Do not dispatch both a native button click and a polled confirmation.
- For custom-owned buttons consume the default Enter, NumpadEnter and Space activation when the menu handles the edge. Verify keydown, keyup and held-key behavior. Never intercept ordinary text editing or developer console input. Use one owner per action. A slider is a range, not a text editor. When a game-owned range is focused, route Left/Right once through the existing .05-step handler and Up/Down to menu neighbors. Suppress duplicate native arrow changes. Allow normal typing in actual text controls.
- Allow Tab and Shift+Tab to follow accessible document order outside a modal. Keep focusin synchronized with the logical selection. In a true modal, limit Tab to its active controls and restore the opener on close. Do not trap keyboard users in the base game iframe. Do not let Tab focus a hidden layer or trigger a gameplay action.
- Simultaneous Back and Confirm in one poll must never buy, sell, erase or launch. Back wins. Consume that frame and require a new Confirm after the transition. Reject stale callbacks from a replaced screen. Use a separate test for a held key crossing into combat.
- Verify input through real events. Never satisfy the check by adding an invisible dummy control, permanently setting kb-nav, rewriting the probe or directly assigning focus in test code. Add tests for switching back to genuine pointer control, then returning to a keyboard selection.

**Implement in this order**

1. Give every existing navigable control in the active scope a unique stable data-fid. Preserve rl-heel, rl-butcher, rl-start and node-n_0_1 across subsequent redesigns. Use item instance ID plus action, never the array position or displayed name. Capture the current ID before replacing markup. Retain the existing action strings.
2. Centralize all focus changes in one function. Resolve the active layer first, then a connected enabled target inside it. Clear old visual focus, set logical ID, set the visual ring, call target.focus({preventScroll:true}) and guard the resulting focusin event against recursion. Reconcile mouse clicks and native Tab through the same function. Prevent double activation from native Enter/Space plus the custom input handler. Preserve native range and text editing semantics.
3. After layout, reveal the target inside the nearest permitted scrolling pane. Compare its rectangle against the intersection of the viewport and every clipping ancestor, minus sticky headers/footers and 6 px for the ring. Scroll only the difference required. Repeat outward if needed. Never scroll the host page. Recheck on resize, font readiness, scale changes and tab restoration. Cancel pending callbacks when the screen generation changes.
4. A focused card taller than its pane must use a compact summary with a separate Details view. Never alternate between revealing its top and bottom. For the immediate fix, reveal the actionable control and label together.
5. Test at 800 × 450, 960 × 540, 980 × 540, 981 × 540, 1024 × 576, 1280 × 720 and 1920 × 1080. The reviewed settings and Options screen expose no user UI-scale slider. Test the actual viewport at 100% and browser zoom at 125% where supported. If a UI-scale setting is added later, include its maximum too. Do not implement a new setting in F1. At 700 px and below verify the single-column fallback separately. This does not imply touch support.
6. Acceptance after every step within two rendered frames after layout settles. Exactly one visible ring for directional input. Native activeElement equals logical target. No clipped ring. Center point resolves to control or descendant via elementFromPoint. No background movement. No additional action on key release. Repeat after resizing while Start is selected.

### N02 · Replace distance guessing with explicit neighbors

**Integration contract for U1 onward.** Use `grid(group, ids, columns)` for regular rows and provide explicit entries for irregular layouts. Build the layout using actual rendered columns and stable, unique data-fid values. Keep disabled cells in the grid. Mark destructive actions explicitly. Use `remember(layout, id, memory)` on direct selection or reflow. Pass the returned memory to `move(layout, id, direction, memory)`. Store the returned memory, consume both outcomes and call setFocus only on a focus result. Do not call remember again on focusin from that programmatic move, which would lose the desired column on a short row. Preserve the group IDs across rerenders. Define each bridge and its reverse explicitly. Omit any direction that must stay put. Use the existing spatialMove only for unmigrated groups.

Today navMove dispatches two special cases and otherwise uses spatialMove. That function scores center distances, adds 1000 for poor alignment and breaks near ties by DOM order. A larger paragraph can change where Down lands. Keep this helper only as a temporary fallback for unmigrated screens.

Create `src/ui/navigation.ts` with pure functions. Pass plain state into them. Leave DOM focus, sound, scrolling and transitions in app.ts. Suggested contract:

```ts
type Direction = "up" | "down" | "left" | "right"
type Entry = {
  id: string
  group: string
  row: number
  column: number
  enabled: boolean
}
type Move = { kind: "focus", id: string } | { kind: "stay" }
type Memory = {
  lastByGroup: Record<string, string>
  preferredColumn: Record<string, number>
  returnId?: string
}
```

- Build groups in visible reading order from the same layout definition used by CSS. Use actual responsive column count, not a second hardcoded breakpoint table. Example groups include roster, footer, attribute rows, traits, inventory actions, shop offers and tab strip.
- For an arrow, try the next enabled cell along that axis within the group. Skip disabled cells in the same row or column. Never change row on a horizontal move. For a ragged final row choose its closest enabled column on vertical entry, retaining the desired column for the return. Tie goes left. If the whole row is disabled, continue vertically.
- At the edge use only an exit explicitly defined in the screen tables below. An unspecified direction means **stay**. A handled stay must stop dispatch before spatialMove. No wrapping except shoulder cycling between tabs. Never jump from a right edge to a footer located below.
- Save last ID per group and prior column before exiting. When returning by the opposite edge restore that exact enabled ID. If removed, choose the successor occupying the same slot, then the previous enabled sibling, then the group's documented safe exit. Never land on Sell, Erase or Abandon as a fallback.
- Reset memory on a new run, campaign replacement or roster rebuild with a different identity. Preserve across preview changes, same-screen rerenders, inventory opens and device changes. Store IDs instead of HTMLElement references. No localStorage needed.
- Write table-driven unit tests for every entry × direction, disabled states, empty lists, a single item, ragged rows and layout transitions. Traverse the resulting graph from the entry and fail for unreachable enabled actions. For each bridge group A → B test immediate reverse B → A. Document intentional one-way transitions like purchases.

### N03 · Make the controller and keyboard agree

The pad currently checks each axis independently at ±0.55. navMove prioritizes Up, Down, Left, Right when multiple directions arrive together. A diagonal intended as Right can become Up. The pad repeat code waits for navHold to reach 0.38 s before decrementing a second 0.38 s countdown. First repeat therefore approaches 0.76 s at steady frame rates. Keyboard uses edges. This is a concrete reason long lists can feel sluggish.

1. Restrict the following changes to menu input. Leave analog movement and combat aiming unchanged. Convert arrows/WASD, D-pad and stick to one direction event. Prefer a fresh digital edge over a held analog direction. Cancel opposite simultaneous digital inputs.
2. Start stick navigation at magnitude 0.60. Choose the axis with larger absolute value. Lock it until magnitude falls below 0.35 or the other axis leads by 0.20 for 60 ms. On a fresh exact tie keep the previous axis if known, otherwise choose horizontal. Emit one step per frame maximum.
3. Emit immediately on press, set a single next-repeat deadline at +320 ms, then every 105 ms. Use elapsed monotonic menu time. Drop missed repeats after stalls. A genuine direction change steps immediately. Share the policy with held arrows and D-pad. Suppress OS key repeats. Confirm, Back, buy, sell and tab switches consume fresh edges only.
4. On modal open, screen change, blur or controller disconnect clear held repeats. Require neutral for controls already held on entry. An A press that selects a reward must never enter a room or dash in the next state. A fresh unrelated button remains usable immediately.
5. On controller disconnect during combat pause and offer keyboard resume. Keep the active selection. Change prompts only on meaningful input. Ignore stationary cursor hover after scrolling or DOM replacement. Switch to mouse on click or at least 4 CSS px of intentional movement. Avoid moving keyboard focus just because a card appeared under the pointer.
6. Verify with timestamped traces at 30/60/120 Hz. Hold Down for 600 ms in a long list → moves near 0, 320, 425, 530 ms within one frame. Feed x=.82, y=−.61 → Right only. Oscillate around .55 after engagement → no new press. Release below .35 then re-engage → immediate step. Hold Confirm through a transition → one action. Repeat with a real pad before public release.

## 4. Screen-by-screen movement contract

Use these as target layouts. Draw controls in the positions implied by their movements. Never implement the neighbor table against an incompatible visual layout. “Back” below means Esc or controller B unless a visible Back button is explicitly named. “Confirm” means Enter or A, retaining any existing equivalent bindings. A click invokes the same action exactly once.

### N04 · Title and Roguelike roster

**Title.** Keep the logo and recognizable arena. Lower the background contrast behind the choices. Show one short explanation under each mode: “Campaign · Keep gear and levels after death” and “Roguelike · Pick a Heel and start fresh.” Keep the explanation visible without hover. On a saved profile show Continue with Heel name and level. Put replacement behind an explicit confirmation with Cancel focused. Preserve the existing campaign until replacement succeeds.

| Location | Up | Down | Left / Right | Confirm / Back |
|---|---|---|---|---|
| First campaign action | stay | next full-width action | stay | open / stay |
| Additional full-width action | previous | next | stay | open / stay |
| Roguelike | previous | remembered bottom button, initially How to Play | stay | roster / stay |
| How to Play | Roguelike | stay | stay / Options | help / stay |
| Options | Roguelike | stay | How to Play / stay | settings / stay |

Back from a child restores the launching button. Test Options → Back → Down → Up → Down. Expect Options, Options, Roguelike, Options. A saved profile may insert rows but must preserve these relative edges.

**Roster.** Keep two columns and three rows at 960 × 540. Prototype the following layout using a 48 px header, 12 px outer padding, 8 px gaps and 56 px footer. Give the roster 55% of body width. Put the preview in the remainder. Clamp its description area, allow Details for complete text, and reserve fixed space for name, passive and signature. Footer spans the panel. At smaller widths stack a compact preview above the fixed footer, with only the roster scrolling. When Details is a footer neighbor, put Start on the left and Details on the right. Right from Start enters Details and Left returns to Start. Up from either restores the last card. In the wide layout the Details view uses the last previewed card when entered from the grid. Keep the selected Heel's name in the launch button even while inspecting another Heel.

```text
PICK YOUR HEEL                                      [Back]
[Heel       ✓] [Butcher     ] | BUTCHER · Preview
[Knife       ] [Preacher    ] | Kills restore 2 HP
[Sack        ] [Gravedigger ] | Meat Grinder · close range
                              | [Details]
                 [Start as The Heel]
```

- Entry focuses selected card. Arrows move within the grid. Right from the final column enters Details only when it is visibly to the right. Left from Details returns to the exact originating card. Details must keep showing that card's preview. Confirm on Details opens a dismissible view. Back restores Details. If Details is below the grid instead, expose it as a footer neighbor of Start and make Right at the grid edge stay.
- Up from the top row → header Back. Down from header → remembered card. Down from bottom → Start. Up from Start → last roster card visited, including after selection, unless entered directly from side Details. Down from Details in the side layout → Start. Remember Details if it was the last bridge to Start. Back from the base screen returns to the title's Roguelike button.
- Focus previews. Confirm on a card commits, updates checkmark and launch label, then focuses Start. Only a separate fresh Confirm launches. Pointer click selects. A hover never commits. When Start gains focus show the committed character. Keep the card checkmark and focus ring visually distinct.
- Exact trace at 960 × 540: Heel → Right Butcher → Down Preacher → Down Gravedigger → Down Start as Heel → Up Gravedigger → Up Preacher → Confirm Start as Preacher → Up Preacher → Right Details → Left Preacher. Confirm twice with release → map for Preacher. Assert each ID, preview, committed ID, ring and label. No resize or description change moves the footer.

### N05 · Campaign creation and map

**Creation.** Current navCreate has many exceptions. Existing checks reward jumping from a picked trait to the first Heel and from a trait to the topmost attribute. That destroys position. Replace the maze with three short steps inside one screen using draft state. Keep a single persistent summary and Back/Next footer. Preserve the current validation, eight spendable points and two trait picks. No write until final confirmation.

| Step | Direction rules | Confirm | Back |
|---|---|---|---|
| 1 Heel | same card grid as N04, bottom goes to Next, Up returns to origin | select and focus Next, Next opens step 2 | title, retain draft until explicitly discarded |
| 2 Attributes | Up/Down moves between stat rows, Left subtracts and Right adds one within legal bounds, bottom goes to footer | row adds one, Next opens step 3 only at zero remaining | step 1 selected Heel |
| 3 Traits | grid neighbors, bottom goes to footer, Up restores last visited trait | toggle a trait, Begin creates only with two valid traits | step 2 last stat |

Use a single keyboard stop per stat row with a labeled value and visible minus/plus pointer controls. Announce “Agility 7, 3 points left.” At a limit keep row focus and explain the limit. Use fresh presses for point changes. No runaway allocation from a held key. When two traits are selected, keep the others inspectable with a reason on Confirm, “Deselect a trait to swap.” Use aria-disabled with explicit action guards for these inspectable choices. Do not include truly disabled buttons in the action graph. Show a compact live result such as HP before → after, computed from the actual build functions. Changing Heel after allocating points must revalidate the draft and explain any required changes before discarding allocations.

Acceptance: spend the eighth point, subtract it immediately on the same row, re-add it, choose two traits, change one, go back twice, return and inspect draft. Begin once. Verify exactly one valid campaign and focus on hub-descend. Try with all six Heels. Optional later experiment: an explicit recommended allocation the player can inspect, undo and confirm. Never auto-spend.

**Map.** The current first node is always the single central n_0_1. A full legend competes with the only available decision. Keep the map because planning matters later. Replace the permanently expanded legend with a small Help action. Show selected room name, danger, objective and expected reward beside the board. Keep HP, Ash and flask counts on one line. Fit current row plus next two rows first. Pan the board internally. Never push the active row under the footer. Draw the selected route thicker and distinguish available, completed and locked nodes by shape.

| Focus | Left / Right | Up | Down | Confirm |
|---|---|---|---|---|
| Available node | adjacent available node sorted by visual x, stable ID tie-break | header's remembered action | stay | enter exactly that room |
| Header, ordered Character or Inventory, Help, Menu | adjacent header action | stay | last available node | open matching overlay |
| Route inspection, optional | inspect siblings | inspect future linked row | return toward current row | show information only |

On map entry select the available node closest to the previous path's x. Prefer the previous ID if it remains valid. The first visit must show node-n_0_1 fully. If only one node is legal, both horizontal arrows stay. Back opens the existing menu, closing restores the same branch. Never focus locked nodes during travel. Provide a distinct labeled inspect mode before enabling future-row navigation. Verify no mutation of run.available while browsing. Test a branch, open inventory, return, resize, enter and check the actual node ID. Optional after validation: a separate Quick Retry that enters the sole opening battle, only if that node is legal and no choice is lost.

### N06 · Hub, pause, inventory and settings

The current overlay close path clears focusEl and calls applyFocus without the opener ID. Save the parent screen, active tab, opener data-fid and pane scroll before rendering the overlay. Restore only if the parent instance is still current. If entering combat instead, clear menu focus and restore gameplay controls. Keep separate memory for same-named hub and pause tabs.

Use the existing hub order Expedition → Character → Inventory → Market. Pause order is Character → Inventory → How to Play → Options. Omit Inventory in Roguelike. Never show an empty bag placeholder there.

- Tab strip Left/Right selects the adjacent tab without wrapping. Keep focus on the strip. Down enters the remembered content control. Up from the first row returns to the active tab. Shoulder shortcuts cycle with wrap and restore last content focus if invoked from content. Preserve the current trigger aliases. Do not switch tab when simply moving across content.
- Expedition enters on Descend. Put Act choices above it. Up selects current available Act, Left/Right changes inspected Act, Confirm selects it and returns to Descend. Locked Acts show unlock conditions but cannot launch. Verify Back does not start a run.
- Inventory: one vertical list plus a stable comparison pane. One focus stop per row. Up/Down changes item while keeping the list still until the edge. Right opens actions for that item, Left returns. Confirm on the row opens its primary action. Confirm on Equip performs equip exactly once. Keep a visible direct Equip button for mouse. Preserve quick access to the first Equip on direct inventory shortcut if available. Do not let Right jump into another item's sell button.
- Actions use a vertical list with Equip first. After equipping, track the item by ID if still present. If it moves to equipment, show “Equipped [name]” and focus the replacement row at the original index. If empty, focus the Inventory tab. Show the newly equipped item in the comparison pane. After selling apply successor → predecessor → safe tab. Back from actions closes actions, then Back from inventory closes the overlay. Restore the original node or shop offer.
- Keep Resume separate from Abandon. Place them in a visible footer accessible via Down from the final content row. Left/Right changes footer choice. Up restores the last content row. Confirm Abandon opens a modal with Keep Playing focused and the exact loss explained. Back cancels only that modal. Reset confirmation when changing tabs. Hide background focus with inert. The same rule applies to erase/replace.
- Options: Up/Down selects a row. Left/Right adjusts a slider by its declared step, currently .05, clamped at limits. Keep focus on the same control after rerender. A toggle changes on Confirm and displays explicit On/Off. Fullscreen rejection leaves the UI usable. Separate Erase from ordinary settings with its own confirmation. Avoid anchoring menu selection to a red destructive button after reload.
- Help: give long content a focusable scrolling region. Up/Down scroll by one readable block, Page Up/Down by a viewport minus one line. At top Up returns to header. At bottom Down enters footer. Back always returns to its caller. Include current device bindings, what Purge removes, how to recover and how the two modes differ.

**Required sequence.** Equip the third item, switch two tabs forward, two back, verify the expected replacement row and scroll position. Open an action, cancel, close pause, verify no attack or dash consumed by the close input. Repeat with an empty inventory and a single item. Resize while the last slider is selected. Check all labels remain visible. Disconnect the pad during a confirmation and resume by keyboard without executing it.

### N07 · Rewards, shops, rest and altar

A player buying gear should see **what changes, what it costs and what happens to the old item** together. The [earlier shop capture](../production/qa/evidence/fullgame/05-shop.png) shows lower card content while names are outside the frame. Avoid full-height columns of repeated prose.

1. In itemCardHtml and itemDeltaHtml expose a compact summary with item name, slot, signature change, primary effect, two most material deltas and cost. Use a shared details pane for affixes and flavor. Keep action buttons aligned on a common baseline. Keep the price visible with the name. Use signed numbers, units and arrows alongside colors. Distinguish “+5 percentage points” from “+5% relative.”
2. Calculate preview from a cloned carrier with the real equip/stack rules. Never mutate inventory, RNG, Ash or HP while hovering. Verify preview against committed stats for a weapon swap, a trinket stack, capped armor and a max-HP change. Mark a lost signature explicitly, e.g. “Replaces Hell Nail · loses Showstopper.” Do not rank homing or piercing solely by sheet DPS.
3. On reward entry focus first takeable offer. Left/Right between cards. Down to Skip with the current extra Ash amount, Up returns to the last offer. In a stacked layout use Up/Down along the list, then Skip. Confirm commits the labeled action. Back closes Details first. On a mandatory reward screen explain “Pick a reward or take Ash” if Back would otherwise do nothing. No implicit skip.
4. Market: header shows balance and Leave. Body groups are offers, services and campaign-only selling. Within each group follow its rendered grid. Up/Down crosses group boundaries at the nearest remembered column. Up from first group reaches Leave. Down from Leave restores last offer. Back from base market leaves, from Details cancels Details only. Buying an item must update balance, stock, preview and focus in one render. An unaffordable preview shows the exact deficit and cannot spend. A sold-out market still has a reachable Leave.
5. Bonfire: Heal and Temper side by side with actual HP restored and weapon effect. Show zero benefit clearly. Left/Right inspects. Confirm applies once, locks both choices and focuses Continue. Back before a required choice explains the requirement. Back after choosing may continue as today. Two rapid presses must never grant both benefits.
6. Altar: show HP now → HP after cost, exact perk stack and the Ash alternative on equal-sized cards. Use the same rounding as the actual transaction. Clearly explain lethality or minimum HP if applicable. Left/Right moves between cards. Confirm the chosen option only. Back from the base view explains that a choice is required. No automatic sacrifice. Test HP at 1, 2, 3 and an odd value, plus repeated perks.

### N08 · Level-up and end screens

The current levelup-attr handler selects ATTRS.find after a spend when multiple points remain. This returns the first eligible stat, even if the player just invested in another stat that is still eligible. Reproduce with two pending points, choose Guile and assert Guile remains focused. Then repeat one point below its cap and verify the nearest legal fallback.

Keep mandatory campaign spending for the first patch. Use a compact 2 × 2 grid. Might ↔ Vitality above Agility ↔ Guile. Up/Down stays in the same column. If a cell is capped, skip it on that axis. If the only remaining eligible cell is diagonal, allow a vertical move to its row and retain the preferred column. Explicitly test every nonempty subset of four cells. Show the next effective result and remaining points. Keep the chosen stat selected while legal. Focus Continue when no point can be spent. Back while pending briefly highlights “Spend 1 point to continue.” Require release before resume and retain the full simulation pause.

Death currently pairs a joke with aggregate statistics. Let the joke follow a factual explanation. Put the cause, retry and retained progress above the fold. Put detailed build and kill statistics below. Roguelike defaults to Try Again. Campaign currently defaults to the hub. Prototype Descend Again as the first action with The Block beside it. Clearly name the Act. Left/Right moves between peers, Down enters Title, Up restores the last peer. Never make held fire restart a run. Victory should show the actual Torment change and explain the next challenge before the next-run button. Preserve mode-specific retry logic. Verify all end actions via fresh Enter and A.

### N09 · Visual language and responsiveness

- One bright solid focus ring with dark outer separation and a small pointer. A checkmark means committed selection. A filled state means active tab. Use a muted lock and reason for unavailable choices. Red is appropriate for danger, but a red primary button must not compete with a gold focus ring on another action. Test screenshots in grayscale.
- At 960 × 540 start with 16 px body, 14 px secondary, 20–24 px heading, 40 px actionable rows and 8 px separation. Use the display face for short labels. Use the readable body face for numbers and descriptions. Use tabular digits for price, HP and counters. Reflow before shrinking. Long names get a second line or full details on focus.
- Apply focus instantly. Animate decorative fill for 70–100 ms without changing width, line height, padding or position. No stagger before accepting input. Disable nonessential movement under reduced motion. Use an existing low-volume UI cue once per actual focus change, quieter on repeat. No repeated sound against an edge.
- Consolidate the late CSS overrides after capturing computed styles at both sides of every breakpoint. Use one shell with fixed header, minmax(0,1fr) body and always-visible footer. Give scrolling children min-height:0. Avoid nested vertical scrollbars. Verify keyboard-only access to noninteractive details. Never clip the action to make a screenshot look tidy.

## 5. Combat quality

### G01 · Make dash timing reliable before adjusting difficulty

**Problem.** app.ts polls input before checking hitstop. While hitstop is positive the arena update is skipped. A dash edge during that interval can disappear. In arena.ts the movement branch runs before dash activation. During a dash it subtracts the whole dt and moves at 22 units/s for the whole frame, including the frame that overshoots zero. At a constant 30 Hz, five full steps give 3.67 units. At 120 Hz, twenty give the same 3.67, while at a 50 ms step four give 4.40. The nominal distance is 22 × .16 = **3.52 units**. These are code-derived predictions excluding collision, starting movement and exit inertia.

**Order.** Create a single pending dash request owned by the current arena. Capture a new edge before hitstop skips simulation. Store normalized movement direction, falling back to the aim at press time under the existing .15 threshold. Keep it during hitstop and for a maximum of 90 ms of active simulation afterward. Allow a press up to 90 ms before cooldown expires. Discard older early presses. Clear on pause, lost focus, death, level-up, arena replacement and controller loss. Do not buffer menu Confirm as a dash.

Resolve an eligible dash before normal movement. Integrate only min(dt, remainingDashTime) at dash speed. Apply ordinary exit motion only to remaining time. Resolve obstacles consistently and keep the existing dash-end shockwave exactly once. Retain .34 s of protection, .85 s of Knife buff, existing cooldown modifiers and contact rules initially. Make one clock own expiration. Do not subtract a full extra frame after a partial step. Show a short ready pulse near the feet and retain the HUD bar.

**Why.** A death after a precisely timed press teaches distrust. Extra invulnerability would hide the input defect and change balance for every Heel.

**Prove it.** Replay 20/30/60/120 Hz and irregular 8–50 ms sequences. Measure dash-only displacement on an open floor, target 3.52 ± .03. Verify a diagonal has equal length. Press once during a .055 s hurt freeze, once 60 ms before ready and once 160 ms early in separate trials. Expect 1, 1, 0 activations. Hold through a level-up and expect zero new dashes. Test wall, corner, charge, low-HP cooldown and Impact Dash. Verify no tunneling or duplicated shockwave.

### G02 · Keep the player readable under contact

![Contact with the first pack. The damage number and enemies compete with the red Heel.](hellcube-review/contact.png)

**Problem.** In the captured frame the Heel shares red-brown values with surrounding bodies. The clearest landmark near contact is the floating 8. Bright floor lights and spawn marks compete with the avatar. A player cannot judge a one-body gap if their own center disappears.

**Order.** Add a small dark contact ellipse and a thin high-contrast split ring centered at the true collision origin. Keep its projected radius consistent with the actual hurt area. Put an aim notch at the front. Render the near arc through occluding bodies with limited opacity, below hostile shots. Never draw the ring as an opaque disc. Exclude it from strong bloom. Use a distinct broken arc while invulnerable, returning to a steady ring on expiration. Give dash readiness one brief tick rather than another permanent meter.

Move outgoing numbers away from the protected area around the Heel. Aggregate same-target pellet numbers in an 80 ms window. Keep the exact underlying damage events. Show incoming damage with a separate outline and a brief directional mark from the damage source. Cull cosmetic debris and labels first inside a radius of roughly two projected player diameters. Keep bullets, hazard boundaries and contact targets visible.

**Why.** The collision origin is the most important information in a bullet hell. Painting the entire character brighter would lose weapon and animation detail and worsen the existing bloom.

**Prove it.** Capture all six Heels in the Bone Yard and Throne with no enemies, eight overlapping grunts, an elite volley and a boss cast. Review at 960 × 540, grayscale, numbers off and reduced flash. Ask five unfamiliar viewers to point at the center after a half-second exposure. Target at least four within one hurt radius in each dense case. Log misses by backdrop. Do not change collider size to pass.

### G03 · Explain damage, death and recovery

**Problem.** The current deathFlavor selects a joke from kills, level and Act. The Roguelike copy claims knowledge of what killed the player. The summary does not reliably teach the counterplay. A knockback vector alone cannot identify a projectile owner.

**Order.** Pass a small typed source descriptor through damage calls. Include attack kind, owner kind, pattern or hazard ID when known and position at impact. Append the last three accepted hits to an arena-local ring buffer after armor. Store simulation time, HP before/after, actual HP removed, dash readiness, available flasks and whether Second Wind fired. Ignore blocked hits. Copy a terminal snapshot before releasing the arena. Never infer an attacker from the nearest surviving monster. Use “Unknown source” when missing.

Display a factual first line such as “Bile Spitter · projectile · 7 HP lost.” Follow with one relevant suggestion from a fixed lookup, such as “Step sideways when the mouth opens.” Show the hint only if that cue actually exists. Keep the joke below. For Second Wind, show “Second Wind spent” once with restored HP and update the portrait badge. Never label the rescued hit as the killing blow.

**Why.** A useful death gives the player a different plan for the next run. A longer statistics panel does not explain an individual mistake.

**Prove it.** Kill the player separately by contact, orphaned projectile, volatile death ring, environmental hazard and Warden attack. Confirm source survives owner removal. Repeat through Second Wind. Ensure the next run has an empty history. Check HP math at fractional armor and lethal overkill.

### G04 · Teach Purge by showing its payoff

![Opening Slaughter. The objective is repeated while the benefit of a kill remains implicit.](hellcube-review/opening.png)

**Problem.** The opening shows “SURVIVE 1:01” and “HOLD OUT UNTIL 0:00” while a tiny meter reads “PURGE 0/14.” The second clock is the target, yet it resembles a conflicting time reading. The player still cannot tell how many seconds 14 kills will buy. Existing tutorial messages are timed at 1.2, 9 and 20 seconds. Timer cuts can advance tutorial timing without the player practicing the action.

**Order.** Keep one countdown. Replace the subtitle with “14 kills cut 5s” when those values apply. Derive the goal and cut from shared helpers used by triggerPurge. Current cut is round(4 + depth × .5 + (act−1) × 1.5). Clamp the displayed actual saving to time remaining. On completion briefly animate the timer delta beside the timer, reset the bar and leave the playfield clear. Use a visually distinct Purge cue. Never use the mandatory level-up sound here.

Teach dash just before the first clearly telegraphed lane attack. Suppress the hint after a successful dash. Offer Blood Flask only after meaningful missing HP and with stock. It heals round(maxHP × .35), so avoid urging consumption for a scratch. Teach Hellfire's bullet clearing only with a flask and incoming projectiles. Show the active device binding. Keep hints outside the avatar and prevent simultaneous prompts.

**Why.** The unique offensive risk/reward mechanic should be understood before a player learns to kite passively. Contextual instruction respects returning players.

**Prove it.** Test a fresh profile, second visit, manual fire, stock zero, full HP and a Purge with two seconds left. Ask first-time players after room one what a kill does to time. Target four of five explaining the mechanic without reading Help.

### G05 · Separate aim intent from automatic firing

**Problem.** Both assists default on. A neutral pad can search for a nearby target within 16 units. A mouse supplies a world position whenever valid. Identical “Auto Shoot” copy hides different aiming behavior. In addition, fireCd resets to 1/rate after crossing zero, losing elapsed overshoot. Effective cadence can depend on update frequency.

**Order.** Preserve current defaults for the first usability test. Explain each device in Options. Show the current aim notch and a subtle target bracket only during automatic acquisition. Give explicit aim immediate priority. Test two equidistant enemies separated by a wall before adding target hysteresis. If target swapping is visible, retain a visible legal target until a competitor is 15% nearer or the player aims away. Drop invalid or obstructed targets immediately. Never bend manual fire with assist disabled.

In a separate patch retain fractional cooldown overshoot during continuous firing. Reset stale negative debt when idle. Cap catch-up after a stall and avoid firing a stored burst when unpausing. Count actual volleys and pellets separately. Verify Hell Nail's sixth volley and Meat Grinder's pellet count before changing any DPS tuning.

**Why.** Reliable aim lets a player blame their choice of target. Stable cadence makes weapon comparisons meaningful on different displays.

**Prove it.** Cross both devices with all four assist combinations. Test neutral aim, explicit aim, obstruction, target death, idle → fire, overlay return and pad handoff. In a stationary 20-second trial without buffs, count volleys versus nominal rate × 20 within one volley at 30/60/120 Hz for rates below the simulation limit. Record any rate above the limit separately.

### G06 · Reduce campaign interruptions without silently changing progression

**Problem.** The previous bot run earned 18 levels in 14 combats. The current onLevelUp opens a modal. Level count is not necessarily the number of distinct interruptions. Measure both before deciding.

**Order.** First instrument modal opens, time spent, threat distance at resume and damage within one second of resuming. Ship N08's compact pause first. Require fresh dismissal. Offer a short “Ready” state that holds simulation until deliberate movement or fire after the final choice. Make it cancelable immediately. Avoid a forced countdown.

**Optional experiment.** Compare immediate spending with banking all earned points until the room clears, before rewards. Preserve XP, level cap, manual allocation, save behavior and point count. Specify what happens to unspent points on death before enabling the experiment. Keep immediate spending available because delayed upgrades change combat difficulty.

**Why and gate.** Repeated interruptions can make a high-kill build feel like a penalty. Delayed spending can also remove a life-saving stat upgrade. Compare matched runs for modal count, damage after resume, room deaths and player preference. Reject deferral if it creates lost points or noticeably worse survival. Roguelike must remain free of XP, leveling and bag management.

### G07 · Give each Heel a readable rhythm

| Heel | Problem to address | Implement first | Evidence required |
|---|---|---|---|
| Heel | Sixth shot is hard to anticipate | Five small marks under Hell Nail, sixth-ready highlight, consume on actual volley | Fire 12 volleys with a pause and miss. Exactly two highlighted shots. |
| Butcher | Execute range and healing can look like random damage | Small broken-health marker below the actual execute threshold, combine heal text per short window | Test just above and below 35%, overheal and simultaneous kills. |
| Knife | Dash doubles as offense but the buff can expire unnoticed | Drain the aim notch over the actual .85 s buff only while the signature is equipped | Dash, swap weapon and test last eligible shot. |
| Preacher | Homing and Hex can hide the value of target choice | One consistent Hex stamp above marked targets, refresh its duration without stacking labels | Check direct hits and secondary damage during and after the mark. |
| Sack | Slow movement looks like poor response if stagger is invisible | Distinct recoil pose on staggered non-boss enemies, visible recovery before pursuit | Compare victim position, stun duration and boss immunity. |
| Gravedigger | Spending Ash can silently reduce weapon output | Show Bone Picker bonus before and after purchase, including the cap | Test 19/20, 39/40 and 1199/1200 Ash plus non-signature gear. |

Compute these UI signals from live combat state. Never duplicate timers in CSS. Hide weapon-specific feedback when the gun is replaced. Compare one easy and one stressful room per character before adding passive power. The design goal is that players describe each Heel with a different verb after one room.

### G08 · Give pressure a shape

**Problem.** Surge begins on a 15 s timer and later repeats at roughly 16/14.5/13 s by Act. Ordinary replenishment can emit up to three packs when the horde is thin. A Purge and a Surge can therefore compete for attention. A fast killer may miss the reward of briefly owning space.

**Order.** Record ordinary spawn, Surge, Purge, active enemies, projectile count and incoming damage on one timeline. Prototype a 0.6 s hold on ordinary replenishment after Purge, retaining existing bullets and boss attacks. Delay only overlapping informational banners. Telegraph a Surge direction before the volleys, then show the attack without a second centered headline. Preserve pressure outside that interval. Do not add a damage bonus at the same time.

**Why and gate.** A visible breath makes an aggressive decision feel successful. Compare the same layout, build and seed. Check for idle time, easier farming and enemies spawning on the exit line. Reject if room difficulty collapses or the timer can be stalled. Test a low-damage player as well as a high-kill build.

### G09 · Make Warden attacks teachable

The current renderer passes .55 s into drawCastTelegraph. Verify it against the real attack state duration for each pattern. Capture the first cue, final locked position, first damaging frame and recovery. Drive visuals and collision from one attack description.

| Warden | Order | Why | Acceptance |
|---|---|---|---|
| Butcher | Show Cleave's actual blade lanes with dark gutters. Lock direction visibly before release. | A generic aura cannot teach a line attack. | Stand inside and immediately outside each marked edge. Damage agrees with the attack geometry. |
| Glutton | Animate Devour's intake toward its mouth, then use a different outward silhouette for release. | Players need to distinguish consumed bullets from dangerous projectiles. | Absorbed shots stop causing damage at the exact intake event. Test at point blank. |
| Crowned | Mark rotation directions at the emitters. Keep a dark lane between Mirror streams. | Counter-rotation becomes unreadable when bright trails merge. | Walk an intended opening with the slowest supported build, then test a dash route. |

Test phase boundaries during each cast. Cancel or finish old warnings consistently. Stop a dead boss from producing invisible delayed damage. Require a readable escape strategy for each introductory attack. If a pattern intentionally requires dash, teach that rule and verify the preceding attack permits recovery. Increase warning time in 100 ms steps before reducing bullet count. Preserve later mastery.

## 6. Art direction, graphics and model quality

### V01 · Rebuild the brightness hierarchy before adding detail · P0 for unreadable threats

**Problem.** In the opening capture, the brazier cores, loose sparkling cubes and firing effects approach the same bright values. The tiled arena carries high-frequency seams and colored patches across the playable floor. The late Crowned screenshot adds numerous damage labels, glowing enemy shots and two rows of perk chips. The image has a distinctive style, but almost every layer asks for equal attention.

**Order.** Save identical seeded frames at current settings first. Work in src/game/models.ts, src/game/shell.ts, src/engine/renderer.ts and the combat render block of app.ts. Combat currently requests bloom 1.15 and the menu requests 1.1. Reduced Flash scales the full-screen flash by .25. It does not directly reduce that combat bloom constant.

1. Reduce decorative light emission first. Try 40% lower emission from brazier cores and loose ambient sparks. Keep the brazier body solid. Reduce seam contrast and floor patch saturation by about one third in a second capture. Keep wear and strong ornament near the exterior wall. Leave gameplay colors unchanged for this comparison.
2. Compare current bloom with .85 and .65 using identical combat content. Inspect bright cores and the dark gaps between bullets at native size. Keep the highest setting that preserves visible separation. If isolated lights still dominate, change their material rather than dimming all shots.
3. Define a consistent vocabulary across Acts. Hostile shot = solid bright core plus dark separating edge. Friendly shot = narrow directional streak with less halo. Pickup = faceted object with a grounded shadow and slow bob. Spawn = hollow contracting frame. Active hazard = solid edged footprint with interior motion. Exit = vertical stable structure. Avoid relying exclusively on hue.
4. Separate nonessential VFX intensity from flash and shake. At low intensity remove long trails, excess gibs, duplicate sparks and peripheral pulses. Preserve attack timing, projectiles, hit information, hazard footprints and the avatar marker. Offer a reduced-gore option using the same particle controls.
5. In hud.ts collapse passive perk chips during combat to a count plus at most two short-lived relevant triggers. Keep complete stacks and descriptions in the character overlay. Reserve a fixed strip for boss HP and phase markers. Suppress streak headlines while a dangerous cast is active. Never place a timer delta over a telegraph.

**Why.** Strong art direction is visible in what remains legible during the worst second of a fight. Adding geometry before solving contrast can make the game look busier and play worse.

**Prove it.** Compare a 3 × 3 sheet of the same encounter at three bloom values and three effects densities. Include a high-contrast projectile crossing a brazier, a pickup inside a spawn warning and the Crowned at late phase. Ask viewers to mark the player, closest threat and safe lane. Reject any variant where a damaging shot disappears into a decoration. Review motion as well as still frames.

### V02 · Give each model a readable silhouette · P1

**Problem.** The authored models in src/gamedata/models3d.json already contain 56–81 parts per Heel, 32–43 per ordinary enemy and 60–74 per Warden. That is substantial detail at an avatar height of only a few dozen screen pixels. The contact screenshot demonstrates overlap between player and enemy shapes. A part count cannot establish whether a model is attractive or identifiable. Test silhouettes before adding cubes.

**Order.** Use the existing modeler via `bun run modeler` and the existing voxel compiler. Inspect drawPlayer, drawEnemy, role palettes and group pivots. Preserve model IDs, animation group names, weapon sockets, collider origin and scale conventions. Save the baseline model sheet with front, side, rear and game-camera views in idle, movement, windup and recoil. Include a black silhouette and actual 960 × 540 projected size. Then change one model family per commit.

| Model | Main shape to exaggerate | Motion cue | Avoid |
|---|---|---|---|
| Heel | asymmetrical shoulder and readable Hell Nail barrel | raised barrel before Showstopper | repeating tiny bright trim across both shoulders |
| Butcher | broad rectangular torso and three-barrel mass | short heavy recoil with planted feet | a silhouette resembling the Butcher Warden at equal display size |
| Knife | tapered narrow body and long swept rear accent | low forward lean during dash, clean recovery | permanent trails resembling invulnerability |
| Preacher | tall split headpiece and suspended focus | compact pulse on Hex application | a floating object indistinguishable from a hostile Wisp |
| Sack | low wide armored silhouette and slab weapon | weight shifts before the slug launches | moving the feet outside the apparent collider |
| Gravedigger | offset tool shape and visible pack | restrained collection gesture on a large pickup | a constant cloud of coin-like specks |
| Grunt | low forward wedge | shoulders pitch into contact | an attack pose unrelated to the damaging frame |
| Spitter | enlarged exposed mouth | inflate, hold, release, recover | hiding the shot source behind the head |
| Brute | wide stance and separated fists | visible compression before commitment | scaling the whole body until it covers nearby shots |
| Wisp | deliberate air gap and ground shadow | synchronized charge contraction | pickup-like idle sparkle |

Give Frenzied a forward swept crest, Armored a plate, Volatile a segmented warning band and Giant a proportional ground shadow. Keep modifier signals consistent across enemy types. For the Wardens, make blade, jaw and crown the dominant masses respectively. Show phase changes with a broken plate or altered posture, preserving warning colors. Do not add tiny ornament that vanishes at gameplay scale.

**Why.** Shape remains visible during color flashes and at small sizes. Players should recognize what a creature does before reading its name.

**Prove it.** Randomize unlabeled grayscale images at actual game size. Ask testers to match each enemy to a learned attack. Target at least 90% correct across 40 trials. Inspect every weapon at eight aim directions for detached hands, barrel clipping and projectiles appearing behind the muzzle. Compare portrait, roster and in-game palettes. Validate merged geometry, icon updates and frame time after rebuilding.

### V03 · Make movement, recoil and impact communicate weight · P1

**Problem.** Existing walk, kick, hitstop, decals and particles can all fire together. Repeated hitstop on the wrong events interrupts steering. Similar recoil across weapon sizes makes radically different builds feel interchangeable.

**Order.** Capture side-by-side clips of Hell Nail, Meat Grinder, Dead Weight and Sermon at base and high fire rates. Use the actual shot event for recoil. Start kick on the firing frame, peak over roughly 30–45 ms and settle before the next normal shot. Limit repeated displacement instead of accumulating offsets. Give heavy weapons more travel and a slower settle, with the feet remaining grounded. Keep attack direction accurate throughout. Align gait to traveled ground distance and freeze leg cycling against walls. Avoid scaling the collision body to animate breathing.

Use local flinch for ordinary hits. Keep global impact pauses exceptional. Compare the current .055 s hurt and .045 s Brute death freezes against a shorter variant while recording missed inputs. Preserve boss death punctuation. Remove repeated camera impulses on simultaneous kills before adding new feedback. Scale cosmetic debris by on-screen density.

**Why and gate.** A sharp weapon response comes from matching the shot, pose and visible hit. Long effects work against rapid target changes. Verify a 180° turn during recoil, wall press, low FPS, stacked kills, reduced motion and shake off. Reject any change that delays firing or moves the actual muzzle away from the intended trajectory.

## 7. Map generation, arena design and encounter quality

### M01 · Make the available routes meaningfully different · P1

**Problem.** src/game/map.ts creates eight rows. Row zero is battle. Row one rolls 22% treasure per node with at most one treasure and at least one battle. Two battle nodes can appear identical. If the UI exposes only room type, the decision can be arbitrary even when hidden encounters differ.

**Order.** Generate a diagnostic report for 1,000 seeds per Act. For each reachable node enumerate outgoing choices, duplicates by visible label, reward type, available recovery paths, forced consecutive elites and distance to the next shop or rest. Report paths with no meaningful distinction. Do not assume a random generator guarantees variety.

For same-type siblings, preview a verified differentiator such as arena layout, visible modifier or reward category. Compute it once from a stable node-specific seed and use the same descriptor during room creation. Hovering, changing tabs and rerendering must consume zero simulation RNG. Avoid promising a reward the generator cannot guarantee. If no real distinction exists, vary a sibling using a bounded deterministic rule. Keep the sole start, reachable boss, legal graph links and progression intact.

**Why and gate.** A path decision needs a reason. Showing a low-HP player the possibility of recovery is more useful than a permanent seven-entry legend. Verify every displayed descriptor against the actual room for the same seeds. All reachable branches must terminate at a valid Warden. Compare low-risk and high-risk routes by expected rewards and incoming damage. Do not guarantee a free heal after every difficult battle.

### M02 · Differentiate arenas through movement · P1

**Problem.** chooseLayout receives _act but ignores it. The first ordinary room is 55% open and otherwise braziers. Gate and Lanes both use two vertical walls centered near x = ±4.5 at z = 0. Their half-lengths differ by only .7. Colonnade, Cage and Braziers all use symmetric four-object arrangements. Different dressing cannot carry all three Acts by itself.

**Order.** Preserve the existing arena half-extents 12.05 × 7.05 initially. Prototype the following using layoutObstacles. Rebuild baked shells after each edit. Never move a decorative pillar independently of its collider.

| Arena | Keep or change | Intended decision | Failure to check |
|---|---|---|---|
| Open | keep clear, emphasize perimeter landmarks | practice open dodging and cross-lane aiming | unavoidable crossfire before first dash lesson |
| Colonnade | retain wide four-pillar spacing | break projectile sight lines while circling | hidden enemy fire through solid pillars |
| Gate | move one wall center to z=−1.5 and the other to +1.5 for a prototype | choose a short exposed crossing or longer covered diagonal | trapping a slow Heel against the boundary |
| Cage | retain tight center, test one widened exit | cut through center or orbit outside | a large enemy permanently seals both exits |
| Lanes | keep parallel extended walls for comparison | commit to a lane, escape at the end | spawn line blocking an entire channel |
| Braziers | reduce decorative glare, mark the solid base | distinguish cover from actual heat danger | a harmless light looks like a damaging zone |
| Throne | keep central casting space clear | learn the Warden's movement pattern | diagonal corner pillars hiding a required opening |

Test the Gate change alone before varying weights. For visual identity give the Bone Yard quiet cracked slabs and bone silhouettes beyond the walkable edge, the Gilded Maw heavy ribbed walls and restrained gold seams, the Throne dark stepped architecture with a crown landmark. Keep active floor values consistent across Acts. Use different exterior shapes before adding animated clutter. Add seeded layout history only if repeated layouts remain a measured problem.

**Why.** A player should describe a room by how they moved through it. Shifted cover changes the route while retaining the existing combat engine.

**Prove it.** For every Act × layout pair compare shellSeed and actual collision data. If geometry differs across Acts update the shared obstacle definition and every consumer, including asset generation. Use src/game/nav.ts's .5-unit grid for a reachability scan expanded by actor radius. Verify diagonals cannot cut through corners using the real collision functions. Spawn at every legal edge, reach the center and exit, dash into each wall at three angles and check projectiles from both directions. Test the largest relevant enemy separately. Compare runtime fallback and baked geometry in screenshots. Flag stationary enemies blocked for more than two seconds for investigation.

### M03 · Introduce hazards deliberately · P1

**Problem.** The recorded full campaign did not observe hazards. That is a coverage gap. It does not prove hazards are broken.

**Order.** Force one test room per modifier in src/game/data/acts.ts. Check Frenzy with fast melee, Ember Rain across cover, Swarm at high density, Glass with high burst and Tax before a market. Show a concise description at node inspection and at room entry. In Ember Rain record the warning boundary, active frame and expiration. Keep warnings visible behind impacts and away from opaque banners. Prevent a newly active hazard from covering the only legal entry location before control is available.

**Why and gate.** A new rule must be learned before a stacked encounter tests it. Require footage of each effect and an assertion on the changed gameplay value. Verify modifier state is cleared when leaving. Test actual hazard damage and successful avoidance separately.

## 8. Audio quality

### A01 · Separate warnings, rewards and repeated sounds · P1

**Problem.** triggerPurge calls levelup. triggerSurge uses bossRoar at altered pitch and volume. Distinct situations share learned meanings. The mixer already has master, SFX and music buses and per-event gaps, including 42 ms for shoot, 40 ms for hit and 45 ms for coin. Independent gaps do not limit the combined burst of a multi-kill.

Measured on existing source WAVs with FFmpeg volumedetect. Mean and sample peak are in dBFS, rounded. These values precede asset gains, per-event volume, codec conversion and overlap. They do not describe perceived loudness in the game.

| Source | Duration ms | Mean | Peak |
|---|---:|---:|---:|
| shoot | 90 | −5.2 | −2.9 |
| hit | 60 | −17.6 | −6.4 |
| hurt | 280 | −10.4 | −2.4 |
| dash | 180 | −15.0 | −2.6 |
| click | 40 | −13.5 | −9.0 |
| coin | 120 | −10.1 | −5.0 |
| denied | 140 | −9.6 | −5.3 |
| boss_roar | 950 | −9.9 | −1.3 |
| levelup | 550 | −13.8 | −4.0 |

**Order.** Inspect src/engine/audio.ts, src/gamedata/audio.ts and the arena event calls together. Preserve user volume and mute choices. Record post-master peak levels during sustained firing, a shotgun multi-kill, a Purge coinciding with a level-up and a boss transition. Do not normalize all files to equal peaks. Default shoot gain is already .5, hurt is 1.0. Listen to the mixed output before changing asset gains.

1. Reserve the existing levelup identifier for an actual level decision. Give Purge a distinct short existing nonmusical feedback cue after comparing candidates. Reserve the Warden roar for the Warden. Give Surge its own warning identity paired with an on-screen direction. If the library lacks a suitable cue, mark the asset missing and keep the visual signal.
2. Prioritize player hurt, impending attacks and dash over loot and repeated outgoing hits. Group simultaneous coins over an initial 80 ms interval into one cue. Keep every awarded unit of Ash. Limit repeated impacts by family before limiting critical warnings. Track active voices and dropped cues in the debug panel.
3. If measured masking persists, test a temporary 3 dB reduction of noncritical combat sounds during damage with approximately 15 ms attack and 160 ms recovery. Clamp overlapping reductions and restore the user's latest slider setting. Do not pump the entire soundtrack on every shot.
4. Keep navigation tick, selection, cancellation and failure distinct. Play no tick on an immovable edge. Avoid duplicate click plus confirm for a single action. Suppress repeated denial sounds while a user holds a capped slider.
5. Check title → hub → combat → boss → hub transitions, repeated rapid tab changes, a full loop boundary on each existing track, page hiding, resume and first interaction without autoplay overrides. Inspect the existing .45 s incoming fade before changing it. Verify a missing or undecodable asset leaves other sound categories usable.

**Why and gate.** The player should recognize danger with their eyes on a gap. Test headphones, laptop speakers, mono, low volume and mute. Ask listeners to identify damage, dash, Surge, Purge and level-up during dense play. Target at least four of five listeners identifying each event after one introductory example. Check for clipping in the mixed output, repeated clicks and lingering voices after pause. Run the same encounters muted and verify no required information is lost.

## 9. Living arenas and enemy intelligence

**Make this the next gameplay milestone after reliable controls.** The strongest direction for HELLCUBE is to let the player win by manipulating space. A satisfying story is “I baited the pack through a portal, waited for the wall to split them, then dashed across lava to kill their commander.” Build every system below toward a sequence the player can plan, execute and understand.

Deliver the following in order. Treat this as a separate playable branch until its gates pass. Do not combine all hazards in the first room. D01 → D02 → D03 → D04 → D05 → D06 → D07 → D08. D02 uses synthetic fixtures for future objects. Do not implement their runtime art or combat rules in D02. Keep the original layouts selectable for comparison. The existing smoke suite expects 21 shells. Generate the expected baseline keys from three Acts × seven original layouts and assert each exists. For extra layouts assert exact additional keys from the enabled registry. A count alone cannot detect a missing baseline shell replaced by an unrelated new shell. All numbers here are prototype values, not current mechanics.

### D01 · Create one authoritative description of the arena

**Problem.** The existing room shares static rectangular obstacles, a seeded baked shell and a player-directed navigation grid. A painted hole would still have a floor. A wall drawn only in models.ts would not stop shots. A moved collider with a stale grid would strand the horde.

**Order.** Add a typed room definition in src/game/layout.ts or a neighboring module and a runtime instance owned by Arena. Use stable IDs and world units. Keep immutable authored definitions separate from mutable phase timers. Use a discriminated union for pit, lava, slidingWall, movingProp and portal. Give each a footprint, enabled state, visual ID and a typed payload. A portal explicitly references an exit ID, inward trigger and outward direction. A mover needs start/end, travel, dwell and warning durations. A pit needs a recovery anchor. Store affect masks for grounded bodies, airborne bodies, shots and pickups. Validate missing links and overlapping illegal footprints at load time.

- Bake only permanent floor and walls. Omit floor tiles under actual pits. Do not bake any moving geometry into the shell. Render dynamic surfaces and moving bodies from the same snapshot used by collision. Rebuild all affected shell keys and verify the procedural fallback.
- Separate movement clearance, optical sight, projectile blocking and floor danger. A pit blocks ordinary walking but allows shots across it. A wall blocks bodies and shots. A portal is a traversal edge. Lava is expensive traversable ground. A warning is harmless until active.
- Advance time from unpaused simulation only. In each bounded substep advance the movers, resolve swept contacts, collect movement intents, sweep actors, resolve the earliest portal or boundary crossing, resolve landing and hazard damage, then apply remaining combat events against the resulting positions. Break ties by stable object ID. Process each damage source once per eligible interval. Never advance a wall through a level-up pause.
- Add a developer view for collision outlines, active footprints, pit recovery sites, travel envelopes, portal exits, navigation revision and destination arrows. Reuse existing developer tools. Keep all diagnostics hidden in ordinary play.

**Why and gate.** One spatial definition prevents a visible safe lane from being lethal. Freeze the game with a gate halfway across a corridor. Compare render outline, shot block, player stop point and grid. Resume at 20/60/120 Hz. Require matching terminal positions within .05 units and no phase drift beyond one simulation substep.

### D02 · Upgrade NavGrid before populating moving rooms

**Problem.** src/game/nav.ts uses a .5-unit grid, eight neighbors, an obstacle pad of .42 and a cached target cell. The standard Brute radius is .72. A valid point for a small actor may be impossible for a large one. update returns early if the goal cell is unchanged. A moving wall can change the correct path while the player stands still. The arena currently owns a player-centered flow field. Flank, regroup and firing positions need other destinations.

**Order.** Retain reverse shortest-path fields for shared destinations. Do not run an unrestricted search per creature per frame.

1. Define traversal profiles from actual body radius, grounded/airborne state and permitted links. Quantize radii upward into a small tested set. Include Giant and any size scaling. Expand solids by the profile radius plus a small clearance margin. Block centers outside valid arena bounds. For diagonal moves require both side cells and the swept path to be legal. Never use a thin visibility ray to certify body clearance.
2. Hold permanent solids in one mask and movers in another. Dirty only the union of previous and current expanded bounds when a mover changes occupied cells. Track topology revision separately from cost revision. Invalidate affected fields on blocked cells, heat transitions, portal changes and goal changes even if the player has not moved. Do not rebuild for purely visual animation.
3. Use travel time as the common unit. Ordinary step cost = world distance / reference movement speed for the profile. Multiply an active lava step by an initial factor of 6 for cautious units. Add predicted waiting time for a closing gate. Treat pits as impassable to ordinary planned walking. Let physical pushes and committed attacks cross a rim according to D03. Keep all costs nonnegative.
4. Add directed portal links from entry cells to validated exit landing cells. In the reverse search, when the **exit** is settled, relax its incoming **entry** cells with traversal cost plus estimated queue time. Store the next action as walk, wait or enterPortal with portal ID. Do not interpolate a vector directly across the room. Never blend an entry direction across a wall. Honor portal lockout in local action selection.
5. Cache fields by target cell, profile and applicable revision. Build the player field first. Share at most two initial flank targets per squad and a commander regroup target. For rare private targets use bounded local routing or reuse a nearby valid shared target. Evict stale entries. Measure memory and time before increasing the cache. Use an immediate collision guard even while a field rebuild is pending.
6. For an unreachable target, find the nearest legal reachable cell on the intended side. If none exists, report failure to the behavior layer. Never direct a body into a blocked cell. If a player is above a pit mid-dash, use their last walkable point until a valid landing is available. For portal congestion, wait outside the trigger or choose a different path.
7. Track progress along the assigned route. If an unstunned mobile actor advances less than .15 units for .6 s while trying to move, check occupancy, replan once and try a legal side step. After 1.5 s of failed progress release its slot and choose a reachable fallback. Exclude hold, telegraph, queue and intentional wait states. Log the cause. Do not teleport stuck enemies onto the player.
8. Apply soft separation after selecting a route, then project the proposed move back onto legal motion. Never let repulsion push a waiting mob through a wall or across a pit unless an explicit combat knockback allows it. Break symmetric blocking with stable ID-based priority.

**Why.** Intelligence should change the destination and the willingness to take risks. Every creature still needs competent locomotion. A stupid enemy is predictable and exploitable. An enemy rubbing against a wall looks broken.

**Prove it.** Add small synthetic maps to a pure navigation suite. Include a .42-clearance route rejected by a .72-radius unit, blocked diagonal, unreachable pocket, two equal paths, target inside invalid ground, gate closed with stationary player, reopened gate, portal shortcut, disabled exit, hot versus cold route and a blocked flank. Compare costs against a simple independent shortest-path implementation on tiny fixtures. Confirm deterministic ties. Profile 25, 75 and 150 actors as stress cases. Target navigation under 2 ms p95 on the chosen 60 Hz reference desktop, then adjust update intervals using measured results. Report hardware and frame distributions.

### D03 · Build pits that reward positioning

**Problem.** Flat arenas favor endless perimeter circles. A pit can interrupt that route and make knockback valuable. Instant death from an ambiguous edge would turn the same feature into a reason to quit.

**Order.** Prototype “The Split Floor.” Use two short rectangular voids away from center spawn and exit. Start with footprints centered at (−4,0) and (4,0), half-extents (.85,2.0). The narrow crossing is 1.7 units. Verify the complete takeoff and landing clearance against the actual player radius and corrected 3.52-unit dash. Keep a walkable route around both ends.

- Draw missing tiles, a broken bright stone rim, dark recessed sides and sparse falling debris. No luminous flat surface that looks like lava. Place an explicit safe starting side. Give a first-room hint “Dash across gaps. Push enemies in.”
- Ordinary grounded movement can fall when the actor's support point crosses the rim. Mark the real threshold in the debug view. During dash allow crossing. On dash end check legal support and collider clearance. An invalid landing produces a fall. Generic damage invulnerability does not create a floor.
- On player fall cancel attacks and pending dash, play a short readable descent, deduct a proposed 15% maximum HP once, then restore at the most recent safe grounded point recorded outside hazard and mover envelopes. If blocked, search outward for the nearest safe point with clearance. Reserve a guaranteed fallback during generation. Give .8 s of recovery protection. Never chain a fall at the same position. Route lethal damage through normal death and Second Wind handling exactly once.
- Grounded ordinary enemies can be knocked in. Award normal kill credit once for attributable player pushes. Move loot to the nearest safe rim. Deny duplicate rewards on cleanup. Flying Wisps cross voids with a stable shadow cue. Keep bosses on safe terrain in the first version. Never allow instant Warden kills.
- Keep blind pursuit on the nearest valid side of the pit unless a deliberate attack has passed its commitment point. Let a player bait a committed charge over the edge after a clear warning. Do not make every grunt automatically suicide at the first gap.

**Why and gate.** Crossing a short gap gives dash a route-planning use. Test walking in, diagonal crossing, dash ending over void, knockback, lethal fall with and without Second Wind, blocked return, loot recovery, last enemy falling and exit reachability. Verify no invisible floor in either render path.

### D04 · Add lava with predictable heat cycles

**Order.** Build “The Foundry” with two narrow crossing bands and permanent safe islands. Use cold crust → cracking warning → active lava → cooling. Prototype 2.4 s safe, 1.0 s warning, 1.6 s hot and .6 s cooling. Offset adjacent bands so at least one walkable escape remains. Use cracks, rising cubes and an outlined boundary. Make cooling harmless from the moment the active state ends.

Apply damage to grounded player and ordinary mobs using the same footprint. Start at 8% max HP per eligible player hit and 12% per eligible ordinary enemy hit. Respect existing hurt immunity. Use one shared environmental tick gate per target for overlapping lava tiles, initially 1 s. Never apply catch-up damage on resume. A protected dash may cross. Ending protection over hot ground makes the next eligible hit possible. Keep flying enemies exempt and visibly airborne. Do not put persistent lava under a spawn, guaranteed exit or portal landing.

**Why.** A cycle creates a timing decision. A permanently safe perimeter around an entirely decorative lava center adds little. Give players a reason to cross, such as a shorter firing route or a way to separate pursuers.

**Prove it.** Stand at the seam, cross during every phase, wait through two cycles, dash across the last hot frame, pause during warning and trigger a level-up on the boundary. Verify warning duration in simulation time, no double tick and a legal escape for the slowest Heel with dash unavailable.

### D05 · Build moving objects and sliding walls as separate mechanics

**Problem.** Static cover makes the safest loop repeatable. Moving cover should change shot lanes. A moving wall should change connectivity. Mixing both behaviors without a visual distinction invites unfair crushes.

**Order A — moving cover.** Prototype a heavy iron block traveling along a visible rail between (−5,−2) and (5,−2), half-extents (.7,.5). Start at 1.8 units/s with .8 s endpoint dwell. Block shots from both factions, push actors gently and keep them outside the swept volume. Show the next direction during dwell. Teach the player to follow it through ranged fire. Avoid passing through initial spawn.

**Order B — sliding gate.** Build two parallel routes. One gate warns for 1.2 s, closes over 1 s, stays closed for 2 s and opens over 1 s. Mark travel with floor teeth and an arrow. The other route must be open before closure begins. Predict closure from arrival time. A unit too late to cross waits outside the sweep or takes the longer route.

**Collision rule.** Use relative swept collision for a moving rectangle against a moving body. Carry a contacted body along the outward normal only as far as legal. If the next position would squeeze it into another solid, pit or hot tile, stop and reverse the mover. Use the same rule for enemies. Do not ship crushing damage in the first version. Resolve shots against the moving blocker at impact time. If a shot expires, remove it once. Use real body positions for aim and field rebuilding.

**Why and gate.** The player must be able to exploit moving cover without losing control to invisible force. Freeze mid-travel, stand between a block and wall, crowd a doorway, dash against movement, fire through a closing seam and compare layouts at low and high frame rates. Verify no actor overlap after resolution, no projectile through a solid and no permanently sealed exit. Log repeated reversals as a level-design failure.

### D06 · Give players and mobs the same paired portals

**Order.** Build “The Fold” with one bidirectional pair at approximately (−9,0) and (9,0), facing inward. Keep both landings visible on the initial teaching camera or show an edge indicator with the matching symbol. Distinguish them from the room-completion gate by shape, floor orientation and name. Pair both with the same rune and a unique notch pattern. Do not communicate pairing by color alone.

1. Validate every pair at room generation. Require legal standing points for supported body sizes, no overlapping entry/exit volumes and no lava, pit or wall sweep in the reserved landing zone. Keep a normal walking route in the introductory layout.
2. Trigger on a swept outside-to-inside crossing. Do not trigger on spawn inside a volume. Reserve the destination beyond the partner's rim along its outward normal using trigger radius + actor radius + .15 clearance. Check world bounds, solid clearance and nearby bodies. Try a deterministic short fan of alternate landings on the same safe side. If full, keep the actor on the entry side and show a brief blocked state. Never telefrag.
3. Transport position and rotate movement into the exit's local orientation. Preserve speed, ongoing dash time, HP, cooldowns and existing protection. Keep manual mouse aim directed at the cursor after reprojection. Rotate a committed dash consistently. Reset position interpolation and trails at the new position so no line crosses the arena. Avoid camera whiplash. Do not grant a fresh dash or renewable invulnerability.
4. Lock the pair per actor for .45 s **and** until that actor has left both triggers. Require a new crossing. One transit per substep maximum. Never use a single room-wide cooldown. Use stable priority for simultaneous entrants. Reserve slots briefly and release on death, cancellation or successful departure. Queue approaching mobs outside the activation disk. A blocked portal must become expensive for pathfinding.
5. Permit ordinary grounded mobs and Wisps to traverse. Exclude bosses, loot and projectiles in the prototype. Shots continue through open floor without teleporting. Communicate that rule through the visual design. Display a brief matching exit pulse before a mob arrives, starting around .25 s before transfer. Hold its entry commitment during the cue and revalidate the exit before completion. Delay new contact attacks for .25 s after enemy emergence. Do not erase a legitimate attack already in the world.
6. For planning, expose portal links to independent rank-1 units only after a witnessed crossing or an explicit order. Allow physical entry for every eligible body regardless of planning permission. Include that permission in the field cache key. A low-rank pursuer may follow a player's recent crossing or enter while chasing a visible target. A tactical enemy may route through the pair to reach a flanking position. A commander may reserve a limited number of portal slots while the rest approach normally. Never route an entire horde through an occupied portal simply because its geometric cost is low.

**Why.** Shared portals turn an escape shortcut into a prediction game. An enemy can follow, so the player must decide whether to flee, hold the exit or reverse course after lockout.

**Prove it.** Traverse both directions on foot and mid-dash. Stop on the exit. Return after release. Enter simultaneously from opposite sides. Block all candidate landings. Send 20 mobs through a pair. Kill a queued actor. Toggle a gate near the entrance. Pause during an arrival cue. Assert no bounce loop, no duplicated actor or loot, no teleport into danger, no permanently held reservation and no room progression event. Measure maximum queue time and demonstrate at least one valid walk-around choice.

### D07 · Make low ranks predictable and leaders worth killing

**Existing implementation.** Preserve updateSquads, chooseOrder, memberOrderFor, squadInfo and src/game/orders.ts. Grunt rank 1, Spitter/Wisp 2, Brute 3, boss 9, elite bonus +2. Rank ≥3 already commands. Non-boss order cooldown is 3.2–4.0 s. Initial commander search uses a 12-unit radius. The existing flank computes a point 3.4 units beside the player. When a wall blocks the approach, fallback can use the flow field toward the player. This makes a clever order collapse into an ordinary chase. Alternating flank sides by ID parity also cannot guarantee balanced groups.

**Order.** Separate intent selection, route planning and immediate movement. Keep combat rank independent of player XP, Act and Torment. A late-game basic grunt must remain predictably stupid. Improve the mix of commanders before giving all enemies perfect knowledge.

| Rank | Alone | Under orders | Deliberate weakness |
|---|---|---|---|
| 1 Grunt | chase current visible position directly. Use nearest walkable detour when blocked. Remove unsolicited weaving for the first test. | follow one explicit waypoint or rush instruction until expiry | commits to the chase, can be baited through a portal or into a warned lane |
| 2 Spitter | choose a reachable firing point with an unobstructed shot. Reposition after sustained obstruction | Hold or Spread with a reserved firing slot | obvious windup, no tracking after release |
| 2 Wisp | orbit with a visible side preference. Cross voids if airborne. | circle or screen the retreat path | predictable orbit, no omniscient intercept |
| 3+ Brute or elite | observe local cover and nearby allies. Choose a route to protect or intercept | leads a limited squad, retains its own attack recovery | issuing a visible order creates a punishable pause |
| Warden | select a phase-compatible order and reserve safe gaps in its own pattern | coordinates current adds within a pressure budget | killing adds reduces the next coordinated threat |

**Implement the decision cycle**

1. Build a perception snapshot at a staggered 5 Hz per tactical unit. Include visible player position, last seen position/time, two or three recent movement samples, traversable routes, hazards, allies and current attack commitments. Separate line of sight from reachability. Limit prediction to .35 s of observed velocity. Never read the player's pending inputs.
2. Use the existing integer rank only to determine authority. Keep a separate combat archetype. An elite Spitter becomes a commander while retaining ranged positioning and attack recovery. A Brute still cannot traverse a gap narrower than its body. A Warden owns phase policy even when another leader is closer. Resolve tactical intent in this order: death or stun, committed attack, immediate collision safety, valid order, archetype default. An order cannot interrupt an already telegraphed attack silently.

   Give a grunt the simplest legal approach. Direct when clear, shared flow around obstacles otherwise. Permit a brief last-seen pursuit after sight loss. If the target remains hidden, advance toward its last known area and reacquire. Use a fallback search waypoint to avoid permanently idle packs. No sophisticated ambush without leadership.
3. For a leader, gather nearby eligible followers reachable within a bounded travel time. Start with four followers per normal commander. Keep existing ownership until leader death, prolonged separation or expiry. Resolve contention by rank, then path time, then stable ID. Do not recruit another commander as a follower.
4. Generate candidates from the existing order types. Rush when a direct lane is available and the player is isolated. Flank when two distinct paths reach valid sides. Hold when ranged allies have clear firing slots. Circle when a wide orbit exists. Spread when the group is clumped. Regroup after separation. Reject unreachable, lava-bound or recently failed targets before scoring.
5. Normalize inputs to 0–1. Start with score = 3 × route feasibility + 2 × role fit + 2 × useful angle + 1 × available followers − 2 × hazard exposure − 1 × recent repetition. Reject impossible routes outright. Use a seeded tie break. Preserve the active order unless the replacement beats it by .5 or the old plan becomes illegal. Log the score components. Tune after watching behavior.
6. Assign actual positions rather than angle labels. For Flank sample left and right at 2.5–4 units from the last observed player point. Reject positions on solids, voids, unsafe exits or future gate sweeps. Reserve distinct slots, awarding the shorter viable route first. Route toward the **assigned position** when blocked. If only one side is viable, send some followers there and keep the rest in direct pressure. Never issue a fake two-sided flank.
7. Cue a commander with its order glyph for about .45 s. Show one brief matching badge per recipient, then remove it. Synchronize coordinated volleys after the warning, preserving a movement gap. Killing the leader during the cue cancels pending orders. On death, clear reservations, stale waypoints and leader bonuses. Allow completed projectiles to continue. Followers revert to their simple behavior before another commander recruits them.
8. Update the developer view to show rank, leader, order, current destination, path cost, chosen portal, time since last progress and fallback reason. Use separate RNG for cosmetic choices so muting effects cannot change tactics.

**Why.** A player should notice an intelligent enemy because its allies suddenly occupy different spaces. Making the leader a visible cause gives the player an answer to the difficulty spike.

**Prove it.** Use one fixed room and six grunts. Record 10 seconds without a leader, with a leader and after killing it. Alone, clear-line grunts approach the current player position. With a leader, show two distinct approaches around cover. After death show the group losing coordination. Repeat with both flank routes blocked, a portal short path and a moving gate. Verify a Spitter cannot shoot through cover and an elite never receives two conflicting orders.

### D08 · Ship one excellent room before multiplying combinations

1. **Act I, Split Floor.** One safe demonstration gap. Two basic grunts. Then a Brute with a clear commitment tell. Ask a new player to bait a fall. No lava or moving walls.
2. **Act I, The Fold.** One portal pair. A pickup visible across the room. Let the player cross once before demonstrating a following grunt. Keep the completion gate visibly different.
3. **Act II, Foundry.** Teach lava first. Add a rail block in a later room. One ranged group forces a choice between waiting behind cover and crossing early.
4. **Act II, Lockhouse.** One sliding gate and two stable routes. A commander orders a flank. Killing the commander should restore a simpler chase.
5. **Act III, Siege Relay.** Combine the portal pair with one gate and two attack roles. Reserve a permanent conventional escape. Omit pits and lava from the first combined test. Add one only after the base room passes.

For each room record a 30-second successful route, an intentional mistake, a recovery and a slow-build route without relying on a specific perk. Reject configurations where a new rule and its punishment occur on the same unreadable frame. Keep Warden arenas free of new hazards until their signature patterns remain legible.

## 10. Asset-specific production orders

### C01 · Fix authored animation playback first · P0 visual correctness

**Problem.** The 54 definitions in models3d.json contain more animation work than the current player renderer exposes. In drawPlayer, dash selects the dash clip with **at = 0**. All six authored dash clips declare .34 s. Actual dash travel lasts .16 s. The walk branch multiplies normalized progress by .62 even though the Sack's walk is .78 s. Shooting takes precedence over walking. Continuous auto-fire can therefore mask locomotion. The data-driven gun uses fixed local offsets .46 and .56 minus recoil. The computed bobY is used by the procedural fallback. These are stronger leads than asking for higher-resolution art.

**Order.** Verify the voxel animation evaluator with snapshots at normalized phases 0, .25, .5, .75 and 1. Replace fixed walk timing with the selected clip's declared duration. Sample dash from normalized travel progress, clamped before loop wrap. If the pose needs more time, blend a cosmetic recovery during the remaining protection window. Never lengthen simulation travel to match art. Layer shooting over upper-body groups while legs continue walking. Start with two representative models, Heel and Sack. Then adapt the Preacher's robe and floating parts separately. Derive hand and muzzle anchors from animated transforms. Preserve collision and gameplay aim.

**Why and gate.** Players see these poses thousands of times. Correct sampling improves every encounter without increasing model cost. Compare baseline and revised footage with sustained fire, diagonal walking, abrupt reversal, dash into a wall and standing still. Verify distinct dash poses, no walk-cycle discontinuity, no floating gun and an unchanged damage trace.

### C02 · Make the actual game match the portrait promise · P1

The built art under dist/assets/art is reference output. Edit model source and upstream art inputs, never the built JPEGs. The portraits show strong landmarks including the Knife's white scarf, Preacher's suspended violet object, Gravedigger's tool and the Wardens' distinct weapon masses. Build a side-by-side sheet of reference portrait, roster preview, live model and 64 px silhouette. Annotate the two landmarks that must survive each reduction.

| Existing groups | Direct instruction |
|---|---|
| heel_heel and heel_butcher, cape, head, arms | Keep horn negative space open from above. Separate the Heel's narrow armor from the Butcher's apron mass. Let the cape lag only after a turn. |
| heel_knife, scarf | Offset the scarf away from the gun silhouette. Shorten it in idle. Sweep it back at dash onset and settle without crossing the aim notch. |
| heel_preacher, halo, orb, orbOrbit, robe | Hold the orb on the weapon side. Keep the halo thinner than a warning ring. Use robe motion to show travel while firing. |
| heel_sack, core, torso, leg groups | Preserve the wide shoulders. Reveal the core during recovery. Make the slower .78 s stride readable below the torso. |
| heel_gravedigger, coat, cape | Separate coat hem from cape in rear views. Keep the shovel end visible when facing away. |
| spitter, sacL, sacR, maw, bubbles, drip | Expand sacs before attack, expose the mouth on launch and collapse after. Suppress cosmetic drips during hazardous volleys. |
| brute core, wisp orbit and orbit2 | Tie the Brute's exposed core to windup. Keep Wisp orbit geometry visually attached to its shell. Never let it resemble detached live shots. |
| boss_butcher weapon, boss_glutton belly and maw, boss_crowned crown and cape | Lock the weapon to Cleave, belly expansion to Devour intake and crown motion to Mirror rotation. Keep each release synchronized to gameplay. |

Create two ordinary cosmetic variants per enemy only after the base attack reads correctly. Change peripheral bone plates, horn damage, cloth and surface wear. Keep collider, warning anatomy, role colors and timings unchanged. Choose variant deterministically from room seed and spawn ID. Give elites a separate attached modifier layer so variant × modifier combinations do not require copied rigs. Test each at gameplay size before accepting it.

### C03 · Give repeated signature loot visible and mechanical variety · P1

**Problem.** Reward generation passes the current Heel's weapon ID. Repeated weapon rolls can therefore look like copies even when affixes change. The legacy model map also aliases nailgun → Hell Nail, scattergun → Meat Grinder, repeater → Whisk, handcannon → Dead Weight and hexorb → Sermon. Those aliases matter only when the legacy archetypes are actually used. Do not prioritize five unused replacement rigs over improving the six recurring guns.

**Order.** Start with a visual attachment determined by an existing significant affix. Preserve the base silhouette. Give each family one visible upgrade position, one signature animation and, later, two mutually exclusive sidegrades. The following sidegrades are experiments. They are not descriptions of current loot.

| Rig | Use existing groups | First visible change | Later choice to prototype |
|---|---|---|---|
| wpn_hellnail | topRail, plateL/R, muzzleCore | charge tabs count toward sixth shot | wider piercing line versus concentrated sixth hit |
| wpn_meatgrinder | barrelL/C/R, teeth, glowMaw | open jaw on execute-ready volley | tight cone versus close-range crowd push |
| wpn_whisk | barrelU/D, ribbon | alternating barrel kicks and draining dash ribbon | longer crit opportunity versus shorter high-speed burst |
| wpn_sermon | handle, halo, orb, orbit | keep Hex emission visually distinct from companion orb | fewer stronger marks versus wider mark coverage |
| wpn_deadweight | bandA/B, boneBlade, chainA/B | delayed chain follow-through after heavy recoil | longer stagger versus deeper piercing |
| wpn_bonepicker | boneCharm, brassPlate, shovelA/B | illuminate a plate at visible greed milestones | reliable minimum bonus versus higher reward for saving |

Use existing item fields to derive appearance where possible. Do not roll cosmetic state during draw. Add explicit persistent IDs only for truly new mechanical branches and version the save if necessary. Show attachment, signature retention and exact sidegrade tradeoff on cards. Measure damage over 20 seconds against one target, a line and a dense group. Reject a branch that wins every test without a meaningful cost. Verify icon, weapon preview, world model and loaded save agree.

### C04 · Expand sounds, music use and effects with a budget · P1

**Problem.** The game currently routes player shots through shoot or shootHeavy. Enemy attacks reuse these events with pitch changes. The audio gap limiter keys by event. Enemy fire can compete with player feedback even before mixing. Four existing track IDs cover the entire game. musicTrackForState returns title for death, hub for victory, boss for Warden combat and combat for default states including map, shop and rest. This can sustain pressure during decisions and return too quickly to familiar menu material.

**Order for effects.** Separate player and enemy event families before changing source files. Preserve fallback to existing assets. Use three short variations per high-frequency family as an initial production target, with no immediate repeat. Use a separate cosmetic shuffle bag. One volley emits one main cue regardless of pellet count. Keep a fixed recognizable attack onset. Use small variations on tails. Prioritize the following identities.

| Event family | Intended information | Visual partner |
|---|---|---|
| Hell Nail, Meat Grinder | dry mechanical snap versus short heavy blast | rail charge versus jaw opening |
| Whisk, Sermon | light paired mechanism versus hollow energy discharge | alternating barrels versus expanding orb |
| Dead Weight, Bone Picker | heavy impact and chain versus dry bone-and-metal clack | chain lag versus swinging charm |
| Spitter, Brute, Wisp | mouth pressure, heavy preparation, brief energy buildup | expanding sacs, exposed core, tightening orbit |
| Portal, moving wall, lava | travel direction, imminent closure, heat onset | paired rune, track arrows, cracking outline |
| Purge, Surge, commander | time saved, new pressure, coordinated order | clock delta, edge warning, leader glyph |

Use only approved source material. Track asset ID, source, rights, creator, version, gain, cooldown, fallback and peak in the asset manifest or a companion ledger. Keep all gameplay cues understandable when muted. Do not load all future variations at boot.

**Order for music direction.** First test the current supplied recordings with better state routing. Keep map and reward under a quieter decision mix. Let the death event finish before the title bed returns. Give victory a short pause before hub playback. Do not restart an unchanged track on each panel render. Check whether boss → reward → map causes unwanted rapid switches. Compare early and late combat after a 20-minute session. Record where repetition becomes noticeable. If additional approved recordings are available later, prioritize distinct Act combat and Warden identities, then a quieter decision-state option. Keep the original four IDs as fallbacks. Do not assume unused synchronized stems exist.

**Order for VFX.** Audit vfx_shockwave, vfx_hex_burst, vfx_purge, vfx_surge and vfx_frenzy separately. Give defensive clearing an outward low ring, Hex a compact target-local burst, Purge a clock-bound response, Surge a directional edge cue and Frenzy a restrained persistent accent. Ensure an effect cannot be mistaken for a damaging projectile after the active frame. Capture all five alone and in combination at minimum and maximum intensity. Test that changing quality or sound never changes damage, spawn order or loot.

**Why and gate.** Variation should tell the player what happened and reduce repetitive fatigue. Randomizing every warning weakens learning. Run a blind recognition test, then a dense two-minute stress test. Record dropped critical cues, peak voices, decoded memory and reports of fatigue. Remove variants that make identification worse.

## 11. Simulation mathematics and memory ownership

### T01 · Stabilize simulation time and collision · P1

**Problem.** app.ts caps realDt at .05. This prevents huge jumps but loses elapsed simulation time under sustained slow rendering. Faster movement, narrow hazards and moving walls make endpoint-only collision unreliable. Existing exponential damp in src/engine/math.ts is already appropriate for smoothing. Preserve it.

**Order.** Instrument first. Log real time, simulated time, intentional pause, hitstop and dropped time separately. Compare the current variable update to a fixed 1/60 s simulation accumulator on identical seeded inputs. Prototype up to five catch-up ticks per rendered frame. Cap and report excess debt instead of running an unlimited loop. Reset debt after a hidden tab or pause. Sample input once, latch edges until consumed and apply each edge once across substeps. Keep held movement available to every tick. Separate gameplay RNG from visual and audio variation. Interpolate rendering between previous and current transforms except on teleport, respawn and initial spawn.

Use consistent units. Keep positions in world units, velocities in units/s, rates in events/s, angles in radians, durations in seconds and squared distances in squared units. Use dist2 for radius checks. Normalize only above a small positive length. For exactly overlapping centers choose a stable fallback axis from the pair IDs. The present separation check skips d² ≤ 1e−6, so perfect overlaps need an explicit case.

For fast circular projectiles use relative position r, relative displacement v over the tick and combined radius R. Solve |r + t v|² = R² for the earliest t in [0,1]. Handle initial overlap first. For negligible relative motion use the static overlap result. Reject negative discriminants outside numerical tolerance. For walls use a swept circle against the rectangle, including rounded corner checks if the expanded box produces false corner hits. Resolve the earliest impact first and sweep the remainder only for allowed pierce or bounce behavior. Never test a segment across the discontinuity of a portal.

**Why and gate.** The player must see the same outcome at different refresh rates. Record seed, input tick, player position, damage events, order changes, drops and terminal state. Replay 30/60/120 Hz presentation plus a 150 ms hitch. Verify no extra shots, missed dash, double purchases or moving-wall penetration. Compare semantic events with tolerances for position. Keep the simpler implementation if the fixed-step prototype introduces unacceptable latency or CPU cost.

### T02 · Reduce horde costs without changing combat · P1

**Problem.** The enemy separation block in arena.ts scans pairs using a nested loop. For 150 eligible enemies the upper pair count is 150 × 149 / 2 = 11,175 per update before other collisions. This is a growth estimate, not a measured frame bottleneck.

**Order.** Profile the current implementation first. If separation or shot queries dominate, build one reusable uniform spatial grid per tick using arena extents. Choose cell size near the common interaction diameter and expand the neighbor search by the actual sum of radii. Support large elites. Store integer indices in reusable arrays. Process each pair once in stable order. Use a swept bounding box for projectile broad-phase queries and retain precise collision as the narrow phase. Account for movement during the solve. Rebuild or update buckets when positions change enough to invalidate them.

Keep a slow reference test. Randomize positions, coincident centers, large bodies and boundary cases. Compare candidate completeness against all pairs before accepting performance gains. In dense cells report bucket occupancy and pair count. No omitted contacts. Do not spend complexity on an optimization that loses to the reference at real enemy counts.

### T03 · Own memory explicitly in the browser · P1

**Current strengths.** Arena already reuses enemy objects and caps particles at 900, decals at 900, gibs at 240, texts at 70, hostile bullets at 1,800 and player shots at 360. The WebGL renderer uses a 26,000 × 11 Float32 instance array, exactly 1,144,000 bytes on the CPU before corresponding GPU buffers. Resize cleanup already deletes render targets. Preserve these wins. There is no measured leak claim here.

| Owner | Lifetime | Required action at end of lifetime |
|---|---|---|
| Application | one loaded game | release global event listeners and active audio sources on true teardown |
| Asset registry | shared immutable models, icons and decoded common effects | evict unused large optional assets under an explicit budget, never clear while referenced |
| Run | build, map, purchases, run metrics | remove references after end summary closes |
| Arena | enemies, projectiles, field cache, collision buckets, VFX | clear owner links, timers, stale portal reservations and debug references on room exit |
| Screen or modal | focus memory, temporary DOM, callbacks | cancel pending frames and observers, release detached nodes, restore caller |
| Export/import | ArrayBuffer, Blob, preview, temporary object URL | drop staging references after cancel or completion and revoke download URLs after use |

1. Add live/high-water counters for every capped family, renderer overflows, collision buckets, navigation cache, decoded audio and detached screen nodes. Separate cosmetic drops from gameplay drops. If instance capacity is reached reserve space for player, hazards and live bullets before particles. A simulated damaging bullet must never become invisible.
2. Inspect allocations inside hot loops. Reuse scratch vectors, candidate arrays and path heaps where profiling shows churn. Replace the hazard filter allocation with stable compaction only if material. Preserve object ordering wherever it affects damage resolution. Reset every pooled field, especially commanderId, order timers, portal cooldown, elite status, prior position and death credit.
3. Account for decoded audio using frames × channels × 4 bytes for Float32 samples. One minute of stereo at 44.1 kHz is approximately 20.2 MiB even when compressed transfer size is small. Measure actual durations. Keep frequent short effects ready. Evaluate streaming or loading one upcoming track plus the current track if memory is high. Check crossfades and slow-network fallback before changing the current loader.
4. Estimate render target memory from dimensions × bytes per pixel × attachments including depth and bloom. Measure separately from JS heap. Reuse buffers until actual dimensions change. Check repeated fullscreen and UI-scale changes for accidental target recreation. Recover gracefully from WebGL context loss or show an actionable reload message that explains save state.
5. Test 30 room transitions, 20 retries, 20 open/close cycles for each overlay and 10 resizes in one browser session. Collect heap snapshots after warmup, halfway and after identical idle periods. Inspect retained paths and detached nodes. Compare like-for-like live objects after collection in the profiler. Never rely on forced garbage collection in shipping code.

**Targets.** On named reference hardware start with a 16.7 ms frame budget at 60 Hz and a 33.3 ms fallback at 30 Hz. Report p50, p95, p99, worst hitch and missed-input count. Investigate retained memory growth above 10% after warmup on identical repeated workloads, then distinguish intentional cache growth from leaked owners. No monotonically growing arena count. No hidden projectile when saturated. Software-rendered automation is a functional check only.

## 12. Campaign safety and portable binary saves

### R01 · Stop silent save failure · P0

**Problem.** src/game/campaign.ts catches storage errors silently. saveCampaign sets updatedAt before storage success. loadCampaign can return null for missing, inaccessible, invalid or unsupported data. A player may believe the campaign is safe while the browser has retained nothing.

**Order.** Return explicit read outcomes: empty, loaded, unavailable, invalid and newerVersion. Return write outcomes: saved, quotaExceeded, unavailable and verificationFailed. Keep an in-memory current campaign separate from last confirmed persisted data. Mark a candidate timestamp on a clone, write once, read back and validate before showing Saved. Never silently replace an unreadable or newer record with a fresh profile. Show “Session only · Download your campaign before closing” on failure and keep Export accessible. Do not repeatedly toast the same error.

Audit every persistCampaign and syncRunToCampaign call. Document the last committed boundary in the UI. The existing sync copies levels, XP, unspent points, attributes, Ash, items, equipment and unlocked Act. It does not encode a running arena. Keep Roguelike ephemeral. Restrict replacement to the title or idle hub. If a run is live, export only the last safe campaign checkpoint with explicit wording, or disable the action with a reason.

**Why and gate.** Losing a developed character is more damaging than a rough animation. Test unavailable storage, simulated quota errors, malformed data, unknown newer version, reload after reward and failure during replacement. Verify the previous record survives and the player can still download the in-memory campaign.

### R03 · Implement real binary download/upload · P1

**Dependency.** Complete R01 first. Keep the codec, UI and persistence adapter independently testable. Authorize no live profile writes in automated tests.

**Product contract.** Add Manage Saves to title settings and the idle campaign hub. Display Heel, level, Torment, unlocked Act, Ash and last successful save. Actions are Download Campaign, Import Campaign, Restore Previous and Back. Use a local file picker. No network upload. Do not include settings, device IDs, telemetry, transient entities or a Roguelike run. State “Restores campaign progress at The Block. Live rooms are not included.”

**File format proposal.** Use a versioned .hcsav container with a MessagePack payload using a maintained browser-compatible implementation. Do not rename a JSON string to .bin. Keep the existing localStorage representation initially. Build an explicit plain campaign transfer object, independent of runtime classes. Use DataView for the fixed header. All multi-byte header numbers are unsigned little-endian. Use a tested library for CRC-32/ISO-HDLC to detect accidental corruption. This is a portable offline save, with no claim of tamper resistance.

| Offset | Bytes | Meaning |
|---:|---:|---|
| 0 | 4 | ASCII HCSV |
| 4 | 2 | container version 1 |
| 6 | 2 | campaign payload schema 1 |
| 8 | 4 | payload byte length N |
| 12 | 4 | CRC-32 of exactly the N payload bytes |
| 16 | N | one MessagePack object, no trailing data |

**Export algorithm**

1. Take a deep snapshot of the selected checkpoint. Validate it using the same domain rules as import. Include version, name, characterId, traits, baseAttrs, level, xp, attrPoints, ash, torment, unlockedAct, inventory including consumables, equipment, campaign stats, createdAt and updatedAt. Preserve item UIDs, rolled affixes and weapon specials. Do not regenerate loot from the current balance table.
2. Encode the object once. Use a provisional 4 MiB maximum total size. Before shipping, verify the largest legitimate inventory fits or revise the limit and tests. Reject oversize exports with a visible explanation. Never silently trim gear.
3. Allocate 16 + N bytes. Write the header and bytes, then decode the result through the import validator and compare semantic equality. Offer a Blob download named hellcube-[characterId]-[UTC-date].hcsav using an explicit user gesture. Revoke the URL after the download starts. Keep a retry action when embedding blocks downloads.

**Failure contract.** Use a canonical validated snapshot as the baseline. A preview must never call saveCampaign, persistCampaign, or a loader that reads the active key as a side effect. Extract parseCampaign(raw) as a pure function. Separate validation errors from storage errors and display an actionable message for each. Preserve the original bytes for unsupported versions. Do not update updatedAt during preview or a failed write. Treat backup, pending marker and active write as independently fallible. Test a fresh profile with no previous key as well as an existing profile. If no previous save exists and the import fails, restore absence, not a fabricated campaign.

**Import algorithm**

1. Read file.size before allocating. Require 16 through the configured maximum. Check magic, supported versions, exact equality of N and file.size − 16 and matching checksum. Reject truncated, extra or unsupported content before decoding. Use bounded decoder options for collection lengths, strings and nesting. Reject unknown extensions. If the chosen library cannot bound a resource, add a bounded preflight or use another maintained decoder.
2. Decode into staging only. Construct a new DTO from declared fields. Validate finite numbers, integer bounds, known character and trait IDs, legal unique traits, allowed item types and slots, legal item fields, unique item UIDs across bag and equipment, required weapon, valid consumable counts, valid timestamps and supported campaign version. Derive caps from current domain constants. Audit legacy saves separately. The existing attribute sanitizer allows values up to 40 while current spending caps are lower. Do not silently reduce a legitimate older build. Provide a named migration with fixtures or reject with a clear explanation.
3. Compute derived stats on a disposable clone. Reject nonfinite results. Compare the current profile and incoming profile side-by-side. Display name, level, Act, Ash, inventory count and save date. Label replacement clearly. Focus Cancel. Let the player download the current campaign first. Never import immediately on file selection.
4. Confirm with a fresh action. Recheck that the stored profile has not changed since preview, including edits in another tab. Store the previous verified raw value in a separate backup key. If backup fails, stop replacement and explain why. Write the new canonical profile, read back and validate. Swap in-memory state only after verification. On failure restore the prior value when possible, report actual recovery status and retain the downloadable backup. Do not claim multi-key localStorage writes are atomic.
5. For interrupted writes, keep a small pending-operation marker and a verified backup before touching the active key. On next boot validate active and backup separately. If active is valid, show which profile is present and offer restoration. If invalid, offer the verified backup. Never choose solely by timestamp. If adopting IndexedDB later, move active and backup writes into one transaction and retain migration tests.
6. On success refresh the hub from imported state, clear old screen memory and release temporary buffers. Restore Previous must preview and confirm using the same validation rules. Explicit permanent erase must disclose whether it removes backups as well. A failed import must never mutate the current run.

**Required tests.** Round-trip a fresh campaign, maximum level, nonzero unspent points, unusual names, all six signature weapons, upgraded equipment, full consumable counts and a large bag. Compare every persisted field and computed stat. Then test zero bytes, wrong magic, truncated header, bad length, corrupt payload, future version, duplicate UID, wrong slot, invalid trait, nonfinite stat, user cancellation, double confirmation, simultaneous tab update, storage quota failure and reload during replacement. Assert unchanged current profile for every rejected file. Test download then import in another browser profile and inside the private itch.io embed. Preserve one binary fixture per released schema.

**Why.** A player moving between browser profiles needs a durable checkpoint they can understand and restore. Keeping the portable format separate from runtime state avoids coupling saves to every new particle, AI field or portal timer.

## 13. Release plan and acceptance

### R02 · Prepare the itch.io build and prove it in the real embed

Run `bun run typecheck`, `bun run test`, then `bun run build`. Review dist/assets/manifest.json and confirm the intended art, shells, models and audio pack are present. Build the ZIP from the **contents** of dist. Verify index.html sits at the archive root, paths are relative and case matches. Inspect the archive for accidental developer files. Review the [official HTML5 publishing instructions](https://itch.io/docs/creators/html5) and [project quality guidelines](https://itch.io/docs/creators/quality-guidelines) when preparing publication.

- Start with a private desktop browser build. Test embedded and fullscreen play before advertising support. Click into the game, navigate without page scroll, return from another tab, change browser zoom, use Esc in fullscreen, reconnect the gamepad, test the first audio gesture and restore a campaign after reload. Report exact browser and OS versions. Do not advertise touch support without a complete touch control path.
- Verify WebGL2 failure has a readable message. Check slow first load, missing audio pack, missing optional image and a stale cached build. Provide progress and Retry for a real startup failure. Do not leave a blank canvas. Keep developer console access deliberate and unobtrusive.
- Use an honest cover with a recognizable Heel and one strong threat. Show actual screenshots of a readable dodge, a Warden pattern, a meaningful reward and a route decision. Keep developer overlays out. Show a moving arena only after it ships. Start the gameplay clip with an action and its payoff. Avoid long logo footage.
- Suggested page lead: “Shoot through a cube-built underworld. Every kill charges a Purge that cuts time off the fight. Keep your gear in Campaign or risk a fresh Roguelike run.” Follow with controls, browser requirements, local-save limitations, content warnings for gore and language, known issues and a build number. Verify asset provenance, credits and applicable content disclosures before publication.

### Human playtest script

Recruit five first-time players for the first iteration, including keyboard and controller users. Add experienced bullet-hell players separately. Small samples identify friction. They do not prove balance. Give no coaching in the first attempt. Ask for the following tasks one at a time.

| Task | Observe | Proposed gate |
|---|---|---|
| Start a run as Preacher, then reconsider and choose Knife | unintentional launch, offscreen focus, extra moves | zero wrong characters launched |
| Pick a branch, inspect gear, return | first reverse press, focus restoration | every return restores its origin |
| Buy one item and explain the change | mistaken purchase, hidden price, stat comprehension | four of five explain benefit and cost |
| Survive the first wave | first dash, first hit, inferred Purge rule | four of five explain the time reward |
| Lose a run and try again | understands cause, retained progress and first retry action | no confusion about permanent loss |
| Cross a portal and defeat a commander in the expansion | predicts pursuit, sees a tactical change | four of five notice at least one changed enemy behavior |
| Export, cancel an import, then restore in another profile | trust, preview comprehension, data integrity | zero unintended replacements or lost items |

After play ask “Which press did something unexpected?”, “What hit you?”, “When did you feel clever?”, “Which reward changed your plan?” and “Would you start another run now?” Record the first unprompted retry separately. Do not substitute a forced retry for evidence of enjoyment.

Extend the existing local telemetry only as needed for tests. Count rejected directions at borders, rapid reversals, time on each decision, modal interruptions, damage after resume, Purge seconds saved, ignored dash requests, commander lifetimes, portal transfers and stuck actors. Keep data local with an explicit voluntary export. Separate fresh and returning profiles, mode, Heel, input method and build. Avoid collecting raw personal data.

### Final handoff checklist for the implementing agent

Each milestone below groups multiple work units. Use the execution queue in section 2 to schedule them.

- [ ] **Milestone 1** N01–N03. Demonstrate the original 960 × 540 failure, then show the corrected trace. Include opposite-direction tests and held-input timing.
- [ ] **Milestone 2** N04–N09. Complete every screen contract. Provide labeled captures at small and large sizes and a real gamepad run.
- [ ] **Milestone 3** G01–G03, V01, C01. Demonstrate reliable dash, player readability, animation sampling and a truthful death explanation.
- [ ] **Milestone 4** R01 and R03. Show old campaign loading, export/import round trip, failed replacement recovery and a storage-disabled session.
- [ ] **Milestone 5** G04–G09, V02–V03, A01 and C02–C04. Measure comprehension, timing, mixed audio and weapon identity. Keep optional experiments separate.
- [ ] **Milestone 6** T01–T03 and M01–M03. Supply performance traces, deterministic checks, path coverage and measured memory ownership.
- [ ] **Milestone 7** D01–D08. Deliver one tested room per new rule, then the combined encounter. Hold unfinished combinations out of the public generator.
- [ ] **Release candidate** R02. Run the full campaign via `bun run fullgame` in a disposable evidence location or preserve previous evidence first. Test a full Roguelike run separately. Attach private embed results, human observations, known limitations and final build ID.

Stop a release for invisible focus, accidental destructive actions, save loss, unavoidable spawn damage, invisible lethal bullets, blocked progression, portal loops, a permanently sealed room or a reproducible crash. Defer cosmetic variants before compromising any of those gates.

**Final judgment.** The best next build is one where a player can pick a Heel without looking for the cursor, recognize the weapon by its firing behavior, intentionally lure a pack into a bad position, identify the commander who changed the fight and understand the exact mistake that ended the run. That sequence is the standard for deciding which changes deserve to stay.
