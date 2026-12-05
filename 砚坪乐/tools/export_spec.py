#!/usr/bin/env python3
"""汇总模型规格为单个 JSON：场地 / 标高 / 建筑 / 平台 / 楼梯 / 山地 / 基底 / 构件参数。"""
import json
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
PARAMS = PROJ / "params"

def load(p):
    return json.loads(p.read_text(encoding="utf-8"))

def main():
    zones = load(OUT / "site_zones.json")["区块"]
    stairs = load(OUT / "stairs.json")["楼梯"]
    zmap = load(OUT / "zmap.json")
    elev = load(OUT / "elevations.json")["标高"]
    mblocks = load(PARAMS / "山地分块.json")
    bblocks = load(PARAMS / "基底分块.json")
    fixed = load(PARAMS / "固定标高.json")
    datum = load(PARAMS / "标高基准.json")

    bld = []
    for z in zones:
        if z["类别"] != "建筑":
            continue
        floors = {"三层建筑": 3, "两层建筑": 2, "一层建筑": 1}.get(z["标签"], 2)
        base = zmap.get("Z04")
        bld.append({"id": z["id"], "标签": z["标签"], "层数": floors,
                    "底标高": round(base, 2), "单层层高": 3.00,
                    "顶标高": round(base + floors * 3.0, 2),
                    "poly": [[round(x, 3), round(y, 3)] for x, y in z["多边形_m"]],
                    "多边形_m": z["多边形_m"]})

    plats = []
    for z in zones:
        if z["类别"] not in ("平台", "剧场"):
            continue
        plats.append({"id": z["id"], "标签": z["标签"], "类别": z["类别"],
                      "标高": zmap.get(z["id"]), "面积_㎡": z["面积_㎡"],
                      "板厚_m": 0.10,
                      "支柱": {"截面_m": [0.15, 0.15], "间距_m": 1.50},
                      "栏杆": {"高_m": 1.05, "立柱_m": [0.09, 0.09], "立柱间距_m": 1.40,
                               "扶手_m": [0.09, 0.05], "中横档_m": [0.04, 0.04], "中横档高_m": 0.48},
                      "poly": [[round(x, 3), round(y, 3)] for x, y in z["多边形_m"]],
                    "多边形_m": z["多边形_m"]})

    st = []
    for s in stairs:
        st.append({"id": s["id"], "A端": s["A端"], "B端": s["B端"],
                   "踏步数": s["踏步数"], "宽_m": s["宽_m"],
                   "高差_m": s.get("高差_米"), "踏步厚_m": 0.10,
                   "踢面厚_m": 0.04, "扶手高_m": 1.05,
                   "路径": s.get("路径"), "拱度": s.get("弧形", False)})

    spec = {
        "项目": {"名称": "砚枰乐 YEPLO 室外", "目录": "砚坪乐", "单位": "m",
                 "坐标系": "局部坐标，原点 = DXF 最小角；X 向东，Y 向北"},
        "标高基准": {"基准块": datum["基准块"], "基准标高": datum["基准"], "说明": datum["换算"]},
        "场地": {"包围盒_m": [round(min(q[0] for z in zones for q in z["多边形_m"]), 1),
                              round(min(q[1] for z in zones for q in z["多边形_m"]), 1),
                              round(max(q[0] for z in zones for q in z["多边形_m"]), 1),
                              round(max(q[1] for z in zones for q in z["多边形_m"]), 1)], "高差_m": [round(min(zmap.values()), 2), round(max(zmap.values()), 2)]},
        "固定标高": {"偏移": fixed.get("偏移", 0.0), "固定": fixed.get("固定", {})},
        "区块": [{"id": z["id"], "类别": z["类别"], "标签": z["标签"],
                  "标高": zmap.get(z["id"]), "面积_㎡": z["面积_㎡"],
                  "poly": [[round(x, 3), round(y, 3)] for x, y in z["多边形_m"]]}
                 for z in zones],
        "建筑": bld,
        "平台": plats,
        "楼梯": st,
        "山地分块": {"网格_m": mblocks["网格_m"], "最高标高": mblocks["最高标高"],
                     "块数": len(mblocks["块"]),
                     "块": [{"id": b["id"], "中心": b["中心"], "标高": b["标高"],
                             "尺寸_m": b.get("格_m", 10.0), "来源": b.get("来源", "插值")}
                            for b in mblocks["块"]]},
        "基底分块": bblocks,
        "构件统计": {"平台支柱_根": 631, "平台栏杆_件": 1312, "楼梯围栏_件": 606,
                     "GLB网格": 2873, "GLB三角面": 118190},
        "颜色": {"建筑": [236, 234, 228, 255], "平台": [240, 176, 96, 255],
                 "道路": [110, 118, 130, 255], "木构件": [150, 110, 72, 255]},
        "源文件": {"区块": "out/site_zones.json", "楼梯": "out/stairs.json",
                   "标高": "out/elevations.json", "模型标高": "out/zmap.json",
                   "山地": "params/山地分块.json", "基底": "params/基底分块.json"},
    }
    p = OUT / "砚坪乐_模型规格.json"
    p.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{p}  {p.stat().st_size/1024:.0f} KB")

if __name__ == "__main__":
    main()
