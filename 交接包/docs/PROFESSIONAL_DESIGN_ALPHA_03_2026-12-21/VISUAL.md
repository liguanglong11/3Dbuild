# Alpha03 — Visual / Material / Model Evidence

**Status: improved concept visual, but L2 Client-Proposal gate = FAIL.** See REPORT and quality-gate-output. This file is not a claim of professional design quality.

## Rendered from actual Blender scenes
- `generated/blender/A.blend` / `B.blend` — editable Blender4.5.10 LTS master (Y-up in exported GLB; z-up in Blender).
- `generated/blender/A.glb` / `B.glb` — Blender-exported GLBs (5.5/5.2MB), simpler external exchange.
- Final Cycles stills: `A-final-exterior.png`, `A-final-interior.png`, `A-final-detail.png`, `B-final-exterior.png`, `B-final-interior.png`, `B-final-detail.png` at 1400×900, 32 samples CPU, OIDN. Timings: A 60.3/75.7/58.9s; B 32.8/60.6/59.7s (approx wall).
- Detail close-ups turned out too tight/empty (chair+wall/table edge); they are kept as **failure evidence**, not presented as hero images.

## Option A — River Reading Room / material & object language
- Palette: oak `#ad7950`, light oak `#d9b385`, travertine/stone `#d9d4c7`, sage `#596e5c`, rust `#b06946`, brass `#b08d59`, off-white plaster `#e7dfd0`, glass `#bcd7e2`.
- Design elements: floor-to-2.15m shelves with individual book boxes; entry/info desk; reading rug and low tables; lounge chairs; tea counter with espresso machine and pendants at x17.2/18.46/19.72/20.98; display plinths with vases; workshop tables; shelf end sign; wood ceiling slats over reading; floor lamp; three potted plant clusters; removable timber fins at west porch; sheer curtain south reading edge.
- Scene stats: 728 objects, 708 meshes, 27 materials, 10 lights, 6 cameras.
- Camera: exterior from south-east; interior from x7.1,y1.2 looking down central aisle to tea bar; detail at x17.4,y2.25 (failed composition).

## Option B — Community Design Atelier / material & object language
- Palette: light birch `#c5a271`, pale oak `#ead2a3`, orange/terracotta `#cf6e3e`, teal `#819989`, warm white `#ebe4d5`, bronze `#9f8261`, amber screens `#dca44f`, water/glass blues.
- Design elements: modular white/orange exhibition panels & plinths; archive shelving full of books; reading bench; community workshop tables + stools; coffee cart and 3 pendants; atelier/shared table; project meeting table with chairs; display screen; sideboard with books; potted plants; amber translucent exterior screens; orange rugs.
- Scene stats: 701 objects, 680 meshes, 28 materials, 11 lights, 6 cameras.
- Camera: exterior from south-east; interior from x14.2,y1.2 looking east into archive + atelier/tea; detail at x17.4,y2.25 (failed composition).

## What the new visual route fixes vs Alpha02
- Alpha02: primitive boxes/flat colors, no realistic light/glass; user rejected as 毛坯/极其简陋.
- Alpha03: Blender Cycles PBG; procedural grain/bump variants; actual transmissive glass; soft shadow contact; sky/sun+area/point lights; visible interior depth/books/furniture; higher object count.
- Still not: photoreal scanned HDRI, true woven/fabric textures, people, meaningful material junctions, lighting calculations, comprehensive professional drawings.

## Continuous walkthrough
- Blender python camera path: 120 frames, 720×405, Cycles 4spp; camera starts at south approach, passes threshold and moves to bookshop aisle then tea bar. No Ken Burns still-image fake. A low-resolution proof; not a polished commercial film.
- `generated/walkthrough/alpha03-walkthrough.mp4` (if file listed in final manifest).
- No music/sound; captions may be added by post-processing, but camera motion is truly 3D.

## Paths / reproducibility
- `mbp/examples/professional-design-alpha-03/build_blender_scene.py` constructs both .blend from inherited HABS-based geometry JSON.
- `render_views.py` produces final stills; `render_walkthrough.py` produces true frame sequence.
- `mbp/test/24_professional_design_alpha03.test.mjs` checks presence, gate result, and basic media integrity (not quality proof).
