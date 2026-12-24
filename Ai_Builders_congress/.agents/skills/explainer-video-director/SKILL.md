---
name: explainer-video-director
description: >-
  Directs and produces broadcast-grade animated explanation and hackathon pitch videos
  using Remotion, Three.js, SVG motion graphics, kinetic typography, and ffmpeg audio
  mastering. Use when building an animated explainer video, pitch deck video, voiceover-synced
  product demo, or 1080p/4K MP4 render from a script.
---

# Explainer Video Director — Broadcast Motion-Graphics Workflow

Use this skill alongside `remotion-best-practices` whenever generating a professional animated explanation or pitch video (e.g., 3-minute YouTube product pitch synced to a narration script).

## 1. Pre-Production: Script-to-Timeline Locking
1. Read the script (e.g., `Video/voice.md`) and any timing rubric (e.g., `Video/image.png`).
2. Split the narration into **6–10 crisp visual beats** (each beat ~10–25 seconds, never >30s on one static screen).
3. Respect exact hard timecaps (e.g., `3:00 max` = `5,400 frames @ 30fps` or `10,800 frames @ 60fps`).
4. **Audio-First Duration Locking:**
   - Generate or ingest per-scene voiceover audio clips first (`.wav` / `.mp3`).
   - Measure exact clip durations via `ffprobe -v error -show_entries format=duration -of csv=p=0 clip.mp3`.
   - Set each Remotion `<Series.Sequence durationInFrames={...}>` directly from measured audio duration + `0.35s–0.5s` breathing room so narration NEVER clips or overlaps.

## 2. Visual Direction (Apple / Stripe / Kurzgesagt Standard)
- **Canvas:** `1920x1080` (16:9 YouTube HD), `30fps` (or `60fps` for ultra-smooth UI motion), dark Obsidian Clinical / Deep Space palette (`#070b12` ground, `#38bdf8` cyan, `#92db67` bio-emerald, `#f8fafc` crisp white).
- **One Hero Visual Per Beat — Zero Slide Decks:**
  - Never dump full paragraphs on screen. Display **3–6 punchy keywords** + an animated visual metaphor (animated data comparison bars, flowing pipeline schematic, interactive 3D heart/organ, live ASTRA UI mockup, or SDG milestone cards).
- **Motion Physics:**
  - Use Remotion `spring({ frame, fps, config: { damping: 18, stiffness: 120, mass: 0.9 } })` and smooth expo-out interpolation (`Easing.bezier(0.16, 1, 0.3, 1)`).
  - Never leave a frame frozen — apply subtle continuous parallax drift, pulsing ECG traces, glowing data packets along connectors, or slow 3D orbital camera motion.
- **Typography & Safe Margins:**
  - `Space Grotesk` (display headings), `Inter` (clean labels), `JetBrains Mono` (live metrics, telemetry, badges).
  - Keep all critical text inside the `88%` title-safe area (`115px` horizontal, `65px` vertical padding) so YouTube player chrome and captions never cover key info.
- **Kinetic Captions (Optional Toggle):**
  - Clean bottom lower-third pill subtitles synced word/phrase-by-phrase for accessibility and muted viewing.

## 3. Asset & 3D Integration
- Reuse real project assets (e.g., HuBMAP `cardiac-hero.glb` rendered with `@remotion/three` or high-res pre-rendered 3D clips, `glass-heart.webp`, ASTRA live UI screen captures) so viewers see the real product rather than generic stock shapes.
- Keep WebGL rendering deterministic (`useCurrentFrame()` — never `Date.now()` or `clock.getElapsedTime()` inside Remotion compositions!).

## 4. Audio Mastering (`ffmpeg`)
- Normalize voiceover narration to YouTube broadcast target (`-14 LUFS`, `-1.5 dBTP` true peak) using `ffmpeg -af loudnorm=I=-14:TP=-1.5:LRA=11`.
- Duck subtle ambient synth underscore to `-22 dB` beneath speech and add light crisp UI/transition cues (`-18 dB`) at scene cuts.

## 5. Visual QA & Final Render
1. Render representative keyframe stills (`npx remotion still <CompId> out/still-sceneN.png --frame=<F>`) across every major scene and inspect each still visually for overlap, contrast, alignment, and legibility before full encode.
2. Open `npx remotion studio` so the user can scrub and review live.
3. Render final YouTube-ready MP4 (`H.264`, `yuv420p`, `CRF 16–18`, `AAC 192k`, `+faststart`):
   ```bash
   npx remotion render src/index.ts <CompId> out/ASTRA_Pitch_1080p.mp4 --codec=h264 --crf=17 --pixel-format=yuv420p
   ```
