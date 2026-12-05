#!/usr/bin/env python3
"""把砚坪乐数据转成 交接包/维纳乐园_离线渲染器.html 能读的 schema。

目标结构：
  园区.场地.草坪基底[]      {多边形_m, 底标高_m, 顶标高_m}
  园区.场地.道路及硬质空地[] {名称, 矩形_m[x0,y0,x1,y1], 材质, 顶标高_m}
  园区.建筑{id:{轮廓多边形_m, 包围盒_m, 平面尺寸_m, 层数, 墙底标高_m, 檐口标高_m, 墙身材质, 屋面}}
  园区.摆件[]
  门窗.记录[], 材质表
"""
import json
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
OUT = PROJ / "out"
TPL = PROJ.parent / "交接包" / "维纳乐园_园区规格.json"

def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))

CX, CY = 62.2, 38.6   # 渲染器以原点为中心，平移到场地中心

def clean(poly):
    out = []
    for x, y in poly:
        if not out or abs(x - out[-1][0]) > 1e-6 or abs(y - out[-1][1]) > 1e-6:
            out.append([round(x, 3), round(y, 3)])
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-6 and abs(out[0][1] - out[-1][1]) < 1e-6:
        out.pop()
    return out

def shift(poly):
    return [[round(x - CX, 3), round(y - CY, 3)] for x, y in poly]

def bbox(poly):
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    return {"xmin": min(xs), "ymin": min(ys), "xmax": max(xs), "ymax": max(ys)}

def main():
    zones = load(OUT / "site_zones.json")["区块"]
    zmap = load(OUT / "zmap.json")
    mblocks = load(PROJ / "params" / "山地分块.json")["块"]
    tpl = load(TPL)

    bset = {}
    for b in mblocks:
        bset.setdefault(b["id"], b)

    # 山地区块：用落在其中的 M 块平均标高做顶标高
    from shapely.geometry import Polygon, Point
    def zone_top(z):
        poly = Polygon(z["多边形_m"])
        hs = [b["标高"] for b in mblocks if poly.contains(Point(b["中心"]))]
        if hs:
            return round(sum(hs) / len(hs), 2)
        return 0.0

    lawns = []
    for z in zones:
        if z["类别"] not in ("山体绿化", "绿化"):
            continue
        top = zone_top(z)
        lawns.append({"名称": f'{z["id"]} {z["标签"]}',
                      "多边形_m": shift(clean(z["多边形_m"])),
                      "底标高_m": -0.6, "顶标高_m": top})

    roads = []
    for z in zones:
        if z["类别"] != "道路":
            continue
        bb = bbox(z["多边形_m"])
        roads.append({"名称": z["id"], "矩形_m": [round(bb["xmin"] - CX, 2), round(bb["ymin"] - CY, 2),
                                              round(bb["xmax"] - CX, 2), round(bb["ymax"] - CY, 2)],
                      "材质": "asphalt", "顶标高_m": round(float(zmap.get(z["id"], 0.0)), 2)})

    bld = {}
    for z in zones:
        if z["类别"] != "建筑":
            continue
        floors = {"三层建筑": 3, "两层建筑": 2, "一层建筑": 1}.get(z["标签"], 2)
        base = float(zmap.get("Z04", 0.0))
        poly = shift(clean(z["多边形_m"]))
        bb = bbox(poly)
        bld[z["id"]] = {
            "轮廓多边形_m": poly,
            "包围盒_m": bb,
            "平面尺寸_m": [round(bb["xmax"] - bb["xmin"], 2), round(bb["ymax"] - bb["ymin"], 2)],
            "层数": floors,
            "墙底标高_m": round(base, 2),
            "檐口标高_m": round(base + floors * 3.0, 2),
            "墙身材质": "light",
            "未录入立面": "实墙（不允许擅自增加门窗）",
            "屋面": {"形式": "flat", "挑檐_m": 0.10, "屋面板厚_m": 0.15},
            "依据与置信度": {"依据": "砚坪乐 CAD + 用户给定标高", "置信度": "中"},
            "楼层": [],
        }

    # 平台：由 园区构件 渲染，不再塞成建筑
    for z in [] if True else zones:
        if z["类别"] not in ("平台", "剧场"):
            continue
        top = float(zmap.get(z["id"], 0.0))
        poly = shift(clean(z["多边形_m"]))
        if len(poly) < 3:
            continue
        bb = bbox(poly)
        bld["P_" + z["id"]] = {
            "轮廓多边形_m": poly,
            "包围盒_m": bb,
            "平面尺寸_m": [round(bb["xmax"] - bb["xmin"], 2), round(bb["ymax"] - bb["ymin"], 2)],
            "层数": 1,
            "墙底标高_m": round(top - 0.10, 2),
            "檐口标高_m": round(top, 2),
            "墙身材质": "light",
            "未录入立面": "实墙",
            "屋面": {"形式": "flat", "挑檐_m": 0.02, "屋面板厚_m": 0.02},
            "依据与置信度": {"依据": "砚坪乐平台面层", "置信度": "高"},
            "楼层": [],
        }

    # 平台构件（供渲染器新增的 buildYanpingComponents 使用）
    comp_plat = []
    for z in zones:
        if z["类别"] not in ("平台", "剧场"):
            continue
        top = float(zmap.get(z["id"], 0.0))
        poly = shift(clean(z["多边形_m"]))
        if len(poly) < 3:
            continue
        comp_plat.append({"id": z["id"], "名称": z["标签"], "标高": round(top, 2),
                          "poly": poly, "板厚_m": 0.10, "材质": "wood",
                          "支柱": {"截面_m": 0.15, "间距_m": 1.5},
                          "栏杆": {"高_m": 1.05, "立柱_m": 0.09, "间距_m": 1.4,
                                   "扶手": [0.09, 0.05], "中横档": [0.04, 0.04], "中横档高_m": 0.48}})

    # 楼梯构件
    comp_stair = []
    for st in load(OUT / "stairs.json")["楼梯"]:
        za = zmap.get(st["A端"]["id"]); zb = zmap.get(st["B端"]["id"])
        if za is None or zb is None:
            continue
        path = st.get("路径") or [st["端点A"], st["端点B"]]
        comp_stair.append({"id": st["id"], "名称": st["id"],
                           "路径": [[round(x - CX, 3), round(y - CY, 3)] for x, y in path],
                           "踏步数": st["踏步数"], "宽_m": st["宽_m"],
                           "起点标高": round(float(za), 2), "终点标高": round(float(zb), 2),
                           "踏步厚_m": 0.10, "踢面": True, "扶手高_m": 1.05})

    # 地形高度场（1 m → 抽稀到 2 m，控制体积）
    comp_terrain = None
    npz = OUT / "base_terrain.npz"
    if npz.exists():
        import numpy as np
        d = np.load(npz)
        xs, ys, H = d["x"], d["y"], d["h"]
        step = 2.0
        ix = list(range(0, len(xs), 2)); iy = list(range(0, len(ys), 2))
        sub = H[np.ix_(iy, ix)]
        comp_terrain = {"x0": round(float(xs[ix[0]] - CX), 2),
                        "y0": round(float(ys[iy[0]] - CY), 2),
                        "step": step,
                        "nx": len(ix), "ny": len(iy),
                        "h": [round(float(v), 2) for v in sub.ravel()]}

    spec = {
        "园区构件": {"平台": comp_plat, "楼梯": comp_stair, "地形": comp_terrain},
        "文件说明": {"名称": "砚枰乐 YEPLO 室外（渲染器版）",
                     "由": "砚坪乐/out/砚坪乐_模型规格.json 转换"},
        "坐标系": tpl.get("坐标系", {}),
        "全局建模规则": tpl.get("全局建模规则", {}),
        "园区": {
            "名称": "砚枰乐 YEPLO",
            "场地": {
                "场地总尺寸_m": [124.5, 77.3],
                "地坪": "南侧马路 ±0.000；场地北高南低，台地式",
                "草坪基底": lawns,
                "道路及硬质空地": roads,
                "入口台阶规则": {},
                "入口台阶": [],
                "停车位": [],
                "地形": [],
            },
            "建筑": bld,
            "摆件": [],
        },
        "门窗": {"记录": []},
        "材质表": tpl["材质表"],
        "数据来源与置信度": {"说明": "砚坪乐项目导出；平台/楼梯/栏杆暂未进入该渲染器"},
        "摆件模板库": {},
    }
    spec["园区"]["园区构件"] = spec.pop("园区构件")
    p = OUT / "砚坪乐_渲染器规格.json"
    p.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")
    print(p, f"{p.stat().st_size/1024:.0f} KB",
          f"草坪 {len(lawns)} 建筑 {len(bld)} 道路 {len(roads)}")

if __name__ == "__main__":
    main()
