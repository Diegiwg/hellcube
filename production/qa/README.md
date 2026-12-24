# QA evidence

- `fullgame-report.md` / `fullgame-report.json` — last automated full-campaign run produced by
  `bun run fullgame` (`tests/fullgame.py` + `tests/fullgame_bot.js`). It plays a complete campaign
  through the real UI and the normal gamepad input layer, recording logic checks, observed
  animation/VFX state, the audio pack/SFX/music-track log, screenshots and heap/FPS samples.
- `evidence/fullgame/` — retained screenshots from that run.

The full-game bot is evidence for logic, regression, animation state and audio event wiring. It is
**not** a human playtest and does not judge fun, difficulty or audio mix. The critical-path smoke
suite lives in `tests/smoke.py` (`bun run test`).
