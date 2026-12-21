#!/usr/bin/env python3
"""Assemble machine-readable Alpha 09 evidence from actual outputs (no scoring invented here)."""
import json, hashlib, shutil, sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[2]
D = ROOT / "交接包/docs/PROFESSIONAL_VISUAL_BREAKTHROUGH_ALPHA_09_2026-12-21"
E = D / "evidence"; G = D / "generated"
VIEWS = ["hero", "studio", "gallery", "tea"]


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def rec(p, root=ROOT):
    p = Path(p)
    return {"path": str(p.relative_to(root)) if p.is_relative_to(root) else str(p), "bytes": p.stat().st_size, "sha256": sha(p)}


# copy source-of-truth metadata into the deliverable
shutil.copy2(BASE / "asset-provenance.json", E / "asset-provenance.json")
shutil.copy2(BASE / "renders/route_b.scene.manifest.json", E / "route-b-scene-manifest.json")
shutil.copy2(G / "route_a/a-render-log.json", E / "route-a-render-log.json")
shutil.copy2(G / "route_b/b-render-log.json", E / "route-b-render-log.json")
if (G / "video/motion-study.json").exists():
    shutil.copy2(G / "video/motion-study.json", E / "motion-study.json")

renders = {
    "baseline_original": {v: f"generated/baseline_original/k-{v}.png" for v in VIEWS},
    "control": {v: f"generated/control/control-{v}.png" for v in VIEWS},
    "A": {v: f"generated/route_a/a-{v}.png" for v in VIEWS},
    "B": {v: f"generated/route_b/b-{v}.png" for v in VIEWS},
    "C2": {v: f"generated/route_c2/c2-{v}.png" for v in VIEWS},
    "D_prime": {v: f"generated/route_d/d-{v}.png" for v in VIEWS},
}
manifest = json.loads((BASE / "renders/route_b.scene.manifest.json").read_text())
provenance = json.loads((BASE / "asset-provenance.json").read_text())
metrics = json.loads((E / "final-metrics.json").read_text())

routes = {
    "schema": "maibuild/alpha09/routes/1.0",
    "round": "3DBUILD-PROFESSIONAL-VISUAL-BREAKTHROUGH-ALPHA-09",
    "date": "2026-12-21",
    "source_design": {"path": "evidence/design.json", "sha256": sha(E / "design.json"), "equals_alpha08_source": sha(E / "design.json") == sha(ROOT / "交接包/docs/PROFESSIONAL_DESIGN_EXECUTION_ALPHA_08_2026-12-21/evidence/design.json"), "furniture_count": len(json.loads((E / "design.json").read_text())["furniture"])},
    "benchmark": "evidence/benchmark.json",
    "arms": [
        {"id": "baseline_original", "kind": "delivered reference", "executed": True, "camera": "Alpha08 delivered camera settings", "geometry": "Alpha08 delivered .blend (see reproducibility note)", "materials": "19 procedural Principled colours; 6 simple Noise bump; 0 image maps", "light": "Alpha08 sun+sky+10 high-power fixture groups", "outputs": renders["baseline_original"], "timings_s": None, "decision": "baseline only; known overexposure/occlusion", "notes": "Read-only copies; hashes match Alpha08 originals."},
        {"id": "control", "kind": "controlled old-look baseline", "executed": True, "camera": "Alpha09 frozen benchmark (hero/studio same as Alpha08, gallery/tea reframed)", "geometry": "Alpha08 saved .blend", "materials": "Alpha08 procedural", "light": "Alpha08 procedural", "render": "Cycles CPU 24 spp, 1400x900, denoise, Alpha08 AgX", "outputs": renders["control"], "timings_s": {"hero": 38.0, "studio": 37.9, "gallery": 40.9, "tea": 50.9}, "decision": "comparator only; isolates camera/reframing", "notes": "Re-render differs from Alpha08 delivered stills in tone; see evidence/reproducibility.json. It is the faithful controllable old-look at the frozen camera."},
        {"id": "A", "kind": "3D render upgrade: PBR + HDRI + light/exposure", "executed": True, "camera": "frozen benchmark", "geometry": "Alpha08 geometry unchanged (581 mesh objects in both)", "materials": "Poly Haven CC0 texture maps (colour, OpenGL normal, roughness, displacement-as-bump) on concrete, plaster, veneer, terrazzo, marble, linen; principled glass/ceramic retune", "light": "HDRI kloofendal_43d_clear_puresky 2k, sun 2.0, rescaled original fixture energies, window portals", "render": "Cycles CPU 64 spp adaptive denoise, 1400x900, AgX exposure 1.5, DoF f/6.3", "outputs": renders["A"], "timings_s": {"hero": 89.8, "studio": 98.5, "gallery": 119.9, "tea": 88.9}, "decision": "continue; material/light baseline improved but geometry/content still blockout", "new_problems": ["furniture and ceramics remain visibly blocky", "no products, signs, tools, tea service or lived-in detail", "some textures repeat or read uniformly", "windows still clip mildly"]},
        {"id": "B", "kind": "high-quality assets + real scene content", "executed": True, "camera": "frozen benchmark", "geometry": "architecture identical (45/45 hashes); all 69 furniture anchor positions verified; presentation geometry rebuilt/refined", "materials": "A PBR sets + 14 Poly Haven scanned CC0 models + lathed ceramics/soft goods + vector/Poster graphics", "light": "rebuilt pendant/linear/track fixtures + HDRI + 3 camera-invisible fills; exposure 2.0", "render": "Cycles CPU 64 spp adaptive denoise, 1400x900, AgX", "outputs": renders["B"], "timings_s": {"hero": 98.6, "studio": 105.3, "gallery": 100.1, "tea": 93.5}, "decision": "accepted as base of D′; still not photoreal/independently reviewed", "new_problems": ["some repeated ceramic shapes; perfect geometry remains synthetic", "small subtitle copy hard to read at 1400px", "no people/live activity", "some objects are props, not validated commercial products"]},
        {"id": "C_AI", "kind": "AI image enhancement / inpainting", "executed": False, "status": "BLOCKED_BY_EXTERNAL_DEPENDENCY", "outputs": {}, "error": "edit_image requires the Google Gemini API key; configure it in Settings > Plugins > Image generation.", "decision": "not counted; no image produced; no paid provider used", "evidence": "evidence/ai-attempt.json"},
        {"id": "C2", "kind": "2D-only photographic finish (non-AI control)", "executed": True, "camera": "Alpha08 delivered camera", "geometry": "Alpha08 delivered stills; no changes", "materials": "n/a", "light": "n/a", "render": "deterministic Pillow/numpy grade: S-curve, split tone, clarity, modest bloom, grain, vignette, sharpening", "outputs": renders["C2"], "decision": "reject as a path by itself; cannot recover clipped highlights or build content", "new_problems": ["original 11.86–29.51% clipped pixels remain 8.89–26.71% clipped", "background content and geometry remain unchanged and clearly synthetic"]},
        {"id": "D_prime", "kind": "manual hybrid: B + non-generative photographic finish", "executed": True, "camera": "frozen benchmark", "geometry": "same B geometry", "materials": "same B materials", "light": "same B lights", "render": "B 64 spp render + deterministic photo_finish.py", "outputs": renders["D_prime"], "decision": "best executed arm; relative visual breakthrough, not a claim of independent professional/photoreal acceptance", "new_problems": ["still reads as high-quality CG on close viewing", "no people/operational evidence", "no independent visual review", "small wall captions remain illegible"]}
    ],
    "render_versions": {
        "route_a_blend": rec(BASE / "renders/route_a/route-a.blend"),
        "route_b_blend": rec(BASE / "renders/route_b.scene.blend"),
        "route_b_manifest": rec(BASE / "renders/route_b.scene.manifest.json"),
        "build_route_a_script": rec(BASE / "upgrade_route_a.py"),
        "build_route_b_script": rec(BASE / "build_route_b.py"),
        "render_views_script": rec(BASE / "render_views.py"),
        "photo_finish_script": rec(BASE / "photo_finish.py"),
        "frozen_benchmark": rec(E / "benchmark.json"),
        "design_data": rec(E / "design.json")
    },
    "asset_provenance": {"file": "evidence/asset-provenance.json", "license": provenance["license"], "provider": provenance["provider"], "texture_maps": len(provenance["textures"]), "hdri": len(provenance["hdris"]), "models": len(provenance["models"])},
    "route_b_manifest": {"file": "evidence/route-b-scene-manifest.json", "lots_built": manifest["lots_built"], "counts": manifest["counts"]},
    "metric_file": "evidence/final-metrics.json",
    "evaluation_file": "evidence/visual-evaluation.json",
    "blind_same_model_review_file": "evidence/blind-review.json",
    "media_page": "media.html",
    "motion_study": (json.loads((G / "video/motion-study.json").read_text()) if (G / "video/motion-study.json").exists() else None),
    "reproducibility": "evidence/reproducibility.json"
}
(E / "routes.json").write_text(json.dumps(routes, ensure_ascii=False, indent=2) + "\n")

# render timings (B from log; A from log; control from captured stdout)
(E / "render-timings.json").write_text(json.dumps({
    "route_a_from_log_s": {v["view"]: v["seconds"] for v in json.loads((G / "route_a/a-render-log.json").read_text())["views"]},
    "route_b_from_log_s": {v["view"]: v["seconds"] for v in json.loads((G / "route_b/b-render-log.json").read_text())["views"]},
    "control_from_run_s": {"hero": 38.0, "studio": 37.9, "gallery": 40.9, "tea": 50.9},
    "photo_finish_seconds": "not timed (under a few seconds per 1400x900 image)",
    "note": "Wall-clock seconds on Apple M1 CPU, Blender 4.5.10 LTS; not a benchmark comparison across machines."
}, ensure_ascii=False, indent=2) + "\n")

# hash inventory for the deliverable and key source files
files = []
for p in sorted(G.rglob("*")):
    if p.is_file() and "video/frames" not in str(p.relative_to(G)) and p.name != "file-hashes.json":
        files.append(rec(p))
for p in sorted(E.glob("*.json")):
    if p.name != "file-hashes.json":
        files.append(rec(p))
for p in sorted(D.glob("*.md")) + [D / "media.html"]:
    files.append(rec(p))
for p in sorted(BASE.glob("*.py")) + sorted(BASE.glob("*.md")) + [BASE / "asset-provenance.json", BASE / ".gitignore"]:
    files.append(rec(p))
(E / "file-hashes.json").write_text(json.dumps({"generated_utc": "2026-12-21", "files": files}, ensure_ascii=False, indent=2) + "\n")
print("evidence written", len(files), "files hashed")
