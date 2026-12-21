# Alpha04 — Visual / Video Evidence (honest limits)

## New visual experiments from Alpha03 A.blend
- `generated/experiments/A-dusk-dusk.png` — 1400×900, 32spp Cycles, 30s. A dimmer dusk variant. Used in promo opening/close. Still stylized; no new geometry/material/detail.
- `generated/experiments/A-aerial-aerial.png` — 1400×900, 32spp,39s. **FAILED framing**: roof fills most of frame, poor site reading. Kept as negative evidence; NOT used.
- No new full-resolution hero renders of B. Promo uses B interior as labelled alternative.

## Video A — Design walkthrough (G4-A)
- File: `generated/walkthrough/alpha04-design-walkthrough.mp4`
- 1920×1080, 15fps, 23.6s, 354 frames, H.264, no audio.
- Title → plan map → 120-frame real Blender path (from Alpha03 720×405 4spp source) with plan-map inset marker and chapters → two detail/alternative cards → qualification.
- Self gate W2 FAIL due **WV-04** (path passes through an unmodelled glass entrance; no actual door clearance) and **WV-08** (upscaled low-res path, no audio/subtitle file).
- PASS self: WV01 coverage, WV02 continuous3D, WV03 shot variety, WV06 continuity, WV07 fidelity. WV05 assumption-based (tiny map labels).

## Video B — Commercial concept film (G4-B)
- File: `generated/promo/alpha04-river-pavilion-promo-with-sound.mp4`; silent intermediate `alpha04-river-pavilion-promo.mp4`.
- 1920×1080,24fps,36.0s,864 frames,H.264 + AAC; mean −18.8dB max −2.7dB.
- Preproduction: promo-storyboard.json (brief, audience, logline, 3 acts, 13 shots assembled before edit).
- Narration: local macOS TTS Samantha, 11 per-line cues, exact timings; original narration text; no paid service.
- Music: original synthesized ambient pad/bell/air by numpy — no samples/licensing.
- Visual editing: slow 2D push/pan on actual model stills + Alpha04 dusk; letterbox, warm/teal grade, titles/captions/end card; Option B alternative clearly marked.
- Self gate P2 FAIL: **PV-03** (mostly 2D movement on stills, no new cinematic 3D moving shot), **PV-05** (original music exists but not professional sound design/mix review).
- PASS self: brief/storyboard, shot rhythm/edit, narration/captions, grade/titles, truthfulness, technical playback. 7 PASS/1 FAIL/1 ASSUMPTION.
- Not a mature-studio film; concept-level only. No false claim that this is built or approved.

## AI image/video route
- Attempted `edit_image` on Alpha03 A interior with strict reference prompt; error: requires Google Gemini API key (not configured). No image/video generated; nothing used. `evidence/ai-image-experiment.json`.
- Cannot conclude AI is worse/better; status BLOCKED_BY_EXTERNAL_DEPENDENCY. Did not bypass.

## Evidence
- media-checks.json: ffprobe, frame counts, audio volume.
- video-approach-comparison.json: V-A walkthrough vs V-B narrative film vs V-C blocked AI vs V-D old three.js baseline.
- production-gate-output.json: all targets fail; self review only.
