> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 09. G5 — 软件、算法与工具策略（F-01 实证回应）

> F-01：不得把文档/产品介绍当实际能力对照。本文先列**当前已实证的边界**，再给**待实测对照实验**；结论不是“某工具已胜出”。机器数据 `evidence/tool-validation-plan.json` + `environment-probe.json`（2026-12-21）。

## 1. 目前真正已实证的只有

- A3-2-T2隔离分支的**内部原型**：有限枚举/面积分配（14 assignments→3 feasible）、25 checks、169→7 ops、回滚、110 tests、existing three.js HTML 6.4MB×3生成（内容/HUD一致性，**无**像素/浏览器回归）；自评89仅B1。
- A3-4 的环境 probe：无 `blender/rhino/revit/archicad` 命令；Python 未装 `ortools/shapely/ifcopenshell/trimesh/ezdxf/numpy/scipy/networkx/matplotlib`；Node 无 `manifold-3d/three`；有 `playwright` 包。**没有**执行 CP-SAT、Shapely、IFC或Blender对照。
- 因此：**不**能说 CP-SAT 优于枚举、Blender 优于现有 viewer、IfcOpenShell 可用、某个商业AI设计软件已输/赢。A3-3外部结论是来源级研究；A3-4只作为待验候选。 

## 2. 候选工具→能力→是否Alpha需要

| 候选 | 适合解决 | Alpha处理 | 尚待实测（摘要） |
|---|---|---|---|
| 内部2D确定性measure/check | 矩形/简单障碍面积、重叠、净宽 | **基线**（不是宣布最优） — 需AC-01/AR-01验证 | 准确性/边界/单位/独立复算 |
| **Shapely** | 一般2D polygon area/contains/touches | 非Alpha依赖；有复杂多边形再评估 | 与internal一致性、性能、打包/许可（BSD，核实） |
| **OR-Tools CP-SAT** | 离散program-area/capacity/adjacency allocation | 候选；Alpha前E-S1；不将依赖写死 | 可行/最优/证明、time/mem、解释、许可/部署 |
| 自研枚举/分支界 | 小规模 assignment 基线 | E-S1 baseline；限制必须诚实 | 大实例失败模式/性能；不宜当通用solver |
| **IfcOpenShell/web-ifc** | IFC读写/交换/查看 | 后置（不是Alpha依赖） | 真实样本 roundtrip/ID/units/geometry/perf/license(LGPL) |
| **Manifold/OCCT** | mesh布尔 / B-Rep精确几何 | 后置；不自研内核 | 真实布尔/孔洞/体积/时间；许可/打包 |
| **Blender headless** | 外部复杂几何/高质量rendering worker | 可选future；不实现viewer | 启动/耗时/质量/确定性/GPL合规/数据隔离 |
| Rhino+Grasshopper | 精确CAD/参数化专家工具 | 后置，不在Alpha；不将GUI图直接给Agent | headless API/精确度/roundtrip/商业license |
| Revit/ArchiCAD | BIM/工程文档生态 | 后置；有真实BIM客户/数据才考虑 | API/导出/许可/授权；IFC只是交换 |
| DXF/DWG (ezdxf/LibreDWG/ODA) | 既有图纸输入 | 后置；先把图纸当不可信输入，单位/比例确认 | 真实文件可读性/校准/license |
| LLM/VLM provider | 需求抽取/解释/计划 | provider-neutral接口；数值/评价不能自证 | 抽取准确/幻觉/成本/时延/数据合规 |
| Computer Use | 无API桌面软件 fallback | **不进入Alpha默认路径** | 任务成功率/步骤/耗时/纠错/重复性；优先API |

更详细候选/许可占位/测试方法在JSON。

## 3. F-01 对照实验（全部未运行；设计已定）

| ID | 问题 | 对照 | 主要指标 | 停止/决定规则 |
|---|---|---|---|---|
| **E-S1** | CP-SAT能否在Alpha布局类可靠/可解释/值得依赖 | 内部枚举 vs CP-SAT，same instances+validator | feasibility真值/最优gap/证明；wall time median/p90；memory；determinism；conflict解释；打包维护成本 | 无安装→记限制；无充分质量/成本优势→不引入；通过后接Alpha adapter |
| **E-G1** | 2D几何需不需要Shapely | 内部2D vs Shapely | 面积/包含/接触正确；性能；打包 | 简单矩形/少量障碍可internal；有复杂多边形再选 |
| **E-IFC** | IFC交换可行性 | 仅真实授权IFC样本 | ID/属性/单位/几何 roundtrip、size/time、license | 无需求/无样本→不投入；IFC仍是边界不是truth |
| **E-R1** | Blender比现有viewer多什么 | existing three.js vs Blender headless (if permitted) | 成功/质量/时间/内存/确定性/许可 | 无高保真需求→不引入；渲染永不作为验证 |
| **E-CU** | Computer Use fallback可靠性 | legacy软件无API任务 | 成功率/操作数/时间/人类纠正/tokens/repeat | 有API→不走CU；结果非默认策略 |
| **E-M** | provider切换不破坏core | 至少2 providers on synthetic texts | extraction accuracy/hallucination/schema validity/cost/latency | 未见准确度/成本优势或无数据政策→不采购 |

**实验规则**：same inputs/scenarios/evaluators, pre-register thresholds, report failed runs, seed/time budgets, independent re-validation, record license. 只有通过E-01/Alpha合同验证 + review 才纳入；若某工具不可用→记限制并选最小依赖fallback，不把“暂时不可用”当“永远排除”。
**当前结论**：Alpha先走低依赖内部2D/枚举/validator（不是质量第一的结论，是风险/依赖最小 baseline），外部工具按上述E-S1/E-G1优先验证；不将A3-3文档当实测。

## 4. 成本/可靠性/可替换性的统一比较框架

记录每候选：结果质量（专业盲评/自动）、调用/步骤数、context大小、时延、费用、失败率、恢复/回滚、可组合性、验证成本、许可/部署/维护、替换难度。**总成本=人工修正+集成+许可+运行+冻结风险**，不是license价格/调用次数。Contract/Provider分离保证可替换。
