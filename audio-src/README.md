# audio-src — drop generated audio here

Put generated/recorded audio files in this folder using the **exact asset ids** from
[`docs/AUDIO_PROMPTS.md`](../docs/AUDIO_PROMPTS.md):

```text
audio-src/music_title.ogg      (or .mp3 .wav .flac .m4a .opus .aiff)
audio-src/music_hub.ogg
audio-src/music_combat.ogg
audio-src/music_boss.ogg
audio-src/shoot.wav
audio-src/shoot_heavy.wav
audio-src/hit.wav
... (see the table in docs/AUDIO_PROMPTS.md for all 28 ids)
```

Then run:

```bash
bun run audio     # compile only: audio-src/* → dist/assets/audio.hcaud + prints the table
bun run build     # full build (also compiles audio)
```

- The compiler transcodes with `ffmpeg` (music → stereo Ogg Vorbis, SFX → mono Ogg Vorbis) and packs
  everything into `dist/assets/audio.hcaud` (HCAU v1) with an index in `dist/assets/manifest.json`.
- At runtime the game loads that pack and plays the baked buffers. It does **not** synthesize
  anything that exists in the pack.
- Missing ids stay out of the pack; only those keep using the procedural WebAudio fallback.
- `HELLCUBE_AUDIO_CODEC=mp3` (or `wav`) switches the target codec (e.g. for Safari).
- Dev console (`F2` / `` ` ``) → `audio` shows `mode=pack|synth`, the decoded assets and the current
  music track.

This folder only needs the source files you want baked; generated packs live in `dist/assets/`
(build output, not committed).
