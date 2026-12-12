# Demo video

Marathi voice-over walkthrough of all four roles (2 min 41 s):

- `mednexus-demo.mp4` — final render (1920×1080, 25 fps)
- `narration.md` — per-scene script; sentence-level VTT timestamps in `audio/`
- `demo-video.config.mjs` — Playwright choreography for the live scenes
- `overlay/` — title and outro screens
- `assets/patient-photo.png` — photo uploaded during the profile scene

Scenes `m01`–`m06` drive the real UI (patient, doctor, network admin); `m00`/`m07` are HTML overlays.
The recording pipeline is the Qoder `demo-video-agent`; regenerate with:

```bash
node "$DV_ROOT/engine/cli.mjs" tts     --config demo/demo-video.config.mjs
node "$DV_ROOT/engine/cli.mjs" record  --config demo/demo-video.config.mjs
node "$DV_ROOT/engine/cli.mjs" compose --config demo/demo-video.config.mjs
```

The app must be running with seeded data. The config targets `http://127.0.0.1:4100`
and can be overridden with `DEMO_BASE_URL`.
