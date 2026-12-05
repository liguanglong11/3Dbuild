#!/usr/bin/env python3
"""图纸体检：在读图之前先摸清这张 CAD 的底细。

用法:
    .venv/bin/python 新项目/tools/inspect_drawing.py 新项目/图纸/xxx.dwg [更多文件...]

DWG 只能读版本头与特征串（本机无 DWG 解码器），DXF 全量解析。
输出：人类可读摘要 + 同名 .json 报告（写到图纸目录旁）。
"""
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

# ezdxf 默认往 ~/.cache 写缓存，沙箱下不可写；指到工作区内
os.environ.setdefault("XDG_CACHE_HOME", str(Path(__file__).resolve().parents[1] / ".cache"))

DWG_VERSIONS = {
    "AC1006": "R10", "AC1009": "R11/R12", "AC1012": "R13", "AC1014": "R14",
    "AC1015": "2000", "AC1018": "2004", "AC1021": "2007", "AC1024": "2010",
    "AC1027": "2013", "AC1032": "2018",
}

# 天正/中望/浩辰 的自定义实体在多边形化后常常只剩空壳，必须提前告警
PROXY_MARKERS = [
    (b"TCH_", "天正(TCH) 自定义实体"),
    (b"AcDbZombieEntity", "AutoCAD 僵尸实体（原程序缺失，几何已丢）"),
    (b"ZWCAD", "中望 CAD 代理对象"),
    (b"GstarCAD", "浩辰 CAD 代理对象"),
    (b"AcDbProxyEntity", "AutoCAD 代理实体"),
]

AUDIT_LAYER_HINTS = ["轴", "AXIS", "DOTE", "标注", "DIM", "文字", "TEXT",
                     "红线", "用地", "道路", "等高线", "标高", "散水", "围墙"]


def sniff_dwg(path: Path) -> dict:
    raw = path.read_bytes()
    head = raw[:6].decode("ascii", "replace")
    info = {
        "文件": path.name,
        "大小_MB": round(len(raw) / 1e6, 2),
        "类型": "DWG",
        "DWG版本": DWG_VERSIONS.get(head, f"未知({head})"),
        "可解析性": "本机无 DWG 解码器 → 需你另存 DXF，或授权我另想办法",
        "可疑特征": [],
    }
    for marker, label in PROXY_MARKERS:
        if marker in raw:
            info["可疑特征"].append(label)
    # DXF 伪装检查：真 DXF 是文本，开头会有 0/SECTION
    if raw[:1] in (b"0", b" ") or b"SECTION" in raw[:400]:
        info["可疑特征"].append("文件头像 DXF 却叫 .dwg → 改后缀直接可读")
    # 单位线索
    for pat, label in [(rb"\$INSUNITS", "含 $INSUNITS 头变量线索")]:
        if re.search(pat, raw):
            info["可疑特征"].append(label)
    return info


def inspect_dxf(path: Path) -> dict:
    import ezdxf
    from ezdxf import bbox

    doc = ezdxf.readfile(str(path))
    msp = doc.modelspace()

    hdr = doc.header
    insunits = {0: "未定义(图纸单位未知)", 1: "英寸", 4: "毫米", 5: "厘米", 6: "米"}
    unit = hdr.get("$INSUNITS", 0)

    type_hist = Counter(e.dxftype() for e in msp)
    layer_hist = Counter(e.dxf.get("layer", "0") for e in msp)

    # 图层 -> 实体类型（判断哪些层是轴网/标注/红线）
    layer_types = {}
    for e in msp:
        layer_types.setdefault(e.dxf.get("layer", "0"), Counter())[e.dxftype()] += 1

    try:
        ext = bbox.extents(msp, fast=True)
        extents = [round(v, 3) for v in (*ext.extmin, *ext.extmax)] if ext.has_data else None
    except Exception as exc:  # noqa: BLE001
        extents = f"取包围盒失败: {exc}"

    texts = []
    for e in msp:
        if e.dxftype() in ("TEXT", "MTEXT"):
            try:
                t = e.dxf.text if e.dxftype() == "TEXT" else e.text
                t = re.sub(r"\\[A-Z][^;]*;", "", t or "").strip()
                if t:
                    texts.append(t[:40])
            except Exception:  # noqa: BLE001
                pass
        if len(texts) >= 400:
            break

    blocks = [b.name for b in doc.blocks if not b.name.startswith("*")]
    inserts = Counter(e.dxf.name for e in msp if e.dxftype() == "INSERT")

    warnings = []
    if type_hist.get("ACAD_PROXY_ENTITY"):
        warnings.append(f"含 {type_hist['ACAD_PROXY_ENTITY']} 个代理实体 → 几何可能已丢失")
    if unit == 0:
        warnings.append("$INSUNITS 未定义 → 需靠图纸文字（比例尺/尺寸标注）反推单位")
    if not extents or not isinstance(extents, list):
        warnings.append("取不到模型空间包围盒 → 可能是空图或全是块引用")

    return {
        "文件": path.name,
        "类型": "DXF",
        "DXF版本": doc.dxfversion,
        "单位_INSUNITS": insunits.get(unit, f"未知({unit})"),
        "包围盒_XYXY": extents,
        "实体总数": sum(type_hist.values()),
        "实体类型": dict(type_hist.most_common(20)),
        "图层数": len(layer_types),
        "图层明细": {k: dict(v.most_common(6)) for k, v in
                 sorted(layer_types.items(), key=lambda kv: -sum(kv[1].values()))[:40]},
        "提示图层": sorted({ly for ly in layer_types
                       if any(h.lower() in ly.lower() for h in AUDIT_LAYER_HINTS)}),
        "块定义数": len(blocks),
        "块引用": dict(inserts.most_common(20)),
        "文字样本": texts[:120],
        "告警": warnings,
    }


def report(info: dict) -> str:
    lines = [f"══ {info['文件']}  [{info['类型']}] ══"]
    for k, v in info.items():
        if k in ("文件", "类型", "图层明细", "文字样本"):
            continue
        if isinstance(v, (dict, list)):
            v = json.dumps(v, ensure_ascii=False)[:600]
        lines.append(f"  {k}: {v}")
    if info.get("图层明细"):
        lines.append("  图层明细(前10): " + json.dumps(
            dict(list(info["图层明细"].items())[:10]), ensure_ascii=False)[:700])
    if info.get("文字样本"):
        lines.append("  文字样本: " + " | ".join(info["文字样本"][:25]))
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 2
    fails = 0
    for arg in argv:
        p = Path(arg)
        if not p.exists():
            print(f"!! 找不到: {p}")
            fails += 1
            continue
        try:
            info = sniff_dwg(p) if p.suffix.lower() == ".dwg" else inspect_dxf(p)
        except Exception as exc:  # noqa: BLE001
            print(f"!! {p.name} 解析失败: {type(exc).__name__}: {exc}")
            fails += 1
            continue
        print(report(info))
        out = p.with_suffix(p.suffix + ".体检.json")
        out.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"  → 报告已写入 {out}\n")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
