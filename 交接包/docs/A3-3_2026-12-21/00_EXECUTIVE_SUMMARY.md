# A3-3 Executive Summary — Design Intelligence & AI-Native Capability Research

> 2026-12-21 · **Research / architecture only** · Round `3DBUILD-20261221-03`（待发布）
> Base main: `5fb04fa6b24cd29fa59d1ebbc0d8f8484849ae67`（A3-2-T2 报告后 main）
> Sources IDs in `evidence/research-sources.json`; accessed 2026-12-21 unless noted. Research-grade, not a procurement/code approval.
> **Round 状态：`SELF_REVIEW_PASS`（研究完成、自审）；开发/主线集成 `BLOCKED_BY_HUMAN_DECISION`；真实现场/运营验证 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；未授权开发 `NOT AUTHORIZED`。**

## 一句话结论

**MAIBuild 不应成为“更会点 Blender 的按钮机器人”，也不应先自研完整 CAD/几何内核。其最稀缺、最应自有的资产是：设计语义 + 可执行设计方法/知识 + 决策-证据链 + 评价与数据治理；几何、渲染、工程仿真、BIM/IFC 应走可替换适配器。**
T2 的 89/100 只是 B1 1F 受限实验自评，证明的是“一个受控案例的工具链闭环 + 某几项工程基础”，**不是通用设计智能**。最大缺口不是再多一个 3D 引擎，而是“把专业知识/评价/商业目标转为可执行、可验证、可迭代的方法和决策”。

## 当前最重要发现

1. **当前资产的真实价值：** MBP（版本/事务/关系/来源/回滚/测试）、A3-1S 的 design semantics（program/zone/constraint/metric）和 T2 的隔离实验（25 checks、有限布局、成本、3D adapter、7-op 增量）构成了一个可用的**设计决策底座候选**；不是完整设计产品。
2. **核心缺口：** 33 项能力矩阵中 **仅实验验证7、部分具备8、缺失18**（详见F；`evidence/capability-matrix.json`）。缺失集中在设计知识/方法、商业空间智能、真实结构/环境/人因数据与专业判断、几何/参数化、IFC、施工/合规、多领域泛化与评价。
3. **知识 ≠ 文献库：** 知识需是带来源/版本/地区/适用条件/验证器/失败模式的 `DesignMethod` 与 `EvidenceRecord`，能被 Agent 执行并产生可复算证据。大师理论是启发式，不是规范；行业经验是一类证据，不是科学定律。
4. **商业空间是独立能力：** 商业定位、业态组合、顾客旅程、三线、展示/转化、运营/经济比“室内布置”更深；目前产品没有该模型。没有真实客流/交易/租金/人力数据时，Agent 只能做**假设与待验证问题**，不能报销售/回本预测。
5. **AI-native 的短路径不是复制 GUI：** 应让 Agent 提交完整设计意图（目标/约束/证据需求/预算/可接受范围），工具以结构化结果回传（指标/状态/证据/成本/版本）；用工具 API/脚本/专用算法/无头 CLI；Computer Use 只是末级兜底。
6. **评价体系必须独立：** 自评、自定 rubric、同一 Agent 自测都不足以证明设计能力。需要自动检查 + 盲测 + 专业评审 + 用户 + 运营 POE 的多层评价；rubric 必须在任务前固定；防泄漏/防过拟合。
7. **路线：** 先知识/方法与评价内核 + 小规模跨域基准；再做通用布局/Agent runtime 的 CP-SAT 对比验证；几何/IFC/高保真渲染在真实需求/预算/专业伙伴到位后再投入。**先不要 A4/大内核。**

## 对十个必须回答问题的逐条答复

1. **应掌握哪些专业知识？** 8 类知识体系：A法规/标准；B科学/工程原理；C专业标准/行业规范；D经验heuristics；E理论与美学；F软件/建模技术；G已证案例；H未验证假设；每类给不同可信度/适用/验证。领域覆盖建筑/商业/工程物理/人因/景观/设计理论/行业实践（B文档）。
2. **商业空间设计独立能力？** 商业定位→客群→业态/offer→program→journey→三线→展示/转化→运营/economics→POE。空间指标可算的部分与必须真实数据/因果验证的部分分开（D）。
3. **大师/经验/科学/模式→Agent可执行方法？** 用 `DesignMethod`（适用/不适用、输入、前置条件、步骤、输出、评价、验证、失败模式、置信度、地区/版本）和 `EvidenceRecord`；大师思想变为带适用条件的“review lens”，不变成风格模板（B/C；10个示例见 `evidence/design-methods.json`）。
4. **现有专业软件能实现什么？** Blender/Rhino/Grasshopper/Revit/Archicad/SketchUp/IFC 等分别强在几何/参数化/BIM/可视化/工程生态，但多数为桌面GUI、插件/许可/状态重、AEC数据模型与内部语义不同；我们未在本轮实测它们。官方文档/社区经验是证据但非本项目benchmark（E）。
5. **更短更AI-native路径？** 直接 intent→typed capability→structured result→validate→commit；按需调用无头外部工具；avoid mouse-step自动化。结果质量相同前提下比较 tool calls/context/latency/verifiability/recoverability，而不是只看调用次数（E）。
6. **哪些自主、哪些外调？** 自主：设计语义/意图/方法/知识/决策/评价/证据/事务/数据治理/Agent API。外调：高精度几何内核、复杂BIM/IFC、结构/环境/声学/能耗仿真、高保真渲染、商业运营数据。协同：布局求解、几何适配、建筑物理/结构预检、成本/运营验证（F/G）。
7. **当前真正具备什么、缺什么？** 主line：MBP核心/事务/测试基础 + A3-1S设计域；T2分支：统一API/compiler/25检查/有限布局/成本/3D adapter/7ops delta/rollback均仅实验；无专业知识库/商业模型/真实数据/通用几何/BIM/专业评价。见F（33行矩阵）。
8. **目标产品架构？** 不是加一层A0：提出 **Design Core（设计决策与知识核心）+ Agent Execution Runtime + Replaceable Tool Mesh**，含 `Project State/DesignIntent/DesignMethod/Evaluation/Decision/Evidence/ChangeSet` 七个核心对象；不把全领域本体/几何内核中心化（G）。
9. **怎样证明真正设计能力？** 多域任务集（12类）、16维度、4级评测（B0–B3）、自动+专业+用户+运营POE+盲测+泛化；隐藏任务、清理旧答案、冻结 rubric，自评仅诊断（H）。
10. **怎样以合理成本顺序实现？** Phase 0 审查/数据决策→Phase 1 Design Method/Evaluation/Evidence alpha→Phase 2 通用布局/Agent runtime（CP-SAT对照）→Phase 3 结构化几何/BIM/专业伙伴→Phase 4 真实项目/运营结果。几何内核/高保真渲染/全规范库后置（I）。

## 推荐的产品方向（一句话）

**将 MAIBuild 定位为「AI-native Design Decision & Evidence Platform」**：让 Agent 能解释“为何这样设计、依据什么、缺什么、何时代价/收益会变、如何验证”，并以可替换专业工具补足几何和工程深度。渲染和“生成3D”是可见的交付，不是核心护城河。

## 最关键的决策（详见J，不应全部推回Human）

- **足够证据可先建议（7条）**：以设计决策/证据为核心；不先自研B-Rep/渲染；知识必须可执行版本化；评价必须独立分层；保留B1作回归、增第二域；偏好结构化意图API；IFC是交换非truth。
- **Human商业/产品选择**：首域/次域；目标地区规范；预算（现场实测/专业评审 vs 研发）；T2哪些实验产品化；数据/供应商政策。
- **真实数据/专业签字**：现场/结构MEP/租赁/运营 KPI；结构/消防/无障碍/热舒适/采光等必须由当地专业人士按适用版本确认。
- **暂不能判**：外部工具长期API/价格/真实客户付费与责任边界；先小规模pilot/合同评估。

## 局限与证据度

- 本报告为**研究与架构建议，不是产品实现/验收**；未修改生产代码/main/数据。引用范围：官方标准/文档（A/B）、厂商宣传（C）、专业经验（C–D）；未进行工具安装、结构/环境实验、真实项目/用户研究。**未把网页/专家观点当法规**；需要地区/版本/专业复核。T2材料仅当**自评实验证据**，不夸大为通用能力。详见 `10_RESEARCH_METHOD_LIMITS_AND_SOURCES.md`。
