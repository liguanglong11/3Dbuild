# Alpha 09 · Professional Visual Breakthrough — scripts

Everything here works with the frozen Alpha 08 KILN & CO design data. It does **not** alter the design project, Alpha 08 media, dirty data, or Vena JSON. All paths below assume the worktree root.

## Reproduce

```bash
# 1. Optional: refetch the exact CC0 assets (downloads are skipped if present)
/tmp/a02_venv/bin/python mbp/examples/professional-visual-breakthrough-alpha-09/fetch_cc0_assets.py
/tmp/a02_venv/bin/python mbp/examples/professional-visual-breakthrough-alpha-09/make_graphics.py

# 2. Route A: keep Alpha 08 geometry; replace materials with PBR maps + HDRI + retuned light/exposure
BLENDER="/Volumes/Blender/Blender.app/Contents/MacOS/Blender"
D="交接包/docs/PROFESSIONAL_VISUAL_BREAKTHROUGH_ALPHA_09_2026-12-21"
ORIG="交接包/docs/PROFESSIONAL_DESIGN_EXECUTION_ALPHA_08_2026-12-21/generated/blender/kiln-co.blend"
"$BLENDER" -b --python mbp/examples/professional-visual-breakthrough-alpha-09/upgrade_route_a.py -- \
  "$D/evidence/design.json" "$ORIG" "$D/evidence/benchmark.json" "$D/generated/route_a" \
  "hero,studio,gallery,tea" 1400 900 64 a mbp/examples/professional-visual-breakthrough-alpha-09/renders/route_a/route-a.blend 1.5

# 3. Route B: rebuild presentation geometry and props (69 design furniture positions unchanged), new light fixtures
"$BLENDER" -b --python mbp/examples/professional-visual-breakthrough-alpha-09/build_route_b.py -- \
  "$D/evidence/design.json" mbp/examples/professional-visual-breakthrough-alpha-09/renders/route_a/route-a.blend \
  "$D/evidence/benchmark.json" mbp/examples/professional-visual-breakthrough-alpha-09/assets \
  mbp/examples/professional-visual-breakthrough-alpha-09/renders/route_b.scene.blend
"$BLENDER" -b mbp/examples/professional-visual-breakthrough-alpha-09/renders/route_b.scene.blend \
  --python mbp/examples/professional-visual-breakthrough-alpha-09/render_views.py -- \
  "$D/generated/route_b" "hero,studio,gallery,tea" 1400 900 64 b 2.0

# 4. Controlled same-camera baseline: Alpha08 material/light on frozen Alpha09 cameras
"$BLENDER" -b "$ORIG" --python mbp/examples/professional-visual-breakthrough-alpha-09/render_control.py -- \
  "$D/evidence/benchmark.json" "$D/generated/control" "hero,studio,gallery,tea" 1400 900 24 control

# 5. C2 (2D-only control) and D (B + photographic finish)
for v in hero studio gallery tea; do
  /tmp/a02_venv/bin/python mbp/examples/professional-visual-breakthrough-alpha-09/photo_finish.py \
    "$D/generated/baseline_original/k-$v.png" "$D/generated/route_c2/c2-$v.png"
  /tmp/a02_venv/bin/python mbp/examples/professional-visual-breakthrough-alpha-09/photo_finish.py \
    "$D/generated/route_b/b-$v.png" "$D/generated/route_d/d-$v.png"
done
```

## Files

- `fetch_cc0_assets.py` — downloads the exact Poly Haven CC0 2k/1k PBR maps, 2k HDRI, and 14 scanned glTF models; writes `asset-provenance.json` with URLs, hashes and sizes.
- `upgrade_route_a.py` — cycles/replaces the Alpha08 shaders, adds HDRI, portals, exposure/AgX/DoF; **does not move architecture or furniture**.
- `build_route_b.py` — keeps the 52 architecture/camera objects, rebuilds furniture with refined geometry, replaces repeated primitives by lathed ceramic profiles, adds scanned assets, signage, original posters, lighting fixtures, fills, and a woven rug.
- `render_views.py` — named-camera Cycles renderer with timing log.
- `render_control.py` — old-look render at frozen Alpha09 cameras (same-camera baseline).
- `photo_finish.py` — deterministic non-generative grade (S-curve, split tone, clarity, modest bloom, grain, vignette, sharpening). No structure or content edits.
- `make_graphics.py` — original PIL typography for posters; no third-party artwork.
- `make_comparisons.py`, `make_media_page.py`, `make_evidence.py` — comparison sheets, relative media page and hashed evidence assembly.
- `render_motion_study.py` + `assemble_motion_study.py` — optional 56-frame, 1280×720/6spp non-narrative motion study of Route B via four gentle push-ins. It is **not** a walkthrough or promo; no audio, not AI. Assemble with `ffmpeg` after rendering.
- `verify_architecture_invariance.py`, `verify_furniture_invariance.py` — compare 45 architecture meshes' bounds/hashes and 69 furniture anchors against Alpha08/design.

Run the motion preview (after Route B exists):

```bash
"$BLENDER" -b mbp/examples/professional-visual-breakthrough-alpha-09/renders/route_b.scene.blend \
  --python mbp/examples/professional-visual-breakthrough-alpha-09/render_motion_study.py -- \
  "$D/evidence/benchmark.json" "$D/generated/video/frames" 14 6
/tmp/a02_venv/bin/python mbp/examples/professional-visual-breakthrough-alpha-09/assemble_motion_study.py
/tmp/a02_venv/bin/python mbp/examples/professional-visual-breakthrough-alpha-09/make_media_page.py
```

The intermediate `generated/video/frames/` directory is intentionally not needed after MP4 assembly; keep only `alpha09-motion-study.mp4`, its contact sheet, cards and metadata. It was moved to the untracked `renders/` working area.

## Notes and limits

- Route B's 1111 total objects (1074 mesh objects) include hidden library templates and many fine parts; counts are not quality claims.
- The scene uses Poly Haven assets under CC0 1.0. See `asset-provenance.json` and `交接包/.../evidence/asset-provenance.json`.
- AI image/inpainting route C was attempted and blocked by missing provider credentials; no generated or paid AI output exists in this round.
- Renders are Cycles CPU. Each route's timings are in the route logs copied to the deliverable `generated/route_*/` and `evidence/routes.json`.
- Assets total about 63 MB; the `.blend` models are kept under this example's `renders/` and are not copied into the deliverable to avoid duplicating textures. Their absolute paths, sizes and hashes are recorded in `evidence/routes.json`.
- Original Alpha08 files remain untouched at `交接包/docs/PROFESSIONAL_DESIGN_EXECUTION_ALPHA_08_2026-12-21/generated/blender/`.
