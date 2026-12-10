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
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prop_overrides import apply_overrides  # noqa: E402  用户摆件覆盖（在线改的件） 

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
    ov_path = PROJ / "params" / "建筑轮廓覆盖.json"
    if ov_path.exists():
        ov = load(ov_path)
        for z in zones:
            if isinstance(ov.get(z["id"]), list):
                z["多边形_m"] = ov[z["id"]]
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
            "墙身材质": ("wood" if z["id"] == "Z06" else ("plaster" if z["id"] in ("Z07", "Z09") else "light")),
            "未录入立面": "实墙（不允许擅自增加门窗）",
            "屋面": {"形式": "none", "挑檐_m": 0.0, "屋面板厚_m": 0.01},
            "依据与置信度": {"依据": "砚坪乐 CAD + 用户给定标高", "置信度": "中"},
            "楼层": [],
        }

    # 屋面/体量人工覆盖（params/屋面覆盖.json，按照片改屋面形式等）
    _rf = PROJ / "params" / "屋面覆盖.json"
    if _rf.exists():
        _ov = json.loads(_rf.read_text(encoding="utf-8"))
        for _bid, _cfg in _ov.items():
            if _bid.startswith("_"):
                continue
            if _bid in bld and isinstance(_cfg, dict):
                bld[_bid]["屋面"] = {**_cfg, "形式": _cfg.get("形式", "gable")}
                print(f"屋面覆盖: {_bid} → {_cfg.get('形式')} 屋脊 {_cfg.get('屋脊标高_m')}")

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
                          "面层颜色": ([214, 200, 176] if z["id"] == "Z04" else None),
                          "支撑": ("墙" if z["id"] == "Z04" else "柱"),
                          "墙厚_m": 0.35,
                          "支柱": {"截面_m": 0.15, "间距_m": 1.5},
                          "栏杆": {"高_m": 1.05, "立柱_m": 0.09, "间距_m": 1.4,
                               "材质": ("glass" if z["id"] in ("Z04", "Z40") else "wood"),
                                   "扶手": [0.09, 0.05], "中横档": [0.04, 0.04], "中横档高_m": 0.48}})
        # 石材面层的平台（照片：S03/S04 之间的 Z40 休息平台是花岗岩，不是木地板）
        last = comp_plat[-1]
        if z["id"] in ("Z40", "Z08"):
            last["面层材质"] = "花岗岩"
            last["面层颜色"] = None

    # 楼梯构件
    # 楼梯端点吸附到平台边界，避免楼梯与平台之间出现断点
    from shapely.geometry import Polygon as _SP, Point as _SPt
    from shapely.ops import nearest_points as _np
    zpoly = {}
    for z in zones:
        if len(z["多边形_m"]) >= 3:
            pg = _SP(z["多边形_m"])
            if not pg.is_valid:
                pg = pg.buffer(0)
            zpoly[z["id"]] = pg

    def snap(pt, zid):
        pg = zpoly.get(zid)
        if pg is None or pg.is_empty:
            return pt
        q = _np(pg.boundary, _SPt(pt))[0]
        return (q.x, q.y)

    comp_stair = []
    for st in load(OUT / "stairs.json")["楼梯"]:
        za = zmap.get(st["A端"]["id"]); zb = zmap.get(st["B端"]["id"])
        if za is None or zb is None:
            continue
        path = list(st.get("路径") or [st["端点A"], st["端点B"]])
        if path:
            path[0] = snap(path[0], st["A端"]["id"])
            path[-1] = snap(path[-1], st["B端"]["id"])
        comp_stair.append({"id": st["id"], "名称": st["id"],
                           "路径": [[round(x - CX, 3), round(y - CY, 3)] for x, y in path],
                           "踏步数": st["踏步数"], "宽_m": st["宽_m"],
                           "起点标高": round(float(za), 2), "终点标高": round(float(zb), 2),
                           "踏步厚_m": 0.10, "踢面": True, "扶手高_m": 1.05})

    # 楼梯人工覆盖（params/楼梯覆盖.json）：整条覆盖，路径直接给规格坐标（吸附之后再盖，避免被拉歪）
    _ovp = PROJ / "params" / "楼梯覆盖.json"
    if _ovp.exists():
        _ov = json.loads(_ovp.read_text(encoding="utf-8"))
        _n = 0
        for item in comp_stair:
            o = _ov.get(item["id"])
            if isinstance(o, dict):
                item.update({k: v for k, v in o.items() if not k.startswith("_")})
                _n += 1
        if _n:
            print(f"楼梯覆盖: {_n} 条（{', '.join(k for k in _ov if not k.startswith('_'))}）")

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
        # Z07 东侧巷道：高度场在 2.6 m 台带内压到 6.20（与 build_glb 的 carve 同范围）
        _z7e = next((q for q in zones if q["id"] == "Z07"), None)
        if _z7e:
            _ve = _z7e["多边形_m"]
            _beste = None
            for _i in range(len(_ve)):
                _a, _b = _ve[_i], _ve[(_i + 1) % len(_ve)]
                _L = math.hypot(_b[0] - _a[0], _b[1] - _a[1])
                if _L < 5:
                    continue
                _nx0, _ny0 = (_b[1] - _a[1]) / _L, -(_b[0] - _a[0]) / _L
                if abs(_nx0) > abs(_ny0) and _nx0 > 0:
                    _beste = (_L, _a, _b)
            if _beste:
                _L, _a0, _a1 = _beste
                _ux = (_a1[0] - _a0[0]) / _L
                _uy = (_a1[1] - _a0[1]) / _L
                _nx, _ny = _uy, -_ux
                if _nx < 0:
                    _nx, _ny = -_nx, -_ny
                from shapely.geometry import Polygon as _PG3, Point as _PT3
                _bench3 = _PG3([(_a0[0] + _nx * 0.05, _a0[1] + _ny * 0.05),
                                (_a1[0] + _nx * 0.05, _a1[1] + _ny * 0.05),
                                (_a1[0] + _nx * 2.6, _a1[1] + _ny * 2.6),
                                (_a0[0] + _nx * 2.6, _a0[1] + _ny * 2.6)]).buffer(0.2)
                _cnt3 = 0
                for _j in range(sub.shape[0]):
                    for _k in range(sub.shape[1]):
                        _x = float(xs[ix[_k]]); _y = float(ys[iy[_j]])
                        if _bench3.contains(_PT3(_x, _y)) and sub[_j, _k] > 6.20:
                            sub[_j, _k] = 6.20
                            _cnt3 += 1
                print(f"Z07 东侧巷道开台：{_cnt3} 个地形格点压到 6.20")

        # 所有平台/楼梯下方先压平：渲染器的地形是同一份栅格，不压就会出现
        # “平台/楼梯被绿色地形盖住”（Z07 北侧的 Z14/Z18/Z21 + S11/S12/S14/S19 就是这样）
        import numpy as _np2
        from shapely.geometry import Polygon as _PG2, Point as _PT2, LineString as _LS2
        _clamp_geoms = []
        for _p in (comp_plat or []):
            _poly = _p.get("poly") or []
            _top = _p.get("标高")
            if len(_poly) >= 3 and _top is not None:
                _clamp_geoms.append((_PG2(_poly).buffer(0.35, join_style=2), float(_top) - 0.35))
        for _st in (comp_stair or []):
            _path = _st.get("路径") or []
            if len(_path) < 2:
                continue
            _w = float(_st.get("宽_m") or 1.2) / 2 + 0.35
            _lo = min(float(_st.get("起点标高") or 0), float(_st.get("终点标高") or 0))
            _clamp_geoms.append((_LS2([(q[0], q[1]) for q in _path]).buffer(_w), _lo - 0.35))
        _nclamp = 0
        if _clamp_geoms:
            for _j in range(sub.shape[0]):
                for _k in range(sub.shape[1]):
                    _x = float(xs[ix[_k]]); _y = float(ys[iy[_j]])
                    for _geom, _zmax in _clamp_geoms:
                        if sub[_j, _k] > _zmax and _geom.contains(_PT2(_x, _y)):
                            sub[_j, _k] = _zmax
                            _nclamp += 1
            print(f"平台/楼梯下地形压平：{_nclamp} 个格点（{len(_clamp_geoms)} 处构件）")

        # Z07 北侧步道开台：把高度场在台带内压到 9.00（与 build_glb 的 carve 同一范围）
        _z7n = next((q for q in zones if q["id"] == "Z07"), None)
        if _z7n:
            _vv = _z7n["多边形_m"]
            _best = None
            for _i in range(len(_vv)):
                _a, _b = _vv[_i], _vv[(_i + 1) % len(_vv)]
                _L = math.hypot(_b[0] - _a[0], _b[1] - _a[1])
                if _L < 5:
                    continue
                if _best is None or (_a[1] + _b[1]) > _best[0]:
                    _best = (_a[1] + _b[1], _a, _b, _L)
            if _best:
                _, _a0, _a1, _Ln = _best
                _ux = (_a1[0] - _a0[0]) / _Ln
                _uy = (_a1[1] - _a0[1]) / _Ln
                _nx, _ny = _uy, -_ux
                if _ny < 0:
                    _nx, _ny = -_nx, -_ny
                import numpy as _np
                from shapely.geometry import Polygon as _PG, Point as _PT
                _bench = _PG([(_a0[0] + _nx * 0.05, _a0[1] + _ny * 0.05),
                              (_a1[0] + _nx * 0.05, _a1[1] + _ny * 0.05),
                              (_a1[0] + _nx * 3.7, _a1[1] + _ny * 3.7),
                              (_a0[0] + _nx * 3.7, _a0[1] + _ny * 3.7)]).buffer(0.2)
                _cnt = 0
                for _j in range(sub.shape[0]):
                    for _k in range(sub.shape[1]):
                        _x = float(xs[ix[_k]]); _y = float(ys[iy[_j]])
                        if _bench.contains(_PT(_x, _y)) and sub[_j, _k] > 9.00:
                            sub[_j, _k] = 9.00
                            _cnt += 1
                print(f"Z07 北侧开台：{_cnt} 个地形格点压到 9.00")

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
        "材质表": {**tpl["材质表"], "wood": {"名称": "深红木墙板", "颜色": "#6E3B33", "粗糙度": 0.86, "金属度": 0.0},
                   "plaster": {"名称": "白色抹灰（Z07 北立面）", "颜色": "#F1EFE8", "粗糙度": 0.93, "金属度": 0.0}},
        "数据来源与置信度": {"说明": "砚坪乐项目导出；平台/楼梯/栏杆暂未进入该渲染器"},
        "摆件模板库": {},
    }
    # 立面容细（Z07 窗/招牌/屋面等），平移到场地中心
    fe_path = OUT / "立面构件.json"
    if fe_path.exists():
        fe = json.loads(fe_path.read_text(encoding="utf-8"))
        for it in fe:
            if it["类型"] == "box":
                it["中心"] = [round(it["中心"][0] - CX, 3), round(it["中心"][1] - CY, 3), it["中心"][2]]
            elif it["类型"] == "prism":
                it["顶点"] = [[round(v[0] - CX, 3), round(v[1] - CY, 3), v[2]] for v in it["顶点"]]
        # Z06 门廊 + 二层窗（旧版程序化立面）——已被 params/Z06立面.json 的数据化立面取代：
        # 旧版的白框窗/方柱/四坡屋面会盖在新立面上（窗间白板就是它），有数据化立面时整块跳过。
        _z6d = PROJ / "params" / "Z06立面.json"
        z6 = next((q for q in zones if q["id"] == "Z06"), None)
        if z6 and _z6d.exists():
            print("Z06 旧版程序化立面已跳过（使用 params/Z06立面.json 的数据化立面）")
            z6 = None
        if z6:
            from shapely.geometry import Polygon as _P6
            p6 = _P6(z6["多边形_m"])
            if not p6.is_valid:
                p6 = p6.buffer(0)
            cs = list(p6.exterior.coords)[:-1]
            best = None
            for i in range(len(cs)):
                a, b = cs[i], cs[(i + 1) % len(cs)]
                L = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
                if L < 6:
                    continue
                if best is None or (a[1] + b[1]) < best[0]:
                    best = ((a[1] + b[1]), a, b, L)
            _, c0, c1, L6 = best
            ux6, uy6 = (c1[0] - c0[0]) / L6, (c1[1] - c0[1]) / L6
            nx6, ny6 = uy6, -ux6          # 朝南
            base6 = float(zmap.get("Z04", 0))
            por = 1.25                    # 门廊进深
            kw = 0.44                     # 柱径（方柱近似）
            ncol = max(3, int(L6 / 4.0))
            for k in range(ncol + 1):
                u = 0.8 + (L6 - 1.6) * k / ncol
                cx = c0[0] + ux6 * u + nx6 * por
                cy = c0[1] + uy6 * u + ny6 * por
                fe.append({"类型": "box", "中心": [round(cx - CX, 3), round(cy - CY, 3), round(base6 + 1.5, 3)],
                           "尺寸": [kw, kw, 3.0], "偏航": round(math.atan2(uy6, ux6), 4),
                           "颜色": [226, 222, 212, 255]})
            # 柱础
            for k in range(ncol + 1):
                u = 0.8 + (L6 - 1.6) * k / ncol
                cx = c0[0] + ux6 * u + nx6 * por
                cy = c0[1] + uy6 * u + ny6 * por
                fe.append({"类型": "box", "中心": [round(cx - CX, 3), round(cy - CY, 3), round(base6 + 0.3, 3)],
                           "尺寸": [kw * 1.25, kw * 1.25, 0.6], "偏航": round(math.atan2(uy6, ux6), 4),
                           "颜色": [226, 222, 212, 255]})
            # 门廊雨棚（一层顶）
            mx = (c0[0] + c1[0]) / 2 + nx6 * (por / 2)
            my = (c0[1] + c1[1]) / 2 + ny6 * (por / 2)
            fe.append({"类型": "box", "中心": [round(mx - CX, 3), round(my - CY, 3), round(base6 + 3.0 + 0.15, 3)],
                       "尺寸": [round(L6 - 1.4, 3), por, 0.18],
                       "偏航": round(math.atan2(uy6, ux6), 4), "颜色": [206, 200, 190, 255]})
            # 二层白框窗（每 3.6 m 一扇）
            nwin = max(3, int(L6 / 3.6))
            for k in range(nwin):
                u = 1.6 + (L6 - 3.2) * (k + 0.5) / nwin
                cx = c0[0] + ux6 * u + nx6 * 0.06
                cy = c0[1] + uy6 * u + ny6 * 0.06
                yaw6 = round(math.atan2(uy6, ux6), 4)
                fe.append({"类型": "box", "中心": [round(cx - CX, 3), round(cy - CY, 3), round(base6 + 4.75, 3)],
                           "尺寸": [1.1, 0.10, 1.7], "偏航": yaw6, "颜色": [240, 238, 232, 255]})
                fe.append({"类型": "box", "中心": [round(cx - CX, 3), round(cy - CY, 3), round(base6 + 4.75, 3)],
                           "尺寸": [0.86, 0.06, 1.46], "偏航": yaw6, "颜色": [70, 74, 78, 255]})
            # 异形多坡屋顶：主体四坡（hip）+ 两个南向交叉山墙（多坡）
            eave6 = base6 + 2 * 3.0
            ridge6 = eave6 + 2.4
            ov6 = 0.6
            D6 = 0.0
            for q in cs:
                dn = (q[0] - c0[0]) * nx6 + (q[1] - c0[1]) * ny6
                D6 = max(D6, -dn)
            D6 = max(6.0, D6)

            def P6(u, n, z):
                return [round(c0[0] + ux6 * u + nx6 * n - CX, 3),
                        round(c0[1] + uy6 * u + ny6 * n - CY, 3), round(z, 3)]

            hip = D6 / 2
            v0 = P6(-ov6, ov6, eave6); v1 = P6(-ov6, -(D6 + ov6), eave6)
            v2 = P6(L6 + ov6, ov6, eave6); v3 = P6(L6 + ov6, -(D6 + ov6), eave6)
            r0 = P6(hip, -D6 / 2, ridge6); r1 = P6(L6 - hip, -D6 / 2, ridge6)
            fe.append({"类型": "prism",
                       "顶点": [v0, v1, v2, v3, r0, r1],
                       "面": [[0, 2, 5], [0, 5, 4], [1, 4, 5], [1, 5, 3], [0, 4, 1], [2, 3, 5]],
                       "颜色": [150, 150, 150, 255]})
            print(f"Z06 门廊: {ncol + 1} 柱 / {nwin} 窗 / 四坡")

        # ---- Z07 西山墙：二层阳台（玻璃栏板）+ 山墙大窗 ----
        z7 = next((q for q in zones if q["id"] == "Z07"), None)
        if z7:
            from shapely.geometry import Polygon as _P7
            p7 = _P7(z7["多边形_m"])
            if not p7.is_valid:
                p7 = p7.buffer(0)
            cs7 = list(p7.exterior.coords)[:-1]
            west = None
            for i in range(len(cs7)):
                a, b = cs7[i], cs7[(i + 1) % len(cs7)]
                if west is None or (a[0] + b[0]) < west[0]:
                    west = ((a[0] + b[0]), a, b)
            _, a, b = west
            Lw = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
            ux7, uy7 = (b[0] - a[0]) / Lw, (b[1] - a[1]) / Lw
            nx7, ny7 = -uy7, ux7          # 朝西
            if nx7 > 0:
                nx7, ny7 = -nx7, -ny7
            base7 = float(zmap.get("Z04", 0))
            z2 = base7 + 3.0              # 9.30 露台/二层楼面
            yaw7 = round(math.atan2(uy7, ux7) + math.pi / 2, 4)

            def P7(u, n, z):
                return [round(a[0] + ux7 * u + nx7 * n - CX, 3),
                        round(a[1] + uy7 * u + ny7 * n - CY, 3), round(z, 3)]

            # 阳台（板 + 玻璃栏板）按用户要求删除；山墙大窗保留
            # 山墙大窗（二层；阳台已删，这里保留居中位置）
            um = Lw / 2
            fe.append({"类型": "box", "中心": P7(um, 0.06, z2 + 1.5),
                       "尺寸": [2.6, 0.10, 1.8], "偏航": yaw7, "颜色": [240, 238, 232, 255]})
            fe.append({"类型": "box", "中心": P7(um, 0.06, z2 + 1.5),
                       "尺寸": [2.3, 0.06, 1.55], "偏航": yaw7, "颜色": [70, 74, 78, 255]})
            print("Z07 西山墙: 大窗（阳台已按用户要求删除）")

        # ---- Z09 一层南立面：通高玻璃店面 ----
        z9 = next((q for q in zones if q["id"] == "Z09"), None)
        if z9:
            from shapely.geometry import Polygon as _P9
            p9 = _P9(z9["多边形_m"])
            if not p9.is_valid:
                p9 = p9.buffer(0)
            cs9 = list(p9.exterior.coords)[:-1]
            best9 = None
            for i in range(len(cs9)):
                a, b = cs9[i], cs9[(i + 1) % len(cs9)]
                L = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
                if L < 5:
                    continue
                if best9 is None or (a[1] + b[1]) < best9[0]:
                    best9 = ((a[1] + b[1]), a, b, L)
            _, a, b, L9 = best9
            ux9, uy9 = (b[0] - a[0]) / L9, (b[1] - a[1]) / L9
            nx9, ny9 = uy9, -ux9
            base9 = float(zmap.get("Z04", 0))
            yaw9 = round(math.atan2(uy9, ux9), 4)

            def P9(u, n, z):
                return [round(a[0] + ux9 * u + nx9 * n - CX, 3),
                        round(a[1] + uy9 * u + ny9 * n - CY, 3), round(z, 3)]

            nseg = 9
            for k in range(nseg):
                u0 = 0.6 + (L9 - 1.2) * k / nseg
                u1 = 0.6 + (L9 - 1.2) * (k + 1) / nseg
                fe.append({"类型": "box", "中心": P9((u0 + u1) / 2, 0.05, base9 + 1.55),
                           "尺寸": [round(u1 - u0 - 0.12, 3), 0.06, 2.6], "偏航": yaw9,
                           "颜色": [116, 152, 172, 235]})
                fe.append({"类型": "box", "中心": P9(u0, 0.03, base9 + 1.55),
                           "尺寸": [0.09, 0.10, 2.7], "偏航": yaw9, "颜色": [58, 56, 52, 255]})
            fe.append({"类型": "box", "中心": P9(L9 / 2, 0.04, base9 + 0.10),
                       "尺寸": [round(L9 - 1.0, 3), 0.14, 0.20], "偏航": yaw9, "颜色": [70, 74, 78, 255]})
            print(f"Z09 一层玻璃: {nseg} 段")

        # ---- 墙面横向分缝（清水混凝土模板缝，每 0.6 m 一道）+ 天沟 + 陈设 ----
        def south_edge_of(zid):
            z = next((q for q in zones if q["id"] == zid), None)
            if z is None or len(z["多边形_m"]) < 3:
                return None
            cs = list(_SP(z["多边形_m"]).exterior.coords)[:-1]
            best = None
            for i in range(len(cs)):
                a, b = cs[i], cs[(i + 1) % len(cs)]
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                if L < 5:
                    continue
                if best is None or (a[1] + b[1]) < best[0]:
                    best = ((a[1] + b[1]), a, b, L)
            if best is None:
                return None
            _, a, b, L = best
            ux = (b[0] - a[0]) / L; uy = (b[1] - a[1]) / L
            nx, ny = uy, -ux
            return a, ux, uy, nx, ny, L

        joint_col = [198, 194, 188, 255]
        for zid, floors in (("Z06", 2), ("Z07", 3), ("Z09", 1)):
            se = south_edge_of(zid)
            if not se:
                continue
            a, ux, uy, nx, ny, L = se
            base = float(zmap.get("Z04", 0))
            top = base + floors * 3.0
            zz = base + 0.6
            n_j = 0
            while zz < top - 0.25:
                fe.append({"类型": "box",
                           "中心": [round(a[0] + ux * (L / 2) - CX, 3),
                                    round(a[1] + uy * (L / 2) - CY, 3), round(zz, 3)],
                           "尺寸": [round(L - 0.4, 3), 0.03, 0.022],
                           "偏航": round(math.atan2(uy, ux), 4), "颜色": joint_col})
                n_j += 1
                zz += 0.6
            print(f"{zid} 墙面分缝: {n_j} 道")

        # 天沟：Z07 南檐口
        se7 = south_edge_of("Z07")
        if se7:
            a, ux, uy, nx, ny, L = se7
            base = float(zmap.get("Z04", 0))
            eave = base + 3 * 3.0 + 0.06
            fe.append({"类型": "box",
                       "中心": [round(a[0] + ux * (L / 2) + nx * 0.20 - CX, 3),
                                round(a[1] + uy * (L / 2) + ny * 0.20 - CY, 3), round(eave - 0.12, 3)],
                       "尺寸": [round(L + 1.2, 3), 0.20, 0.10],
                       "偏航": round(math.atan2(uy, ux), 4), "颜色": [86, 90, 94, 255]})
            print("Z07 天沟: 南檐 1 道")

        # 陈设：露台家具 / 遮阳伞 / 展板 / 导视（露台面 9.30，Z07 南侧 n=1.5–4.5）
        if se7:
            a, ux, uy, nx, ny, L = se7
            base = float(zmap.get("Z04", 0))
            zt = base + 3.0

            def PF(u, n, z):
                return [round(a[0] + ux * u + nx * n - CX, 3),
                        round(a[1] + uy * u + ny * n - CY, 3), round(z, 3)]
            yaw7b = round(math.atan2(uy, ux), 4)
            woodc = [156, 118, 82, 255]
            chairc = [120, 120, 118, 255]
            whitec = [240, 238, 232, 255]

            def add(u, n, z0, z1, sx, sy, col):
                fe.append({"类型": "box", "中心": PF(u, n, (z0 + z1) / 2),
                           "尺寸": [sx, sy, round(z1 - z0, 3)], "偏航": yaw7b, "颜色": col})

            for ut in (6.0, 14.5):
                # 桌面 + 四腿
                add(ut, 3.0, zt + 0.70, zt + 0.76, 2.0, 0.90, woodc)
                for du in (-0.85, 0.85):
                    for dn in (-0.32, 0.32):
                        add(ut + du, 3.0 + dn, zt, zt + 0.70, 0.06, 0.06, woodc)
                # 椅子（座 + 背）
                for du in (-1.25, 1.25):
                    add(ut + du, 3.0, zt + 0.42, zt + 0.47, 0.48, 0.48, chairc)
                    add(ut + du, 3.0 + 0.26, zt + 0.47, zt + 0.92, 0.48, 0.05, chairc)
                # 遮阳伞（杆 + 伞面）
                add(ut + 0.9, 3.55, zt, zt + 2.35, 0.06, 0.06, whitec)
                add(ut + 0.9, 3.55, zt + 2.30, zt + 2.38, 1.9, 1.9, whitec)
            # 绿色展板
            add(L - 12.5, 1.1, zt, zt + 1.8, 1.2, 0.06, [96, 140, 110, 255])
            # 导视立牌
            add(L - 9.2, 1.3, zt, zt + 1.35, 0.05, 0.05, [60, 62, 64, 255])
            add(L - 9.2, 1.3, zt + 1.35, zt + 1.95, 0.42, 0.05, [70, 110, 86, 255])
            print("陈设: 2 桌 8 椅 / 2 伞 / 展板 / 导视")

        # ---- 露台陈设 / 小品 / 路灯：作为可编辑「摆件」输出 ----
        props = []
        _pid = [0]
        def prop(name, typ, x, y, z, rot, params):
            _pid[0] += 1
            props.append({"id": f"yp-{_pid[0]:03d}", "名称": name, "类型": typ,
                          "位置": [round(x - CX, 3), round(y - CY, 3), round(z, 3)],
                          "旋转": round(rot, 1), "参数": params})
        def box_prop(name, x, y, z, w, d, h, col, rot=0.0):
            prop(name, "陈设方块", x, y, z, rot, {"宽_m": w, "深_m": d, "高_m": h, "色": col})

        zt4b = float(zmap.get("Z04", 0))
        # 木铺装 + 长桌 + 8 椅 + 2 伞
        box_prop("木铺装", 75.0, 29.6, zt4b + 0.02, 4.6, 6.2, 0.08, 1)
        box_prop("长桌", 75.0, 29.6, zt4b + 0.10, 3.0, 1.05, 0.72, 2)
        for k in range(4):
            yy = 29.6 - 1.6 + k * 0.9
            for sx in (-1, 1):
                box_prop("椅", 75.0 + sx * 2.15, yy, zt4b + 0.02, 0.5, 0.5, 0.45, 5)
        for ux_ in (73.2, 76.8):
            box_prop("遮阳伞", ux_, 27.2, zt4b + 0.02, 0.22, 0.22, 2.6, 2)
        box_prop("花池", 68.6, 30.4, zt4b, 1.6, 1.2, 0.45, 6)
        box_prop("花池绿植", 68.6, 30.4, zt4b + 0.45, 1.4, 1.0, 0.5, 3)
        box_prop("灯柱", 84.8, 32.4, zt4b, 0.28, 0.28, 1.05, 2)
        box_prop("人工草坪", 85.0, 30.0, zt4b + 0.02, 6.0, 4.2, 0.05, 3)
        # 大连木牌 / 消防箱 / 门口摆件
        box_prop("大连木牌", 86.5, 40.2, 9.30 + 0.05, 2.0, 0.10, 1.2, 1, 18.0)
        box_prop("消防箱", 71.15, 36.15, 6.30, 0.30, 0.30, 0.70, 4)
        box_prop("门口摆件", 69.55, 39.0, 6.30, 0.55, 0.55, 0.56, 6)
        box_prop("门口绿植", 69.55, 39.0, 6.30 + 0.56, 0.42, 0.42, 0.52, 3)
        # Z09 露台玻璃栏板内侧花箱（照片里栏板后一排绿植）
        z9 = next((q for q in zones if q["id"] == "Z09"), None)
        if z9 is not None and len(z9["多边形_m"]) >= 3:
            cs9 = list(_SP(z9["多边形_m"]).exterior.coords)[:-1]
            best9 = None
            for i in range(len(cs9)):
                a, b = cs9[i], cs9[(i + 1) % len(cs9)]
                L9 = math.hypot(b[0] - a[0], b[1] - a[1])
                if L9 < 5:
                    continue
                if best9 is None or (a[1] + b[1]) < best9[0]:
                    best9 = ((a[1] + b[1]), a, b, L9)
            _, a, b, L9 = best9
            ux9 = (b[0] - a[0]) / L9; uy9 = (b[1] - a[1]) / L9
            nx9, ny9 = uy9, -ux9
            zt9 = float(zmap.get("Z04", 0)) + 3.0
            for k in range(4):
                u = 2.0 + (L9 - 4.0) * k / 3.0
                px = a[0] + ux9 * u + nx9 * 0.55
                py = a[1] + uy9 * u + ny9 * 0.55
                box_prop("露台花箱", px, py, zt9, 1.6, 0.55, 0.45, 6)
                box_prop("露台绿植", px, py, zt9 + 0.45, 1.45, 0.45, 0.45, 3)
            print("露台花箱: 4 组")

        # 路灯（用现成「路灯」生成器）
        z2 = next((q for q in zones if q["id"] == "Z02"), None)
        if z2 is not None and len(z2["多边形_m"]) >= 3:
            from shapely.geometry import LineString as _LS
            road = _SP(z2["多边形_m"])
            if not road.is_valid:
                road = road.buffer(0)
            zr = float(zmap.get("Z02", 0.0))
            x = 8.0
            while x < 121:
                seg = road.intersection(_LS([(x, -5), (x, 90)]))
                ys = []
                for g in getattr(seg, "geoms", [seg]):
                    if not g.is_empty:
                        ys += [g.bounds[1], g.bounds[3]]
                if ys:
                    yc = sum(ys) / len(ys)
                    prop("路灯", "路灯", x, yc, zr, 90.0,
                         {"高度_m": 8.2, "臂长_m": 1.9, "双挑臂": 0})
                x += 25.0
        # ---- 摆件吸附：中心必须落在对应标高的平台/屋面内 ----
        from shapely.geometry import Point as _Pt, Polygon as _Pg
        from shapely.ops import nearest_points as _npz
        cands = []
        for z in zones:
            if len(z["多边形_m"]) < 3:
                continue
            pg = _SP(z["多边形_m"])
            if not pg.is_valid:
                pg = pg.buffer(0)
            lv = zmap.get(z["id"])
            if z["类别"] in ("平台", "剧场", "道路") and lv is not None:
                cands.append((float(lv), pg, z["id"]))
            elif z["类别"] == "建筑" and lv is not None:
                cands.append((float(lv) + 3.0, pg, z["id"] + "屋面"))
        moved = 0
        for pr in props:
            px, py, pz = pr["位置"][0] + CX, pr["位置"][1] + CY, pr["位置"][2]
            near = [c for c in cands if abs(c[0] - pz) < 0.75]
            if not near:
                continue
            if any(c[1].contains(_Pt(px, py)) for c in near):
                continue
            best = min(near, key=lambda c: c[1].distance(_Pt(px, py)))
            inner = best[1].buffer(-0.7)
            if inner.is_empty:
                inner = best[1].buffer(-0.2)
            if inner.is_empty:
                continue
            q = _npz(inner, _Pt(px, py))[0]
            pr["位置"][0] = round(q.x - CX, 3)
            pr["位置"][1] = round(q.y - CY, 3)
            moved += 1
        print(f"摆件吸附: 移动 {moved} / {len(props)} 件")

        # ---- 摆件朝向对齐：家具/花箱/铺装的长边应与所在平台的边平行 ----
        # 场地整体斜 3.5°，原来 旋转=0 表示"正东"，于是所有家具都相对甲板/栏杆歪 3.5°。
        # 只纠偏 ±8° 以内的小歪（对齐到平台主边方向）；大连木牌那种刻意斜放（18°）不动。
        def _edge_deg(poly):
            best, bl = 0.0, 0.0
            for i in range(len(poly)):
                a, b = poly[i], poly[(i + 1) % len(poly)]
                L = math.hypot(b[0] - a[0], b[1] - a[1])
                if L > bl:
                    bl, best = L, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            return best
        # 只按「平台/剧场/屋面」对齐；道路是弯的带状，主边角度没有意义（路灯会被带歪）
        plat_cands = []
        for z in zones:
            if len(z["多边形_m"]) < 3 or z["类别"] not in ("平台", "剧场", "建筑"):
                continue
            lv = zmap.get(z["id"])
            if lv is None:
                continue
            pg = _SP(z["多边形_m"])
            if not pg.is_valid:
                pg = pg.buffer(0)
            plat_cands.append((float(lv) + (3.0 if z["类别"] == "建筑" else 0.0), pg, z["id"]))
        aligned = 0
        for pr in props:
            px, py, pz = pr["位置"][0] + CX, pr["位置"][1] + CY, pr["位置"][2]
            host = None
            for lv, pg, zid in plat_cands:
                if abs(lv - pz) < 0.75 and pg.contains(_Pt(px, py)):
                    host = pg
                    break
            if host is None:
                continue
            edge = _edge_deg(list(host.exterior.coords)[:-1]) % 90
            cur = float(pr.get("旋转", 0)) % 90
            delta = (cur - edge + 45) % 90 - 45
            if abs(delta) > 1e-6 and abs(delta) <= 20:
                pr["旋转"] = round((float(pr.get("旋转", 0)) - delta) % 360, 1)
                aligned += 1
        print(f"摆件朝向对齐平台边: {aligned} 件")

        # 用户在渲染器里改过的摆件（params/摆件覆盖.json）：最后盖回，重新导出也不丢
        props = apply_overrides(props)
        spec["园区"]["摆件"] = props
        print(f"可编辑摆件: {len(props)} 件")

        spec["园区构件"]["附加构件"] = fe
        print(f"附加构件 {len(fe)} 件")

    # Z07 东立面窗表（params/Z07东立面.json）：首层玻璃店面 + 二层窄竖窗
    _z7e = PROJ / "params" / "Z07东立面.json"
    if _z7e.exists():
        _r7e = (json.loads(_z7e.read_text(encoding="utf-8")).get("记录") or [])
        spec.setdefault("门窗", {}).setdefault("记录", []).extend(_r7e)
        print("Z07 东立面窗表:", len(_r7e), "条")

    # Z07 西立面窗表（params/Z07西立面.json）：一排窄竖窗
    _z7w = PROJ / "params" / "Z07西立面.json"
    if _z7w.exists():
        _r7w = (json.loads(_z7w.read_text(encoding="utf-8")).get("记录") or [])
        spec.setdefault("门窗", {}).setdefault("记录", []).extend(_r7w)
        print("Z07 西立面窗表:", len(_r7w), "条")

    # Z07 北立面窗表（params/Z07北立面.json）：并进门窗记录
    _z7p = PROJ / "params" / "Z07北立面.json"
    if _z7p.exists():
        _z7 = json.loads(_z7p.read_text(encoding="utf-8"))
        _r7 = _z7.get("记录") or []
        spec.setdefault("门窗", {}).setdefault("记录", []).extend(_r7)
        if _z7.get("窗套宽_m") is not None:
            bld["Z07"]["窗套宽_m"] = float(_z7["窗套宽_m"])
        if _z7.get("门雨棚") is False:
            bld["Z07"]["门雨棚"] = False
        print("Z07 北立面窗表:", len(_r7), "条")

    # Z06 立面窗表（params/Z06立面.json）：并进门窗记录，渲染器据此开洞
    _z6p = PROJ / "params" / "Z06立面.json"
    if _z6p.exists():
        _z6 = json.loads(_z6p.read_text(encoding="utf-8"))
        _recs = _z6.get("记录") or []
        if _z6.get("生成房间") is False:
            bld["Z06"]["生成房间"] = False
        if _z6.get("窗套宽_m") is not None:
            bld["Z06"]["窗套宽_m"] = float(_z6["窗套宽_m"])
        if _z6.get("窗框宽_m") is not None:
            bld["Z06"]["窗框宽_m"] = float(_z6["窗框宽_m"])
        if _z6.get("门雨棚") is False:
            bld["Z06"]["门雨棚"] = False
        if _z6.get("勒脚") is False:
            bld["Z06"]["勒脚"] = False
        spec.setdefault("门窗", {}).setdefault("记录", []).extend(_recs)
        print("Z06 立面窗表:", len(_recs), "条")

    spec["园区"]["园区构件"] = spec.pop("园区构件")
    p = OUT / "砚坪乐_渲染器规格.json"
    p.write_text(json.dumps(spec, ensure_ascii=False, indent=1), encoding="utf-8")
    # 围栏统一编号（平台栏杆 + 露台玻璃栏板 + 楼梯扶手），写进规格供页面画标号
    try:
        from number_railings import attach as _attach_rails
        n_rail = _attach_rails(p)
        # 用户删掉的围栏组：编号保持稳定，只在清单里去掉、并把删除表写进规格
        _delp = PROJ / "params" / "围栏删除.json"
        _deleted = []
        if _delp.exists():
            _deleted = [x for x in (json.loads(_delp.read_text(encoding="utf-8")).get("删除") or []) if isinstance(x, str)]
        # 木质覆盖：params/围栏木质.json（区域内玻璃栏板改木质），写进规格供渲染器覆盖材质
        _wp = PROJ / "params" / "围栏木质.json"
        _wood = []
        if _wp.exists():
            _wood = [x for x in (json.loads(_wp.read_text(encoding="utf-8")).get("围栏木质") or []) if isinstance(x, str)]
        if _wood:
            _sp = json.loads(p.read_text(encoding="utf-8"))
            _sp["园区"]["园区构件"]["围栏木质"] = sorted(set(_wood))
            p.write_text(json.dumps(_sp, ensure_ascii=False, indent=1), encoding="utf-8")
            print("围栏木质覆盖:", len(set(_wood)), "组")
        if _deleted:
            _sp = json.loads(p.read_text(encoding="utf-8"))
            _sp["园区"]["园区构件"]["围栏删除"] = sorted(set(_deleted))
            # 保留清单里的行（页面/同步要对位），只打已删除标记
            for _r in _sp["园区"]["园区构件"]["围栏编号"]:
                if _r["编号"] in set(_deleted):
                    _r["已删除"] = True
            p.write_text(json.dumps(_sp, ensure_ascii=False, indent=1), encoding="utf-8")
        print("围栏编号:", n_rail, "组", ("· 已删除 " + str(len(set(_deleted))) + " 组") if _deleted else "")
    except Exception as e:
        print("围栏编号失败:", e)
    print(p, f"{p.stat().st_size/1024:.0f} KB",
          f"草坪 {len(lawns)} 建筑 {len(bld)} 道路 {len(roads)}")

if __name__ == "__main__":
    main()
