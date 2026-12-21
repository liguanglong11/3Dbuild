# Alpha10 scripts · KILN & CO visual realism

All outputs are in `交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21/`.

## Reproduce

Heavy inputs stay in ignored `assets/` and `renders/`. They are not committed.

- `renders/route_b_base.blend` = copy of Alpha09 verified Route B scene; built by `../professional-visual-breakthrough-alpha-09/build_route_b.py` from Alpha09 assets. To rebuild from clone: run Alpha09 `fetch_cc0_assets.py`, `upgrade_route_a.py`, `build_route_b.py`, then copy its `renders/route_b.scene.blend` here as `route_b_base.blend`, and copy its `assets/` to this example's `assets/`.
- Then download the Alpha10 people/fruit sources (URLs and licences in `asset-licenses-alpha10.json`; local raw files are not redistributed):
  - Ten24 OBJ package: range-select `RAW`? No — use `OBJ+Package.zip` via `remotezip`: `OBJ Package/OBJ/Decimated/Ten24_Sample_100k.OBJ`, `.mtl`, `OBJ Package/Colour Maps/JPG/Colour_8k.jpg`; downscale to `assets/humans/Ten24_Colour_2k.jpg`.
  - xoio zip: `TIF/09_Walking_guy_01_Front.tif` -> RGBA PNG via `tifffile` + `imagecodecs` -> `assets/people/09_Walking_guy_01_Front.png` (12 back cutout also extracted).
  - `assets/humans/pedestrian_female.glb` + `pedestrian_male.glb` from reBot-DevArm; `UAL2_Standard.glb` and License.txt from OpenGameArt Quaternius zip; Poly Haven 1k glTF for `food_apple_01`, `food_pears_asian_01`, `food_lychee_01` -> `assets/models/food_*`.

Commands (from worktree root):
```bash
B="/Volumes/Blender/Blender.app/Contents/MacOS/Blender"; S=mbp/examples/professional-visual-realism-alpha-10
$B -b --python $S/build_scan_scene.py -- $S/renders/route_a
$B -b --python $S/build_rig_scene.py -- $S/renders/route_c $S/assets/humans/pedestrian_female.glb Walk_Loop 15 $S/assets/humans/UAL2_Standard.glb -150
$B -b --python $S/build_env_auth.py -- $S/renders/route_f
$B -b $S/renders/route_f_scene.blend --python $S/render_views.py -- 交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21/generated/route_f hero,studio,gallery,tea 1400 900 64 f
python $S/photo_composite_route_b.py
python $S/photo_finish.py $S/renders/route_a/A_scan_far_hero.png 交接包/docs/PROFESSIONAL_VISUAL_REALISM_ALPHA_10_2026-12-21/generated/route_e/E_hybrid_scan_post_hero.png
$B -b --python $S/render_walk_preview.py -- $S/renders/walk_preview
python $S/make_alpha10_comparisons.py
python $S/make_alpha10_evidence.py
```

After F raw renders: for v in hero studio gallery tea: `python $S/photo_finish.py .../route_f/f-$v.png .../route_f/fp-$v.png`.

## Scripts

- `build_scan_scene.py` — Route A Ten24 scan setup; far=hero, mid aux 38mm, near aux 60mm; v2 adds smooth shading and warm 22W fill.
- `photo_composite_route_b.py` — Route B 2D cutout compositing, color match + shadows; far/mid/near; also v1 raw and face crop.
- `build_rig_scene.py` — Route C Quaternius pedestrian + Walk_Loop + optional UAL2 library import; aux mid/near cameras.
- `render_walk_preview.py` — 16 sampled Walk_Loop frames at 800×450/6spp.
- `build_env_auth.py` — Route F: glaze test tiles, shelf labels, fruit, DoF and light restore to D′ energies.
- `render_views.py` — named camera renderer with log.
- `photo_finish.py` — deterministic non-generative finish (copied from Alpha09).
- `make_alpha10_comparisons.py` — 6 route overview, human far/mid/near, baseline-vs-best, defect zooms, failures strip.
- `make_alpha10_evidence.py` — final metrics, image index, timings and file hashes.

## AI / licensing

- D: `edit_image` actually failed with missing Google Gemini key. No image output, no paid call. Do not fabricate.
- A: Ten24 free for commercial use, credit requested; no signed release checked.
- B: xoio allows use but states people were photographed without knowledge/consent; no model release; do not redistribute raw files.
- C: Quaternius CC0; pedestrian built by reBot-DevArm at pin URL. UAL2 CC0 but idle retarget failed.
- F fruit: Poly Haven CC0.
- Raw heavy assets are in ignored directories; only outputs and evidence are committed.
