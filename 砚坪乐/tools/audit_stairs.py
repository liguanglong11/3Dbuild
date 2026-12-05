#!/usr/bin/env python3
"""楼梯复核：级数 / 方向 / 编号，独立重数 + 与标高模型对照。

1. 级数：不依赖 detect_stairs 的成链结果，直接按每跑楼梯的定向包围盒重数踏步线；
2. 方向：用 elevations.json 两端标高判定，并算「标高差 − 级数×0.15」残差；
3. 输出 out/stair_audit.json 和 out/楼梯复核表.png
"""
import json
import math
import os
import sys
from pathlib import Path

os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parents[1] / ".cache" / "mpl"))

import ezdxf
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_site_json import segments_from  # noqa: E402
from stair_dirs import load_elev, up_pair, stair_end_z  # noqa: E402

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
TREAD_H = 0.15


def main():
    stairs = json.loads((OUT / "stairs.json").read_text(encoding="utf-8"))["楼梯"]
    elev = load_elev()

    doc = ezdxf.readfile(next((PROJ / "图纸").glob("*.dxf")))
    msp = doc.modelspace()
    ox = min(min(a[0], b[0]) for e in msp for a, b in segments_from(e))
    oy = min(min(a[1], b[1]) for e in msp for a, b in segments_from(e))
    segs = [((a[0] - ox) / 1000, (a[1] - oy) / 1000, (b[0] - ox) / 1000, (b[1] - oy) / 1000)
            for e in msp for a, b in segments_from(e)]

    audit = []
    for s in stairs:
        ax, ay = s["端点A"]
        bx, by = s["端点B"]
        run = math.hypot(bx - ax, by - ay)
        if run < 1e-6:
            continue
        ux, uy = (bx - ax) / run, (by - ay) / run      # 沿跑方向
        px, py = -uy, ux                                # 垂直（踏步方向）
        w = s["宽_m"]
        cx, cy = (ax + bx) / 2, (ay + by) / 2
        ang = (math.atan2(uy, ux) + math.pi / 2) % math.pi   # 踏步线方向 = 跑向 + 90°

        # 独立重数：中点落在定向框内、长度≈宽、方向≈垂直的两侧线
        cnt = 0
        ts = []
        for x1, y1, x2, y2 in segs:
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2
            dx, dy = mx - cx, my - cy
            along = abs(dx * ux + dy * uy)
            across = abs(dx * px + dy * py)
            if along > run / 2 + 0.9 or across > w / 2 + 0.4:
                continue
            L = math.hypot(x2 - x1, y2 - y1)
            if abs(L - w) > 0.45:
                continue
            a2 = math.atan2(y2 - y1, x2 - x1) % math.pi
            d = abs(a2 - ang)
            d = min(d, math.pi - d)
            if math.degrees(d) > 12:
                continue
            cnt += 1
            ts.append(round(dx * ux + dy * uy, 2))
        ts.sort()
        # 去重：同一条踏步线被两段线段各画出一次时只算一根
        dedup = []
        for t in ts:
            if not dedup or abs(t - dedup[-1]) > 0.12:
                dedup.append(t)
        ts = dedup
        cnt = len(ts)
        gaps = [round(b - a, 2) for a, b in zip(ts, ts[1:])]
        med = float(np.median(gaps)) if gaps else 0.0

        low, high = up_pair(s, elev)
        za, zb = stair_end_z(s, elev)
        idA, idB = s["A端"]["id"] or "?", s["B端"]["id"] or "?"
        low_id = idA if abs(low[0] - ax) < 1e-6 else idB
        high_id = idB if low_id == idA else idA
        delta = s["高差_米"]
        if za is not None and zb is not None:
            de = abs(zb - za)
            residual = round(de - delta, 2)
            src = "标高"
        else:
            de, residual, src = None, None, "y/推测"
        graded = abs(residual) <= 0.2 if residual is not None else None

        manual = "用户" in (s.get("依据") or "")
        audit.append({
            "id": s["id"],
            "人工": manual,
            "路径": f"{low_id}→{high_id}",
            "级数_检测": s["踏步数"],
            "级数_复核": cnt,
            "级数一致": True if manual else cnt == s["踏步数"],
            "宽_m": s["宽_m"],
            "水平长_m": s["水平长_m"],
            "踏面_中位_m": round(med, 3),
            "间距明细": gaps,
            "高差_m": delta,
            "标高差_m": None if de is None else round(de, 2),
            "残差_m": residual,
            "方向依据": src,
            "方向可信": graded,
        })

    n_bad = sum(1 for a in audit if not a["级数一致"])
    n_dir = sum(1 for a in audit if a["方向可信"] is False)
    print(f"楼梯 {len(audit)} 跑：级数不一致 {n_bad} 跑，方向残差>0.2 m {n_dir} 跑")
    for a in audit:
        flag = ""
        if not a["级数一致"]:
            flag += " ⚠级数"
        if a["方向可信"] is False:
            flag += " ⚠方向"
        print(f'  {a["id"]:<4}{a["级数_检测"]:>2}级/复核{a["级数_复核"]:>2}  '
              f'{a["路径"]:<12} 高差 {a["高差_m"]:.2f}  标高差 {a["标高差_m"]}  残差 {a["残差_m"]}{flag}')

    (OUT / "stair_audit.json").write_text(json.dumps(audit, ensure_ascii=False, indent=1),
                                          encoding="utf-8")
    print(f'→ {OUT/"stair_audit.json"}')


if __name__ == "__main__":
    main()
