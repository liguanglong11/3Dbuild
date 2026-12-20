# A3_EVIDENCE — 证据、命令、来源（2026-12-20）

> 所有数据来自只读检查/隔离副本；未修改旧维纳 JSON，未改产品代码。附件的路径相对于本目录。

## 1. 基线与状态（实查输出摘要）

```text
main (GitHub API)     6ead8b8d9cf4c1200240d7204628171809d24ffb
handoff (API)         7e7e47e18d3988bd7c09dd1e1fcbf0145f371bcb
A2-0 delivery         4ee5ff9ade69f1746e06a09ca9a3f42265369c5f (base 77157a6)
local HEAD / branch   6ead8b8d… / master
original dirty         469
old Vena JSON sha     69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566
A1/A2 rev             rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2
A3 worktree           /Users/wang/projects/maibuild-a3-assessment, branch a3-assessment, base 6ead8b8
```

- `node --test mbp/test/*.test.mjs` → **59 tests / 59 pass / 0 fail**（本轮，TAP：`evidence/a3_baseline_tests.tap`）
- `state/findings.jsonl` 的 4 条 F-05…F-08 在 A2-0 已 addressed；本轮按 Human 确认 **closed**（closure evidence 写入）。本轮新增 A3-F-01..06 open。`state/reviews` 无新的 A2-0 ChatGPT 原文；A2-0 接受由本轮 Human 指令记录，未伪造成 review 文本。
- A2-0 限制仍存在（详见 `mbp/docs/A2-0_IMPLEMENTATION_REPORT.md`）：QueryIndex first load 29.85ms vs A1 26.07ms、全量 validate/hash、无 shard GC、同 revision 外改 cache 盲区、无极端断电/多 host 实测。

## 2. 场景事实（B1 1F）

从 `交接包/维纳乐园_园区规格.json` 实查（见 `evidence/b1_baseline_facts.json`）：

| 项 | 值 |
|---|---:|
| B1 层数 / 平面 | 4 层 / 16.4675 × 9.7978 m |
| 1F 房间1 (`vena.space.B1.0.0`) | 15.87 × 3.70 m = **58.72 m²** |
| 1F 走廊 (`vena.space.B1.0.1`) | 15.87 × 1.80 m = **28.57 m²** |
| 1F 房间2 (`vena.space.B1.0.2`) | 15.87 × 3.70 m = **58.72 m²** |
| 1F 总 | **146.01 m²**（28.57 + 2×58.72） |
| 1F 现有摆件 | **39**（17 + 5 + 17；全部 `托管: 引擎`、`eng-` 前缀） |
| 1F 门窗记录 | 1 个南立面「玻璃双扇门」，1.8×2.2 m，洞口底相对道路标高 0.45 m，水平定位 14.72 m，依据“用户确认”，置信度“高” |
| 1F 独立窗 | 无（`门窗.记录` 仅上述门） |
| 房间记录门洞字段 | 每个房间 `门洞` 0.9×2.05 m；**是属性，不是位置/实体关系** |
| B1 1F 旧 audit | 5 条低：2 条动线受阻（仅剩 0.02m）、2 条沙发×边几邻接、1 条窗墙比 9% |
| B1 1F 现陈设估价 | 19,480–54,900 元（low-high；仅 `asset_registry`，不含装修工程） |

- 全园旧 schedule：`9 栋 · 51 间 · 7706.61 m² · 摆件 1337 件（室内 987 + 园区 350） · 33 类`；造价 96.9–256.1 万元（**仅旧摆件单价合计**）。
- 全园 audit：`51 间 / 987 件 → 92 条（高0/中0/低92）`；规则含 动线受阻 10、窗墙比 3、相邻(设计) 79。
- MBP 类型统计：building 9、level 17、space 51、opening 129、prop 1337、material 22、template 12、config 5、site 1；**wall/slab/column/beam = 0**；constraint records=0。
- 全园 51 个空间里只有 3 个填了 `功能`（B 二层房间1、B1 三层房间1、D 一层房间1 都是“卧室”），**B1 1F 3 个空间都没有**。

### 2.1 `__corr` 陷阱（实查）

`furnish_engine.mjs` 约 1297 行：

```js
const corr = (fl['房间'] || []).find(r => r['类型'] === '走廊')
const corrRect = corr ? rectOf(corr) : null
;(fl['房间'] || []).forEach(r => { r.__layerCy = layerCy; r.__corr = corrRect })
```

所以 B1 1F 三个空间 `__corr.面积` 都是 28.566（走廊矩形面积），不是各自房间面积。
旧 `tools/schedule.mjs` 使用 `w * d`；A2-0 MBP `attrs` 保留宽度/深度并跳过 `__corr` 派生字段。**验收必须用 width×depth，且提醒不要读 `__corr.面积`。**

### 2.2 数据可信度与缺失（实查）

- 旧文件 `文件说明.用途`：`供 AI 或建模程序完整复刻园区 3D 粗模型；不作为施工或下料依据`；版本“照片推定第九版…”。
- 旧 v10 handoff 说“现场视频=实拍真值，旧压缩包照片仅作推理参考”；其中 `视频核对结论.md` 引用 `2611251231398083.mp4`（113.7s），**本机搜索未找到源视频文件**。
- 旧 v10: 12 张 JPG（楼栋/场地照片、卫星图、轴测图、GCJ02截图）；根目录还有 `维纳乐园(1).dwg`（36,108B，AutoCAD 2018/19/20）— **不在 Git 仓库，未登记进 MBP，未做坐标/单位/内容验证**。
- 旧 v10 明确“楼栋长宽高仍为旧数据推估值…待现场采集收紧”；四角 GPS 散布 3–5m。→ 不用于施工/合规/测量真值。
- MBP manifest `assets` 只有 2 个 blob 元数据（145,940B、2,168,324B；sha），未见 name/mediaType 字段。

## 3. 复现命令（本轮实际执行；不要在生产数据上操作）

```bash
cd /Users/wang/projects/maibuild-a3-assessment
# 读取当前的 A2 基线（只读检查）
git status --short
node --test mbp/test/*.test.mjs                          # 59/59 pass
# 把旧规格导入到可丢弃 MBP，不写旧 JSON
node mbp/src/cli.mjs import-legacy 交接包/维纳乐园_园区规格.json /tmp/vena-a3.mbp --report /tmp/vena-a3-report.json
node mbp/src/cli.mjs query /tmp/vena-a3.mbp --type space --building B1 --level vena.level.B1.0 --limit 20 --fields id,ref,name,attrs
# 旧工具的只读输出 — 本轮输出到 /tmp，不写仓库
node 交接包/tools/schedule.mjs 交接包/维纳乐园_园区规格.json --out /tmp/a3_schedule
node 交接包/tools/audit.mjs 交接包/维纳乐园_园区规格.json --out /tmp/a3_audit
# 面积/审计小计来自上面的 CSV；已保存到 evidence/b1_*.json
```

`a3_baseline_tests.tap` 是 `node --test` 的原输出（59 pass / 0 fail）。
`b1_baseline_facts.json` 由旧规格的 B1 1F 直接抽取（含 width/depth 面积、props 类型、门窗、文件声明）。
`b1_audit_cost.json` 是从旧 audit/schedule CSV 过滤 B1 1F 的摘录（非修改产物）。

## 4. 工具评估来源（访问日期 2026-12-20）

| 来源 | URL | 本轮读到的事实 |
|---|---|---|
| IfcOpenShell 官网 | https://ifcopenshell.org/ | 0.9.1；IFC2X3/4/4X3；Python/C++/TS；几何/2D drawings/高等级 API |
| IfcOpenShell docs | https://docs.ifcopenshell.org/ifcopenshell.html | Python/C++/TS API、几何、验证等文档索引 |
| Bonsai docs | https://docs.bonsaibim.org/ | Bonsai Studio：Blender 上的 native IFC authoring；IfcOpenShell project |
| Manifold README | https://raw.githubusercontent.com/elalish/manifold/master/README.md | manifold triangle mesh 布尔库、支持 vertex property；非 B-Rep、非建筑语义 |
| Blender Python module | https://docs.blender.org/api/current/info_advanced_blender_as_bpy.html | 官方页支持作为 Python module；等价 background mode (`--background`/`-b`)；页面本轮 403，来自搜索摘要 |
| Blender license | https://www.blender.org/about/license/ | GPL v3+（官方页；本轮 403；搜索摘要/许可常识） |
| OCCT | https://github.com/Open-Cascade-SAS/OCCT ; OCCT overview excerpt | LGPL-2.1 + OCCT exception；B-Rep/NURBS/CAD 内核 |
| three.js | https://threejs.org/docs/ | 渲染库；MIT（GitHub API） |
| web-ifc | https://github.com/ThatOpen/engine_web-ifc | IFC web 生态；MPL-2.0（GitHub API） |
| ezdxf | https://github.com/mozman/ezdxf | DXF Python；MIT（GitHub API） |
| GitHub REST API | `https://api.github.com/repos/<owner>/<repo>` | 2026-12-20: stars, pushed_at, license, archived；见 `A3_TOOL_EVALUATION §4` |

**未验证**：本轮没有安装/运行任何工具，没有量性能/内存/准确性，没有打开 DWG，没有读取照片内容做测量；Blender 官方页面抓取 403，只用搜索摘要/许可页（已标注）。许可证摘要不等于法律意见。

## 5. 本轮没有做的事（可核对）

- `git diff 6ead8b8 -- mbp` 无 diff（如果发布前检查结果为空）；不含 A2-1/A2-2 实施。
- 没有改变旧 JSON（sha 仍 69c7…），没有写生产数据，没有清理 469 dirty。
- 没有新依赖、没有 npm install、没有启动 viewer/Blender/Manifold/OCCT。
- 没有新增成体系的产品代码；只有 A3 文档/证据与 Workbench state 更新。
