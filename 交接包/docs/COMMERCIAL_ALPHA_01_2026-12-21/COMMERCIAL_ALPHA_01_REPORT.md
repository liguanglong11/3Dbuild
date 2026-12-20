# MAIBuild — Commercial Design Intelligence Alpha（Round `3DBUILD-COMMERCIAL-ALPHA-01`）

> 2026-12-21 · Base Main `d9f152809dfe4984bf47635accd86930e241d9a8`（包含 A0+A1 固定交付 87edf32a）· 仅合成 AC-01/AR-01 实验；未部署、未改 Vena JSON/469 dirty/A3-2 branch/A-B/真实结构。

## 0. 状态（分别报告）

- **`SELF_REVIEW_PASS`**：本轮 alpha 实现/执行/测试/自审在**受控合成范围**完成。≥10 方法定义、6 个 ACTIVE 可执行方法、AC-01/AR-01 真实 DesignCore 调用、几何/CP-SAT/IFC 实证、111/111 自动测试。
- **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**：真实专业盲评、真实 LLM Agent 接入、真实现场/经营/POS/预算/结构/机电/规范数据未提供，相关能力 **NOT RUN / NOT_VERIFIED**。本轮没有将这些升级为通过。
- **`BLOCKED_BY_HUMAN_DECISION`**：A0+A1 验收后的下一阶段/是否继续产品化由 Human 决定。
- **`NOT_AUTHORIZED`**：生产部署、对外商业发布、付费资源、超出授权阶段。
- **诚实结论**：不是“AI 已能专业完成商业空间设计”的证明。它证明了：DesignCore 能让程序化 Agent 调用方法、得到可验证/可追溯的部分结果；**专业设计质量总体仍是 NOT_VERIFIED**。设计质量自评不能替代独立专业评审。

## 1. 交付一览（对应要求 1–12）

| 要求 | 交付/证据 | 状态 |
|---|---|---|
| 1 商业知识/方法体系 | 本文§1+`evidence/method-library.json`、A3-3知识分类引用；13维度评价见`ac01-evaluation.json` | 研究综合+方法原型 |
| 2 ≥10 structured DesignMethod | `method-library.json`：11个（6 ACTIVE +5 DRAFT；含A1已有area_range） | ✅ |
| 3 ≥5 实际可执行 tested | 6 ACTIVE: area_range_feasibility、circulation_ratio、capacity_target、cost_coverage、option_divergence、residential storage_per_occupant；均经core.runMethod实际执行/断言 | ✅ |
| 4 算法/几何实验 | Shapely AC-01完整几何分割检查；CP-SAT vs exhaustive siting；IfcOpenShell IFC4 6 spaces读写 | ✅ 实验、非产品化 |
| 5 Agent调用原型/阻塞 | 程序化 tool-client `run-alpha.mjs` 通过DesignCore 调用6方法、查询结果、迭代/rollback；**真实LLM Agent NOT RUN**（无LLM凭证/外部 Agent 接入；程序化客户端不得冒充真实Agent） | 原型执行 + 真实Agent BLOCKED |
| 6 多维评价 | 16维`ac01-evaluation.json`；硬门/风险/unknown/weights/evidence；**overall NOT_VERIFIED**，未用加权平均宣布合格 | prototype |
| 7 AC-01完整结果 | 2个程序差异方案（几何/面积/容量/成本/证据/迭代/rollback），2D HTML；未完成专业/工程全部验证 | **部分完成** |
| 8 AR-01泛化 | 2个88m²合成方案；共享3方法+住宅storage每occupant；不污染检查；住宅质量未验证 | limited generalization run |
| 9 可视化/可读交付 | 2D HTML `ac01-plans.html` + JSON+report；无3D/渲染，不把图当工程证据 | ✅ 2D |
| 10 benchmark/tests | 111/111（110旧+1新 alpha E2E test）、`tests.tap`；隐藏变体/专业盲评 NOT RUN | partial |
| 11 Core补强/限制 | `04_DESIGN_CORE_GAPS...` & 本文§6 | ✅ |
| 12 技术选型/路线 | 本文§5、§7 | ✅ |

## 2. 商业能力与知识

- 本轮的**商业空间定位/客群/业态组合/顾客旅程/多流线/展示/运营经济**不是凭空生成：使用 A3-3 的分类（法规/科学/标准/经验/理论/软件/案例/假设）和来源台账。**没有新增真实市场/运营数据**；所有 AC-01 商业定位/目标/面积/容量都是 `PROPOSED_TEST_ASSUMPTION`。 
- 已把最可计算的部分转成真正方法（面积/容量/流通比/成本覆盖/方案差异）；商业模式/顾客旅程/可见性/无障碍/疏散等只有结构化研究/ADVISORY/DRAFT 定义，不能自动验收。
- **不预测**营收、利润、转化、回本；没有 POS/客流/租金/人力数据。`cost_coverage`只是家具/软装参考价覆盖，不是工程总成本；`capacity_target`的阈值是自拟测试假设并用D-grade evidence → ASSUMPTION_BASED。

## 3. AC-01 执行结果（合成，不是施工/报审）

### 3.1 Requirements ledger / unknown
基线来自 A3-4 `alpha-e2e-tasks.json`：252m²内轮廓（gross264.96假定0.2外墙；net249.48扣0.36柱+2.16井；coordinate details）、六类原面积区间、两入口、柱/井；全部是合成假设。客户/定位/经营/预算/工程/门扇/规范都是 UNKNOWN/PROPOSED。**没有升级成真实事实。**

### 3.2 两个方案（Shapely 几何实体验证，非仅数值）
A：**Studio-led/体验课程优先** — welcome20, retail79.8, cafe48, studio47.64, BOH24, circulation30.04 m²。
B：**Retail-led/社区零售优先** — welcome22, retail90.64, cafe48, studio40.09, BOH24, circulation24.75 m²。
两者六项均在原范围，sum=249.48；`option_divergence`屏幕检测到 welcome/retail/studio/circulation四项差异>5%。**实质区别主要是程序面积/边界/流线空间量，不是家具/颜色；但没有独立的专业/商业评审确认其“专业价值”，也没有不同经营模型全链路重算** → 不宣称完全达到“两个专业策略方案”的严格标准。
`ac01-geometry.json`：Shapely2.0.7实际检查每个方案 inside/net、0 obstacle intersection、0 overlap、coverage=net、circulation connected（1 component），all zone union等于net。**没有验证** furniture collision、实际通道宽度/门洞、紧急疏散、视线/展示、结构/ MEP/采光/无障碍。

### 3.3 已运行的5类商业方法（核心 `run-alpha`；actual statuses）
|方法|A|B|
|---|---|---|
| area_range_feasibility (sum=249.48)|SUCCEEDED/PASS/FEASIBLE/SUFFICIENT|同|
| circulation_ratio (proposed 8–16%, D evidence)|ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/PROVISIONAL|同|
| capacity_target (cafe≥16, studio≥12; D)|ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/PROVISIONAL|同|
| cost_coverage (furniture ref only)|SUCCEEDED/PASS/FEASIBLE/SUFFICIENT|同|
| option_divergence (≥2 dims)|SUCCEEDED/PASS/FEASIBLE/SUFFICIENT|—|
容量供给：A cafe17/studio15；B cafe17/studio13。**低阈值/PROVISIONAL，不能当专业标准**。Cost `PASS`仅覆盖率，不能说预算通过。

### 3.4 16维评价（`ac01-evaluation.json`）
16维度已固定名称/权重/来源：权重 **PROPOSED BEFORE RUN, sum=100**；硬门=area_function、customer_flow、engineering_constraints、fire_accessibility、evidence_integrity_risk。结果：**ASSUMPTION_BASED 3项（面积、家具设备、成本）**，`evidence_integrity_risk`=PASS（仅流程追溯），其余 **NOT_VERIFIED（12项）**。**overallVerdict=NOT_VERIFIED**，因为关键未知/专业维度未验证；**没有用加权平均宣布合格**。未进行专业盲评（NOT RUN）。

### 3.5 修改/版本/回滚
AC-01 option A的capacity intent由 target16改为18：`reviseIntent`版本2→DRAFT→freeze→run→`ASSUMPTION_BASED/INFEASIBLE`（17<18）；回滚到前一 revision 后 intent v1，targets恢复16，当前新revision `revertOf`=target；旧历史保留。`alpha-run.json#ac01.iteration`。这是实际DesignCore事务/版本演练，不是只写示例。 `rollback.currentRevisionId != expectedTargetRev` and `revertOf`==target verified in test22.

## 4. AR-01有限跨领域泛化

- 同DesignCore对象/runner/roles：2个88m²合成方案，A面积：living24 mainBed14 childRoom9 flexOffice4 kitchen6 bath4 storage7 circulation20；B：21/13/12/5/5.5/4/9/18.5。
- **复用3个通用/共享方法**：area_range_feasibility、circulation_ratio、option_divergence；**执行1个住宅专用**storage_per_occupant（D→ASSUMPTION_BASED），**定义另外2个住宅专用DRAFT**（lifestyle、daylight_ventilation）——≥2已建立；lifecycle全部 ACTIVE for shared/storage, DRAFT for rest.
- 检查领域污染：AR只调用住宅domain的areas/storage；未使用cafe seats/studio capacity/cost commercial quantities/BOH flow；**没有domain schema fork**——同对象、同runner。`ar01-generalization.json`。 
- **未验证**：采光/通风/热舒适、儿童/适老/无障碍、隐私实际体验、真实用户偏好、专业住宅规范。不能称住宅产品能力成立。

## 5. G3 工具实证（实际安装并在隔离 /tmp venv 运行）
- 环境：`/tmp/a01_g3_venv`；ortools **9.15.6755**、shapely **2.0.7**、ifcopenshell **0.8.4.post1**通过pip安装（试验用，非生产/未写入repo依赖）。
- **Shapely**：对AC-01两个方案做实际多边形area/intersection/difference/union/is_valid检查，结果`ac01-geometry.json`；A/B净面积249.48，全部inside/无重叠/无障碍侵入/circulation1 connected组件。用于2D polygon运算；不是BIM/3D内核。
- **OR-Tools CP-SAT vs exhaustive**：限定子问题AC-01单一studio块找位（0.5m网格，面积32–50，避柱/井和固定占位，最大化面积）。枚举2964可行候选/最佳50m²/约70.25ms；CP-SAT同最优50m²/约16.3ms；结果`g3-solver-compare.json`。**限制**：只是单区矩形找位，不是完整多区专业布局；未接入生产DesignCore，未把CP-SAT当正式依赖。 
- **IfcOpenShell**：创建IFC4项目→site→building→storey→6 IfcSpace(name AC-01 welcome..circulation)→write→open读回6空间；`g3-ifc-experiment.json` + `g3-ifc-experiment.ifc` 1285 bytes。**只有名称/格式往返**，没有IFC几何/属性/面积/规范映射；是adapter可行性，不是BIM能力。
- **Blender/Revit/ArchiCAD**：未装/未测，不作为本轮证据；A3-3文档及其上一轮证据保留。**2D SVG为展示，非工程验证**。

## 6. Agent 使用与 Core 缺口

- 程序化客户端 `run-alpha.mjs`：通过DesignCore API，register capability→activate→create intent/plan→run method→读取outcome/evaluation/evidence→revise intent→freeze→run→rollback；满足“工具发现→调用→结果读取→修改→版本对比/回滚”的自动化路径。**它不是 LLM Agent**：真实模型、自然语言规划、context/token/成本、MCP/HTTP/Computer Use对比 `NOT RUN`（缺外部LLM凭据/环境，按规则标BLOCKED_BY_EXTERNAL_DEPENDENCY）。 
- 用后发现的真正瓶颈：① DesignCore只能手动/逐方法plan，缺少多维多方法组合与overall verdict aggregator；② Evidence/Evaluation跨方法汇总需脚本，不应直接算Overall；③ 同一run修改多个方法要多个revision, 无batch/transaction grouping；④ 缺少布局/几何方法在core的通用注册/调用层（当前Shapely/CP-SAT实验独立Python）；⑤ agent tool schema还在函数引用层，缺CLI/MCP清单。 
- 本轮仅**研究/原型评估**，未把这些全部塞入Core（避免为清单而膨胀）。建议下阶段优先级：多方法评估聚合器 + formal capability manifest/CLI；接着更真实布局solver；再扩展几何/IFC adapter。 

## 7. Benchmark、测试与最终证据

- `tests.tap`: **111 tests /111 pass/0 fail**（原A1 110 + 新 Commercial Alpha E2E 1）；`test22` 实跑`run-alpha`并断言关键outcomes/rollback；失败注入/权限/禁止仍是A1全测。 
- `alpha-run.json`: AC-01/AR-01 actual method outcomes, iteration/rollback summary; `alpha-run` history 131 revisions, 2 options etc.
- `ac01-geometry.json`, `ac01-plans.html`, `ac01-evaluation.json`, `ar01-generalization.json`, `g3-*.json`, `method-library.json`, `tests.tap`.
- **Benchmark G8 limitation**: hidden held-out variant and independent professional blind panel NOT RUN; no real user/operational data. Self-review NOT used as independent quality proof. 
- **Known failed/incomplete**: full AC-01 professional closure incomplete；only area/cost/geometry partial autos; no furniture collision, route, visibility, accessibility, structure/fire, daylight; option difference not independently validated; no real Agent; no full solver integration. No standards/legal claims. 
- **G10**：保留CP-SAT/Shapely/IFC实验结果/限制；不沿用A3-1S/A3-2成功布局；不隐藏失败/不完整，不把演示当生产。 

## 8. 下阶段建议

1. 在Human验收前，不能将本轮视为“专业设计能力已过”。若继续，下一阶段优先做：多模式/专业盲评的真实benchmark、几何/动线/visibility/无障碍等硬约束；2. 把多维多方法聚合/硬门做成 DesignCore API；3. 在真实样本上集成布局/几何/IFC；4. 接入真实 Agent 并度量 context/调用成本。全部需新 Human 授权。**本轮结束状态：SELF_REVIEW_PASS（controlled alpha implementation）+ 专业验证 NOT_VERIFIED；等待Human验收。**
