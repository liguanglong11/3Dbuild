# Alpha11 scripts · external visual intelligence

All outputs are in `交接包/docs/EXTERNAL_VISUAL_INTELLIGENCE_ALPHA_11_2026-12-21/`.
Heavy inputs `assets/` and `renders/` are ignored and not committed.

## Setup actually used (2026-12-21)

- Blender 4.5.10 LTS at `/Volumes/Blender/Blender.app/Contents/MacOS/Blender`.
- BlendLuxCore 2.10.2 extension:
  `Blender --command extension install-file -r user_default -e BlendLuxCore-2.10.2.zip`
  (download from https://github.com/LuxCoreRender/BlendLuxCore/releases/tag/v2.10.2 ; it fetched pyluxcore 2.10.1 + numpy from PyPI).
- Python venv `/tmp/a02_venv`: Pillow, numpy, opencv-contrib-python-headless==4.10.0.84, scikit-image.
- FSRCNN_x4.pb: https://cdn.jsdelivr.net/gh/Saafke/FSRCNN_Tensorflow@master/models/FSRCNN_x4.pb (41,661 bytes, Apache-2.0). Stored in /tmp only.
- The scene `renders/route_f_base.blend` is a copy of the Alpha10 F scene. Raw heavy assets copied from Alpha10 ignored assets. The frozen baselines are copied under the deliverable.

## Commands (from Alpha11 worktree root)

```bash
S=mbp/examples/external-visual-intelligence-alpha-11
D=交接包/docs/EXTERNAL_VISUAL_INTELLIGENCE_ALPHA_11_2026-12-21

# external renderer X1 (needs BlendLuxCore extension)
/Volumes/Blender/Blender.app/Contents/MacOS/Blender -b $S/renders/route_f_base.blend --python $S/render_luxcore.py -- $D/generated/external_lux hero,studio,gallery,tea 1400 900 32 luxcore 0.4
# studio was re-rendered separately at exposure 5.6 -> luxcore-studio.png (v1 kept under iterations)

# local AI super-resolution A1 (OpenCV 4.10 DNN SuperRes)
/tmp/a02_venv/bin/python $S/run_fsrcnn.py $D/generated/baseline_alpha10_fprime/fp-hero.png /tmp/fsrcnn_hero_5600.png /tmp/a11/sr_models/FSRCNN_x4.pb
# repeat for studio/gallery/tea; then Lanczos 2800x1800 -> generated/ai_esrgan/Alpha11_best-*.png

# comparison sheets
/tmp/a02_venv/bin/python $S/make_alpha11_comparisons.py
# evidence hash/metrics
/tmp/a02_venv/bin/python $S/make_alpha11_evidence.py
```

## Files
- `render_luxcore.py`: sets engine LUXCORE, enables Cycles node reader on materials, 32spp, OIDN, AgX and per-call exposure; returns JSON log. **Experiment only; it modifies no .blend.**
- `run_fsrcnn.py`: run OpenCV DNN super-resolution on one image.
- `make_alpha11_comparisons.py`: 3-way all views, Cycles-vs-LuxCore, FSRCNN detail, etc.
- `make_alpha11_evidence.py`: hashes, metrics, timings.

## Not run / blocked
- Cloud `edit_image`: error missing Google Gemini key; no output.
- Real-ESRGAN: binary got but 33.4MB weights failed to download; binary/model not committed.
- Unreal/D5/Twinmotion/V-Ray/Corona: research only.
- Photoshop: folder has no app.
