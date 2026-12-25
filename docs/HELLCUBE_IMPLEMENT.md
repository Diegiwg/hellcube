# HELLCUBE | Implementation prompt

For current work, copy the continuation block into a coding agent with the repository and the files under docs/hellcube-review available. Use an isolated working copy for each competing implementation. The complete manual is [HELLCUBE_PLAYABILITY.md](HELLCUBE_PLAYABILITY.md). The first assignment is deliberately narrow so a reviewer can verify the result before changing navigation rules.

## Archived first assignment · F1 completed

```text
You are implementing HELLCUBE in the current repository. Make and test the changes directly. Do not return a plan in place of code.

Assignment: F1 only, corresponding to N01 in docs/HELLCUBE_PLAYABILITY.md. Fix keyboard focus ownership, visibility and activation across the current menus. Keep the current destinations of directional navigation. Complete this unit and stop. Do not implement F2, redesign screens, change combat, modify saves, add packages, publish, commit or push.

Read sections 1 and 2, then N01 in full. Read N03 only for context about input devices. Locate actual implementations in src/app.ts, src/engine/input.ts, src/style.css and src/ui/screens.ts. Inspect tests/smoke.py. Check git status. Preserve existing changes and all evidence files. The baseline commit was a2447b4. If code has changed, reproduce before assuming the diagnosis still applies.

Run these commands from the repository root:
  bun run typecheck
  bun run test
  python3 docs/hellcube-review/focus_probe.py --sizes 960x540 1024x576 1280x720

The smoke script builds dist. If it fails before building, run bun run build separately and report the original failure. The focus probe starts its own local server. On the recorded baseline it intentionally exits 1 with nine failed steps out of twelve. Reproduce and record actual results. An environment or launch failure does not reproduce the defect.

Deliver these behaviors:
1. On the Roguelike roster, Right previews Butcher while Heel remains committed. Enter commits Butcher and focuses rl-start. The next fresh Enter reaches node-n_0_1. Each action runs once. Preserve those IDs and the original selection semantics.
2. After keyboard navigation or confirmation, native focus and the single logical focus agree. Keep the keyboard ring active after a synthetic click. A real mouse interaction can take control. Do not infer a real pointer just from a click event. Verify audio unlock, disabled guards and backdrop handling still work.
3. Reveal the focused control and its entire ring within the current pane without scrolling the host page. Retain this invariant after a rerender, font load, resize or UI-scale change. Cancel stale reveal work. Fix any minimum layout sizing that prevents it. Do not shrink the whole interface.
4. Keep ordinary Tab and Shift+Tab usable. In a modal keep navigation inside its controls and restore the opener if still valid. A text input must keep editing behavior. A focused range must respond to Left or Right exactly once per step, and Up or Down must leave the range. Guard against native and custom Enter or Space both activating the same action. Back wins over simultaneous Confirm. A held button must not trigger an action on the next screen.
5. Add automated regression cases for these behaviors using real browser input and the existing simulated gamepad infrastructure. Verify a pointer to keyboard to pointer round trip, a slider change of exactly .05, a modal return, a single activation and a resize with the target selected. Never use locator.click on the target under visibility test, scroll it from test code, force focus, inject a success state or weaken existing assertions.

Keep changes local to F1. Do not edit docs/hellcube-review/focus_probe.py, its baseline log or the review to make tests pass. Do not write generated output by hand. Never use a real player profile.

Run bun run typecheck, bun run test and all added tests after editing. Then run:
  python3 docs/hellcube-review/focus_probe.py --sizes 800x450 960x540 980x540 981x540 1024x576 1280x720 1920x1080
  git diff --check

Require exit 0, zero failed probe steps, zero page errors, all original smoke behavior preserved and the added cases passing. Capture before and after at 960x540 and 1280x720 for both Start and map. Visually check the focus ring and header overlap. The probe alone cannot prove these. Recheck at the largest UI scale the running build actually offers. If no scale control exists, state that explicitly. Do not invent a passing test.

If a check fails, diagnose it and retry within F1. If a real external blocker remains, finish independent checks and report exactly what is blocked. End with changed files, root causes, commands and exit codes, before/after step counts, evidence paths, unverified environments, and whether F2 is ready. Keep the next unit unimplemented.
```

## Continuation prompt · copy this block after the first handoff

```text
Continue HELLCUBE using docs/HELLCUBE_PLAYABILITY.md. Read the execution queue in section 2, the previous handoff and the actual working tree. Select the first unfinished work unit whose prerequisites are complete. If the last unit failed, finish that unit first. State the chosen unit and its exact boundaries, then implement it now. Do not stop at planning.

Read the relevant ticket and inspect the actual source. Treat baseline observations as historical. Treat prototype values as initial experiments. Preserve previously accepted behavior, existing user changes and all unrelated tests. Add a failing regression before modifying production behavior. For visual work, use a repeatable seeded capture and state the visible difference that must be demonstrated. For intended behavior changes, replace only conflicting assertions with stronger checks for the new contract and the reverse path. Explain every changed expectation. Do not modify the independent focus probe or its baseline. Use disposable profiles. Do not publish, push or overwrite personal saves.

Complete exactly one work unit. Run bun run typecheck, bun run test:nav, bun run test, the unit-specific tests, the strict focus probe at 960x540 1024x576 1280x720 and git diff --check. For any UI or input change repeat all seven F1 sizes. For experimental changes preserve the baseline and demonstrate the comparison. Do not enable unfinished experiments in the normal game. If the scope requires human evidence, label that gate pending and supply a reproducible scenario. Never treat simulated input as physical controller testing.

Return a handoff with unit ID, changes and reasons, affected files, preserved behavior, test commands and exit codes, before/after evidence, known risks, manual gates, and the next eligible unit. If a required automated gate fails, correct it before advancing. Stop after the handoff.
```

## Reviewer instructions

Run each candidate against an identical source snapshot including the untracked review materials. Use the same browser, tool permissions, test cases and time budget. Keep the original baseline immutable. Avoid giving one candidate another candidate's changes. Evaluate the diff and rerun the commands independently.

| Score | What earns it |
|---:|---|
| 30 | Strict seven-size probe passes all 28 steps with zero page errors. Check visible rings independently. |
| 25 | Fresh automated cases prove exactly-once activation, range input, modal return, device switching and resize, 5 points each. |
| 20 | Original smoke checks, typecheck, added tests and diff check pass, 5 points each. |
| 15 | Focus is legible at both requested capture sizes, no page jump or hidden labels, no interaction regression in a manual two-minute menu pass. |
| 10 | Small reviewable change, truthful evidence and no unrelated refactor. |

Reject a patch regardless of score if it weakens the oracle, fakes input, loses a profile, duplicates a transaction or breaks an original interaction. A missing measurement receives no credit until verified. Prefer the higher verified score. Use time and cost only to break a tie. This trial evaluates menu work. Repeat with G01 timing fixtures or D02 synthetic maps before assuming equal performance in simulation or pathfinding.
