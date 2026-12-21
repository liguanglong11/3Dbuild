#!/usr/bin/env python3
"""Fetch the small set of CC0 Poly Haven assets used by Alpha 09.
Deterministic, URL-recorded, no credentials. Usage: python fetch_cc0_assets.py [--metadata OUT]
"""
from __future__ import annotations
import argparse, hashlib, json, os, subprocess, sys, time
from pathlib import Path

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
TEXTURES = {
    "concrete_floor_worn_001": {"res": "2k", "maps": ["Diffuse", "nor_gl", "Rough", "Displacement"]},
    "white_plaster_02": {"res": "2k", "maps": ["Diffuse", "nor_gl", "Rough", "Displacement"]},
    "white_oak_veneer": {"res": "2k", "maps": ["Diffuse", "nor_gl", "Rough"]},
    "terrazzo_tiles": {"res": "1k", "maps": ["Diffuse", "nor_gl", "Rough"]},
    "marble_01": {"res": "1k", "maps": ["Diffuse", "nor_gl", "Rough"]},
    "rough_linen": {"res": "1k", "maps": ["Diffuse", "nor_gl", "Rough"]},
}
HDRIS = {"kloofendal_43d_clear_puresky": "2k"}
MODELS = [
    "ceramic_vase_01", "ceramic_vase_02", "ceramic_vase_03", "ceramic_vase_04",
    "ceramic_pot", "tea_set_01", "carrot_cake", "strawberry_chocolate_cake",
    "potted_plant_01", "potted_plant_02", "binder_notebook", "wooden_bowl_01",
    "carved_wooden_plate", "brass_vase_01",
]


def get(url: str, dest: Path, record: dict):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists() or dest.stat().st_size == 0:
        for attempt in range(3):
            try:
                subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "180", url, "-o", str(dest)], check=True)
                break
            except Exception as e:
                if attempt == 2:
                    raise
                time.sleep(1 + attempt)
    b = dest.read_bytes()
    record["sha256"] = hashlib.sha256(b).hexdigest()
    record["bytes"] = len(b)
    return record


def api(asset: str):
    p = subprocess.run(["curl", "-fsSL", "--max-time", "60", f"https://api.polyhaven.com/files/{asset}"],
                       check=True, capture_output=True)
    return json.loads(p.stdout)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--metadata", default=str(BASE / "asset-provenance.json"))
    args = ap.parse_args()
    out = {"provider": "Poly Haven", "license": "CC0 1.0 Universal (public domain dedication)",
           "license_url": "https://polyhaven.com/license", "downloaded_utc": "2026-12-21", "textures": [], "hdris": [], "models": []}
    for aid, spec in TEXTURES.items():
        files = api(aid)
        for mp in spec["maps"]:
            if mp not in files or spec["res"] not in files[mp] or "jpg" not in files[mp][spec["res"]]:
                print("SKIP missing", aid, mp, spec["res"])
                continue
            info = files[mp][spec["res"]]["jpg"]
            dest = ASSETS / "textures" / aid / info["url"].rsplit("/", 1)[-1]
            rec = get(info["url"], dest, {"asset": aid, "map": mp, "resolution": spec["res"], "source_page": f"https://polyhaven.com/a/{aid}", "url": info["url"], "local": str(dest.relative_to(BASE))})
            out["textures"].append(rec)
            print("TX", aid, mp, rec["bytes"])
    for aid, res in HDRIS.items():
        files = api(aid)
        # Poly Haven's HDRI map is under 'hdri'; check both common layouts defensively.
        info = files.get("hdri", {}).get(res, {}).get("hdr") or files.get("hdri", {}).get(res, {}).get("exr")
        if not info:
            raise RuntimeError("no hdri URL for " + aid)
        dest = ASSETS / "hdri" / info["url"].rsplit("/", 1)[-1]
        rec = get(info["url"], dest, {"asset": aid, "resolution": res, "source_page": f"https://polyhaven.com/a/{aid}", "url": info["url"], "local": str(dest.relative_to(BASE))})
        out["hdris"].append(rec)
        print("HDRI", aid, rec["bytes"])
    for aid in MODELS:
        files = api(aid)
        info = files["gltf"]["1k"]["gltf"]
        main = info["url"]
        dest = ASSETS / "models" / aid / main.rsplit("/", 1)[-1]
        rec = get(main, dest, {"asset": aid, "format": "glTF 1k", "source_page": f"https://polyhaven.com/a/{aid}", "main_url": main, "local": str(dest.relative_to(BASE)), "includes": []})
        for rel, f in info.get("include", {}).items():
            idest = ASSETS / "models" / aid / rel
            ir = get(f["url"], idest, {"path": rel, "url": f["url"]})
            rec["includes"].append(ir)
        out["models"].append(rec)
        print("MODEL", aid, rec["bytes"], "includes", len(rec["includes"]))
    Path(args.metadata).write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
    print("WROTE", args.metadata, "textures", len(out["textures"]), "models", len(out["models"]))


if __name__ == "__main__":
    main()
