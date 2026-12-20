# A3-3 · Design Intelligence & AI-Native Capability Research — 完整报告包

> Round `3DBUILD-20261221-03` · 2026-12-21 · research only · SELF_REVIEW_PASS / development BLOCKED_BY_HUMAN_DECISION / field data BLOCKED_BY_EXTERNAL_DEPENDENCY / development NOT AUTHORIZED
>
> 本文件由 00–10 章节合并生成，方便单文件阅读；各部分原始doc与机器证据见同目录。



---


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



---


# B. Design Knowledge Taxonomy — 专业设计知识体系

> 任务：MAIBuild 应掌握哪些专业知识；如何区分知识类别、可信度、适用范围；知识与规范、经验、哲学、假设不能混用。Evidence IDs `S-xx`→`evidence/research-sources.json`。

## 1. 领域覆盖（≥8个）

1. **建筑学与空间设计**：类型学/program、功能与流线组织、形态/尺度/比例、构造与材料、场地关系、设计流程与交付标准；概念设计→方案设计→初步设计→施工图/审批是不同的证据深度，不可混称。
2. **商业空间设计（重点独立能力）**：经营定位、目标客群/流量、业态组合/品牌、顾客旅程、顾客/员工/物流三线、入口/可见性/展示/转化、灯光/材质/声/氛围、运营、面积效率/坪效/投资/回本。见03。
3. **工程科学与建筑物理**：静力学/荷载/传力/挠度/稳定；热湿/空气/通风；采光/照明/声学/能耗；结构、机电、建筑协调。分清可算初筛、必须专业软件、必须注册工程师/主管部门签字。
4. **人因/人体工学/行为**：人体尺度/活动范围/无障碍/不同人群/感知/寻路/拥挤/舒适/隐私。不能把某一人体比例体系当普遍真值；需按人群、任务、地区标准与现场测量。
5. **景观/环境/场地**：场地调查、植物/地形/水、室内外衔接、日照/气候/微环境、生态与维护；季节/长期表现，不能靠单张效果图。
6. **设计理论/大师与可执行方法**：Alexander Pattern Language、Wright/Le Corbusier/Kahn/Mies/Aalto/Ando/Zaha/Zumthor等；提炼如何理解问题、空间组织、人环境关系、材料结构、取舍与语言，而不是外观模仿；每个方法有适用条件/反例。Pattern Language只作为启发性评审视角，不是规范（S-08）。
7. **行业实践与软件使用经验**：设计师工作法、SketchUp/Blender/Rhino/Grasshopper/Revit/Archicad的API/实际工作流、社区教程、post-occupancy/evidence-based design等；区分官方功能、社区技巧、经验法则、可验证原则。
8. **扩展**：城市/空间句法（S-09）、建筑经济/施工管理、可持续/LCA、设施管理、材料生命周期、计算优化、数据隐私/责任/保险——按项目优先级纳入，不无限扩。

## 2. 八类知识（必须分开！）

| 类别 | 内容例子 | 可信度/authority | 适用/验证 | 典型错误 |
|---|---|---|---|---|
| K1 法律法规/强制性规范 | 消防、结构安全、无障碍、卫生 | 必须按司法辖区/版本/主管部门；高权威 | 专业人/主管部门确认；版本有效；不可跨区套用 | 把海外/旧版标准当全球现行法 |
| K2 科学原理/工程规律 | 力学、热湿、声学、几何/拓扑 | 高但需边界/假设；由可重复计算/实验验证 | 适用范围/单位/边界条件明确；由专业软件/实验复核 | 公式误用/把模型当精确现实 |
| K3 专业标准/行业规范 | ISO/ASHRAE/IFC/设计导则/公司标准 | A/B；取决于采用方和版本 | 列版本/地区/日期，不能自动变成法律；部分需认证 | 把标准建议当强制法；过期版 |
| K4 行业经验/实践启发式 | 陈列黄金位、入口缓冲经验、工作流tips | 中低；常 conditional | 案例/运营数据/专家评审；需A/B/POE | 经验当因果、C位当转化 |
| K5 设计理论/美学哲学 | Pattern Language、现象学、形式语言 | 启发性，不是真值 | 设计批评/用户/专业评审；适用条件/争议 | 当评分算法/把大师变模板 |
| K6 软件技术/建模技术 | bpy/Rhino/Grasshopper API、n-gon/非破坏修改、BIM参数 | 工具性、可验证 | 实际版本/环境实测、回归 | 软件功能当设计能力；忽略版本/许可 |
| K7 已验证项目案例 | 有测量的POE、真实案例数据 | 看证据等级（A–D），非普遍规律 | 来源/时间/地区/样本/方法；复制需条件 | 单个案例外推、案例法不可比 |
| K8 未验证设计假设 | 本B1的运营/面积/风格/客户判断 | 低；必须PROPOSED/UNKNOWN | 先假设后数据/实验；不得混同确认 | 伪装成HUMAN_CONFIRMED/规范 |

补充：**计算结论/模型输出**不是单独知识类；它是方法/工具作用于输入与假设的可复算结果，必须带输入版本、工具版本、假设、数值精度与适用条件。**现行项目事实**来自实测/甲方/规范；**设计偏好**来自用户；**经营结果**来自实际运营证据，不可相互替代。

## 3. 每条知识的最小记录（研究建议）

`KnowledgeRecord`: id, category(K1–K8), title, statement, source titles/URLs/DOI, publisher, date/version, accessed, jurisdiction, language, applicability/inapplicability, evidenceGrade(A–D), confidence, conflicts/controversies, verifier/reviewer, version, reviewDate/expiry, relatedMethods, license/copyright, checksum/quote locator. **AI生成的总结不得自动成为新知识**；须人工/工具审查，区分claim与source evidence。

**证据等级定义（本报告采用）**：A=现行法规/标准/官方规范（仍context-specific）；B=官方技术文档/学术/行业机构（需本机实测）；C=厂商宣传/专业二手/案例；D=个人经验/假设/未验证。来源日期/版本必须记录；A3-3访问日2026-12-21；标准如ISO 7730:2025、ASHRAE 55-2023/加编、NFPA101、ISO21542:2024、EN17037:2025、IFC4.3.2.0/ISO16739-1:2024作为版本/地区敏感的示例（S-01..S-07），不能由本报告直接判合规。

## 4. 设计理论与大师的方法价值（研究结论）

- **Alexander**：模式语言把“环境中反复发生的问题—情境—解法”变为语言；可迁移的是**context→problem→solution tensions + 模式组合**，不是固定建筑样式。对Agent的意义：提供“评审问题/假设生成”方法（DM-08）；不提供法规/数值真值。
- **Wright**：场地/环境/材料与空间连续性（草原住宅等）；可迁移为场地驱动+材料/光线整合；不可机械到处套用。
- **Le Corbusier**：模度/比例/标准化与住宅machine-for-living；可迁移为尺度系统/标准化研究；人体比例不是普适标准。
- **Kahn**：结构/服务空间与被服务空间/光和材料；可迁移为结构逻辑与服务空间整合；需结构专业验证。
- **Mies**：通用空间/构造细部/少即是多；可迁移为灵活性+建造精度；不可作为“空白通用空间”预言所有活动。
- **Aalto**：人本尺度/光/自然材料/地形；可迁移为体验/health/context；不是纯审美标签。
- **Ando**：几何/混凝土/光/自然边界；可迁移为空间序列与光；不把风格当普适。
- **Zaha**：参数化/流体/大型工程与数字制造；可迁移为参数化探索与性能整合；成本/施工需专业团队，不适合作为全项目默认。
- **Zumthor**：材料/氛围/身体/记忆；可迁移为材料-体验-场所的评审；不量化成客观合规。

**结论：**大师方法以“设计启发/解释视角/权衡策略”入库（K5），必须写明**适用与不适用**；不能直接参与规范/安全评估；不能生成单一风格模板。每个方法至少附1–2个真实建成/研究案例（K7）与争议/限制。

## 5. 尚待研究

- 中文/中国地区标准（GB/消防/无障碍/绿建等）需本地专业人士和正式文本；本报告未系统审阅。
- 设计知识如何与LLM retrieval/interpretation结合、避免“引用幻觉”；需要知识评测集、专家标注、confidence calibration。
- 商业/人因/工程等不同领域的精确阈值需要地区/行业/对象特定研究；本报告只给方法与证据流程。



---


# C. Executable Design Methods — 从知识到可执行能力

> 目的：不是静态资料库，而是给 Agent 可发现、可调用、可检查、可版本化、可追责的方法。10个结构化方法见 `evidence/design-methods.json`；每个含适用/不适用、输入/前置条件/步骤/约束/输出/评价/验证/失败模式/可信度/版本/地区。**研发建议，不是已实现产品。**

## 1. DesignMethod 最小结构（建议正式schema）

```json
{
  "id":"DM-01","name":"...","version":"1.0","domain":"...",
  "purpose":"...", "sourceRefs":["S-xx"], "evidenceGrade":"A|B|C|D",
  "applicability":"...", "nonApplicability":"...",
  "inputs":[{"name":"...","unit":"m|m²|count|...","source":"measured|brief|field|derived","required":true}],
  "preconditions":["..."], "steps":[{"id":"...","operation":"...","tool":"...","explain":"..."}],
  "constraints":["..."], "outputs":[{"name":"...","schema":"..."}],
  "evaluation":["..."], "verification":["independent recompute|expert review|site data|..."],
  "failureModes":["..."], "confidence":"high|medium|low + why",
  "region":"global|CN|US|EU|project-specific", "validFrom":"...", "reviewBy":"...",
  "commissioning":"who may sign off", "allowedAutoUse":true,
  "provenance":"author/reviewer/change history"
}
```
**运行机制**：Method 是**可执行元数据+验证器契约**，并非一段Prompt；Agent Plan选择method→工具按schema执行→EvaluationRecord带evidence→DecisionRecord选/弃。每个method必须能：
- 检查输入是否齐全/单位/地区/版本；缺失→`NOT_VERIFIED`或`BLOCKED_PENDING_DATA`，不得补造；
- 输出中间值与公式/输入版本；独立工具复算；差异记录；
- 对确认/假设/专业结论区分；定义失败模式与“非适用范围”；
- 由独立 reviewer/版本化评测验证，不仅由生成答案的同一Agent评。

**证据/可信度不是method的一个模糊标签**：source evidence grade、confidence（证据 strength）、applicability、review status分列。需要领域专家 & 真实数据；失效/过期标记。

## 2. 10个研究示例（摘要；完整字段见JSON）

| ID | 方法 | 可执行要点 | 硬边界 |
|---|---|---|---|
| DM-01 | Program area/capacity feasibility screen | 输入area[min,max]/count规则；算feasibility、area slack、candidate；隐藏/显式status | 假设门槛不当正式必需；容量计数规则明确 |
| DM-02 | Primary circulation/door clearance | Entrance→每个主功能路线；passage和door分开；栅格/图模型；0.9m<1.2→NOT_VERIFIED | 门位/门扇未知不猜；不是法规 |
| DM-03 | Customer journey/service blueprint | arrive→orient→explore→engage→transact→exit；前台/后台/服务touchpoints；hypotheses | 无真实数据只作假设；不能报转化预测 |
| DM-04 | Daylight/thermal comfort pre-screening | 数据完整性→orientation/window pre-screen→validated simulation→specialist | 标准必须地区/版本；无数据不判合规 |
| DM-05 | Accessibility/universal design screen | 选适用ISO/ADA/GB版本→路径/门/使用force→issue list | 一个标准非全球；不得自动认证 |
| DM-06 | Occupant load/egress pre-check | 用途分类→occupant load/exit width/travel distance→licensed review | 仅筛查；由当地注册专业人员签认 |
| DM-07 | Option comparison with constraint hierarchy | Hard constraints→Pareto/dominance→weights/sensitivity→decision record | 权重主观/须owner；不掩UNKNOWN |
| DM-08 | Pattern-language design review | 按context选pattern→可验证问题→evidence/tradeoffs→qual review | 启发式，不是规范；不风格模仿 |
| DM-09 | Post-occupancy evaluation (POE) | baseline/hypothesis→operational indicators→before/after/control→effect/CIs→decision | 需运营数据/伦理；不能从设计模型推因果 |
| DM-10 | Quantity/cost traceability register | state count/area→source rate grade/date→unpriced/subtotal→budget UNKNOWN | 家具软装≠工程预算；不编费率 |

## 3. 方法样例：商业空间顾客动线（DM-02+DM-03组合，研究级）

**适用**：已测入口/门/通道/主功能/目标节点；**不适用**：没有真实客流数据却要求预测转化。
**输入**：入口/门洞净宽/门位与开合状态；space geometry; zones/program; 目标节点（体验/陈列/收银/服务）；期望最小净宽（来源/地区）；已确认的运营限制；**客流数据为optional，真实required用于预测**。
**步骤**：
1. 区分confirmed/proposed；门位未知标NOT_VERIFIED；不要用 viewer heuristic当实测。
2. Build graph/raster：entrances→primary access programs→service/transaction nodes；记录几何/障碍/宽度。
3. Compute reachability, bottleneck widths, route length, visibility (if geometry/eye points available; space syntax/visibility graph research - S-09)。
4. 标记交叉/瓶颈/无通路；考虑顾客/员工/物流三线（如果人员/服务计划缺→UNKNOWN）。
5. 生成候选动线/布局策略；比较visibility/detour/等待区/展示面；解释取舍。
6. 结合运营目标评估（若经营数据缺只列hypotheses）；需要POE/客流实验验证（DM-09）。
**输出**：route map、per-route PASS/FAIL/NOT_VERIFIED、bottleneck/visibility metrics、hypotheses/data needs。
**验证**：独立重新计算；现场测量/观察；专业安全评审；A/B/POE。
**失败模式**：门位假设当真实；用0.9m门报1.2m PASS；用几何可达推转化；忽略无障碍/员工流。
**置信度**：几何路线=medium（依赖数据）；商业转化=low/unknown until data。

## 4. 验证 / 可信度治理

- **知识maturity**：Draft→Reviewed by domain expert→Pilot validated→Validated within scope→Deprecated。每个状态有reviewer/date/refs；不能以Git提交代替专家审。
- **Conflict**：多条来源冲突→不选边，列版本/地区/条件；发布**conflict record**；必须选择时由专业/Human。
- **Region/version**：法规/standard必须记录jurisdiction+edition；检测过期/修订。
- **Evaluation**：方法需在至少1个受控样本与1个不同context复现，记录失败率/局限；来自某方法的结论必须绑定输入/工具版本。
- **数据保护**：商业运营数据、客户PII需授权/脱敏；知识来源版权不可整本抄。
- **未验证清单**：这些方法未经A3-3产品化/实测；只作为下一阶段候选。不能声称“10方法都已验证”。



---


# D. Commercial Space Intelligence — 商业空间专业能力模型

> 建议把“商业空间”作为独立核心能力，而非室内陈设的附属。以下为研究级框架/假设；所有商业结论需真实运营数据验证，不能从效果图或空间几何预测营业额。来源S-09/S-10等；实践框架为综合，非某单一标准。

## 1. 能力模型（从经营到空间）

```
经营目标/定位
  → 目标客群与需求假设 → Offer/业态组合
  → 顾客旅程/触点 → 空间program/面积/邻接
  → 顾客流/员工流/物流 → 陈列/可见性/服务/收银/等候
  → 体验（光/材/声/导视）
  → 容量/运营（排班/补货/清洁/翻台/排队）
  → 投资/OPEX/收入假设 → 实测与POE反馈
```
每步输出对象（建议）：BusinessContext/定位假设；TargetSegment；OfferMix；JourneyStage/Touchpoint；SpaceProgram；Flow；Display/Service; ExperienceIntent; CapacityModel; UnitEconomicsHypotheses; DataNeed; TestPlan。

## 2. 定位、业态与价值主张

- 输入：场地（客流/可见性/面积/层高/限重等）、品牌、目标客群、竞品/园区其他建筑、营业模式、租约/运营约束。
- 方法：定位陈述（Who/What/why/differentiator）；顾客任务/需求job-to-be-done；业态组合（锚点/流量/利润/体验角色）；互补/冲突/共享后台；品类/价格带/时段；空间配比与邻接。
- 输出：**可检验的商业假设**：e.g. “入口体验能提高进店停留”只是假设；确认需观察/AB试验。不得把“亲子/文创”写为真实经营事实（A3-2中均为PROPOSED/UNKNOWN）。

## 3. 顾客旅程与体验节点

- 阶段：发现/到达→第一印象/入口→orient/导视→探索/体验→互动/试用→购买/结账→离开/复访。
- 触点：立面/门头/橱窗/入口地面/陈列、试坐/试用、服务台、收银、包装、洗手间/等候。
- 空间可影响：可见性、可达性、停留潜力、排队/服务路径、座位/展示面、氛围；**实际情绪/转化需用户研究**（访谈/观察/眼动/CRM/POS），不可凭模型自评。
- 三线：顾客线（浏览/体验/购买）、员工线（接待/备餐/服务/清洁）、物流线（配送/储存/垃圾）。尽量不交叉；服务通道尺寸、储存/后场、收货时间需要运营数据。
- 可用自动化：路由/视线/可见面积/排队长度估算（需数据）；不可自动：真实顾客偏好/心理/付费意愿。

## 4. 转化与展示（不要伪因果）

- 可观察/可算代理指标：入口可见面积、主要路线经过率、展示frontage米数、座位数、陈列面、触达节点的路径长度、可见标志、排队面积。
- 真实结果指标：footfall（进店人数/门前通过）、capture rate、dwell time、conversion、average basket、repeat rate、review/satisfaction、seat turnover、labor productivity、sales per m²、gross margin、rent ratio、payback。
- 这些**不是**空间设计的直接函数；因果受价格、产品、服务、品牌、季节、竞品、人流等影响。要用对照/前后/CUSUM/ interrupted time-series or A/B (ethical/legal) and report uncertainty.
- **不能声称**“增加一面展示柜会提高x%销售”；可提出hypothesis, measure.

## 5. 空间/运营指标（两套账）

| 类别 | 可由设计几何/规则算（需数据齐全） | 需要运营/财务/用户真实数据 |
|---|---|---|
| 面积/volume | 可用面积、program配比、frontage、座位/工位、库房、动线长度、可见区 | 坪效、单位面积收入、租售比 |
| 容量 | 估算座位/工位、门/通道容量、evac precheck | 翻台率、等候/放弃率、峰值实际流量、人员排班 |
| 体验 | 光/材/声/温舒适指标（需模拟/现场）、可达性、无障碍预检 | 满意度、NPS/复访、情绪/注意力、停留/转化 |
| 成本 | 家具/软装参考量价、面积/数量 | 真实报价、人工/材料/机电/税/运营OPEX、回本 |
| 风险 | 冲突/无解/不确定清单 | 真实营业额、租约/许可、实际投诉、合规审计 |

## 6. 商业适配分析框架（可执行）

1. **Frame**：写明business model、目标客群、时段、offer、预算/租期、可调整变量；事实/假设/未知分开。
2. **Fit screen**（研究/定性）：品牌/主题一致性、客群可达、业态互补、动线/可见性、空间物理可行性、投资/运营可行性。每项给证据/假设等级。
3. **Program test**：面积/容量/邻接/三线 precheck（DM-01/02）→产出候选与约束。
4. **Experience test**：journey touchpoints/visual/accessibility/ambient pre-screening；专业/用户审查。
5. **Economics hypotheses**：仅公式框架（sales=traffic×conversion×basket等）和data needed；无数据→UNKNOWN。不要给未经验证的ROI.
6. **Validation plan**：pre-register hypotheses/metrics；现场观察/POS/传感器/访谈/对照；POE（DM-09）；决定继续/调整/停止。
7. **Decision record**：保留rejected alternatives、风险、knowledge gaps、owner。

## 7. B1 1F 假设性小例（非经营预测）

- A3-2/T2 结果只说明：A/B候选在空间/容量/成本上different；A的体验位于后厅，入口→experience跨未知内部门 NV；B轻食/零售在后厅，跨门NV；两案都有未测门位/0.9m规则问题。**哪一个经营更好 = UNKNOWN**。
- Hypotheses：
  - H1：入口处可见体验/轻食展示可能影响首次到访选择（需访客观察/停留）。
  - H2：员工补货/清洁若穿顾客路线会增加交叉；需员工动线/排班/客户流量。
  - H3：面积配比→座位/frontage→收入只是假设；需POS/翻台/conversion。
- Missing data：定位/目标客群/品牌、visitor count/客流、停留/转化/客单、租金/人力/水电、设备/后场、许可/租约、真实现场尺寸。**在数据前读“商业适配得分”只能当pre-screen not forecast.**

## 8. 边界/诚实声明

- 现有实践框架（journey/service blueprint、POE、space syntax等）来自服务设计/环境行为/评估研究，证据强度和可迁移性不同；本报告未进行商业用户研究。
- 不能用“美观/热度/常见做法”作为经营结果；不能把相关性当因果。预算/收入预测必须留Human/Finance/专业；数据需要授权/匿名化/隐私合规。
- 结论：商业空间智能是**假设-方法-数据-试验**闭环，不是“给几个商业风格模板”。



---


# E. Competitor and Tool Capability Research

> 研究原则：学习可达到的结果，不复制传统GUI流程；区分官方能力/厂商宣传/社区经验/本项目实测。**本轮未安装/未实测任何外部软件**（A3-2-T1本地探测也显示 Blender/Shapely/OR-Tools/IfcOpenShell/trimesh/ezdxf/numpy 均不在环境；S-24）。官方文档≠本机可用性；厂商博文≠独立验证。来源见 `evidence/research-sources.json`。

## 1. 主要软件/生态（概括）

| 系统 | 能实现的专业结果 | 核心/API/自动化 | 主要边界 / Agent限制 | 许可/部署注意 | 对MAIBuild的可借/不借 |
|---|---|---|---|---|---|
| **Blender** | 通用3D建模/矢量曲线/几何节点/修改器/渲染/动画/脚本 | Python `bpy`、`--background`、as Python module、Geometry Nodes；大社区/插件 | GUI中心；场景状态大；bpy进程重/易变；建模质量看操作者；不是BIM/规范数据库；headless易集成但需worker；API/版本依赖 | GPL-3.0-or-later；若链接/打包bpy有分发义务；外置worker仍需法务确认（S-12/13/14） | 借：无头复杂几何/渲染、Geometry Nodes/参数化研究。不要：把Blender当产品核心状态/内部truth，不把其当BIM |
| **SketchUp** | 快速体量/室内概念/常用建筑建模 | Ruby API、组件/动态组件、Extension Warehouse；桌面/Web生态 | 桌面/许可；自动化/尺度精确靠插件；BIM/工程分析弱；社区资产多但质量参差 | 商业订阅/许可；插件各自license | 借：快速概念/易用组件库与Ruby扩展模式；不把free web当企业API |
| **Rhino + Grasshopper** | NURBS/B-Rep精确建模、参数化/算法设计、Grasshopper复杂脚本生态 | RhinoCommon/.NET、Python、Grasshopper组件/插件、Rhino.Compute/headless可研究 | Rhino商业license；Grasshopper是视觉数据流图，Agent直接生成/理解图成本高；模型依赖插件；不自动有BIM语义 | 商业许可+插件条款；需组织部署 | 借：参数化设计/精确几何/算法生态；不照搬节点图UI给Agent；可作为外部几何适配候选 |
| **Revit** | BIM构件/族/参数/文档/协同/工程量/机电/施工图 | Revit API(.NET)、Dynamo、APS/Forge等 | 重、专有格式/授权；API版本/许可复杂；需BIM成熟流程；不是轻量AI环境；数据提取二次开发；不能当通用互联网服务 | Autodesk商业订阅/云；开发条款 | 借：BIM语义/族/参数/工程交付；不要内部truth=RVT/IFC；优先交换/适配；当前无BIM数据 |
| **ArchiCAD** | BIM建筑/文档/IFC开放协作（Graphisoft） | GDL/API(C++、Python等)；BIMcloud/teamwork；IFC支持 | 商业；学习/插件/版本；BIM数据在模型；自动化需API；本报告未验证具体API/价格 | 商业 | 借：开放BIM/IFC协同思路；不要过早绑定 |
| **IfcOpenShell** | IFC读写、对象/属性/几何/2D图纸等（开放IFC工具链） | Python/TS/C++；大量高层API；Bonsai | 未实测本机/版本/性能；IFC版本/几何质量；非内部语义模型；接口大/学习成本 | LGPL-3.0（前轮核实）；需法务 | 未来IFC I/O/几何适配首选候选（需spike）；不把IFC变唯一内部状态 |
| **OpenCASCADE (OCCT)** | 精确B-Rep/NURBS/布尔/STEP等工业CAD内核 | C++及bindings；大API；精确几何 | 重、学习曲线；无建筑语义；未实测性能/部署 | LGPL-2.1+exception；合规审查 | 当需精确B-Rep/制造级几何再评估；不是首个缺口的解法 |
| **Manifold** | 稳健三角网格布尔/变换 | JS/WASM、Python、C++；API窄；mesh | 无B-Rep、无建筑语义；mesh精度/拓扑边界；未实测 | Apache-2.0 | 若需快速网格布尔，作可替换内核候选；不要先引入 |
| **OR-Tools CP-SAT** | 约束/整数/组合优化（离散），可求可行/最优/证明不可行 | Python/C++/Java/.NET/Go；文档有建模/求解器api；确定性（设seed/参数） | 只解决形式化的数学问题；如何编码空间/视觉/体验是产品责任；连续/几何/非线性需其他方法；本地未装未测 | Apache-2.0（需核实版本） | **下一步隔离实验候选**：布局/面积/容量/邻接；既不是产品核心身份，也不是唯一选项 |
| **three.js** | 浏览器3D渲染/现有Viewer | JS API/WebGL；现成viewer/离线HTML | 渲染不等于正确性/测量；无工程语义；视觉测试成本；现有viewer不是通用API | MIT | 保持view层，不重写；将渲染结果与state/checks绑定 |
| **AI/site planning**（Autodesk Forma, TestFit, Finch3D, Snaptrude） | 厂商声称：site automation多种方案/可行性、adaptive plan生成、chat→program/massing/BIM/drawings等（S-20..23） | 云端GUI/SaaS；部分API/AI chat；自动生成平面/site/指标（以官方为准） | 厂商宣传/定价/地区/数据层/输出质量未独立测；多为特定地产类型；不是通用建筑知识；模型/数据可锁定；无法拿其厂商benchmark直接比MAIBuild | 商业SaaS，条款/隐私；未知 | 值得做短scale UX竞品pilot：看他们用一次意图/参数→多少候选；不照抄界面或直接依赖其AI作为truth |

## 2. 传统工作流 vs 真正需要的操作（每能力）

**几何建模**
- 传统：打开软件→选择工具→手绘/挤出/布尔/调材质；几十–数百次界面操作。
- 真正需要：给Agent带unit/CRS/constraints的**参数化几何意图**/可验证mesh或B-Rep结果；质量指标（体积/闭合/manifold/面积/层高/碰撞）。
- 最短：external kernel API/script批量生成（若已有）、参数化+程序化算法；一次提交 intent+constraints+output schema。**保留人工**：审美/异常/许可检查。
- 自研：仅当工具接口不满足、许可/成本或需要新语义。B1阶段自研2D谓词/几何 checks足够；不要自研B-Rep。

**参数化设计**
- 传统：Grasshopper node graph/Dynamo/族参数；人拖滑条调。
- 真正需要：变量+目标+约束+版本/敏感度；Agent可用solver/枚举提出候选、解释tradeoff；无需把整个节点图当上下文。
- 最短：定义参数化参数模型（参数/依赖）→ solver/optimizer（CP-SAT/MILP/采样）→生成/验证几何；human影响权重。Rhino/Grasshopper作外部adapter。

**BIM/文档**
- 传统：Revit/Archicad建模→视图/明细表/图纸→协同/审阅。
- 真正需要：一套可交换BIM entity/关系和来源；增量同步/ID；IFC作为开放交换；文档/工程量从同一truth导出。
- 最短：内部领域模型→IFC adapter→外部BIM；不重造全部BIM UI。**保留人工**：专业责任/构造/法规/签章。

**渲染**
- 传统：布光照/相机/材质/后期—美术反复。
- 真正需要：可靠、可重现、与state/检查一致的见视；可选高保真渲染用于评审，不作为验证。
- 最短：现有three.js（2D/3D state preview）→按需Blender headless渲染worker；固定相机/seed，缓存；don't let image审美决定correctness.

**结构/环境仿真**
- 传统：专业软件/工程师导入模型、设规范/边界，计算与审图。
- 真正需要：数据完整性/边界/方法版本/结果可追溯，signoff chain；Agent不能当工程师。
- 最短：spike一个外部solver adapter（如IFC→分析模型/结构或能耗）用于可行性筛查；只返回clearly scoped results; 专业复核。不建议自研FEM/CFD。

## 3. AI-Native 对标评价（定性，非 bench）

> 不以“调用次数少”单独胜利；相同结果质量+更低总成本/时延/风险为准。以下为provisional ranking：●强/◐中/○弱/?未测。

| 候选/路径（概念） | 结果能力 | Agent操作路径 | API/自动化 | 上下文/成本 | 可验证/可复现 | 可组合 | 许可/维护风险 | 当前建议 |
|---|---|---|---|---|---|---|---|---|
| 结构化Design Core + 外部工具（本报告建议） | ●（分工具） | ● intent→skills | ● typed API/MCP later | ● 按需仅传metrics | ● evidence/version | ● | 中：适配器多 | **首选方向，需做adapter prototypes** |
| 直接GUI Computer Use（Blender/SketchUp） | ● potential | ○ 多个坐标/点击 | ○ screen actions | ○ 截图/tokens | ○ 不稳定 | ○ | 中/高（许可） | 只fallback，不作默认（用户原则） |
| Blender headless python | ●几何/渲染 | ● script bulk | ● bpy/background | ◐ | ◐（输出需验证） | ◐ | 高:GPL/版本 | 外部worker候选（后续spike） |
| Rhino/Grasshopper | ●精确/参数化 | ◐ Gh图复杂 | ● RhinoCommon/host | ◐ | ◐ | ● | 商业+插件 | 后有精确几何/参数化需求时试点 |
| Revit/ArchiCAD BIM | ●BIM/文档 | ◐ API重 | ◐ | ○ | ● model但依赖 | ◐ | 商业+锁 | 只在BIM交付客户/数据时适配；不早绑 |
| OR-Tools CP-SAT | ◐仅约束求解 | ● math model | ● | ●只传约束/结果 | ● | ● | 低(Apache) | 先做隔离benchmark，不作产品本体 |
| Vendor AI tools (Forma/TestFit/Finch/Snaptrude) | ?–●（宣传） | ● chat/param | ? API/export | ? | ? | ? | 商业/锁/未测 | 做竞品pilot/UX对照；不能拿marketing当ground truth |

**结论**：没有“一个软件解决全部”；MAIBuild最值得做的是**设计意图→专业能力网关→证据/评价**，后端工具可换。AI-native goal: 让Agent一次提交完整意图+约束+可接受标准，工具返回结构化候选/证据；相比逐UI操作减少不必要的上下文/步骤，但保留专业审查/安全/数据验证。**不能因为现有工具开源/已装就用；也不能因为没方便API就忽略**——按实际结果、成本、许可和维护评估。

## 4. 外部工具/技术生态候选（无默认选择）

- 几何内核/网格：Manifold, OCCT, Blender Geometry；适合不同精度/任务。
- 参数化：Grasshopper, Dynamo, Geometry Nodes,自研参数模型；先做小接口验证。
- 布局/优化：CP-SAT；其他MILP/启发式/模拟退火等需小bench；不是CP-SAT唯一。
- BIM/IFC：IfcOpenShell/web-ifc/Revit/ArchiCAD adapter；IFC4.3/ISO16739-1:2024（S-01/02）。
- 结构/环境/声学/客流：专业外部软件/顾问；本报告不选具体品牌；需license/验证。
- 渲染：现有three.js→后续Blender worker或其他offline。
- 资产/材料：本仓库 asset_registry/furnish_rules为初始参考（无日期）；未来需EPD/供应商/价格治理。
- Agent协议：MCP/CLI/JSON schema/typed function call，等设计操作语义稳定后再标准；不要先把空壳协议化。

## 5. 许可证/采购风险速记（需律师复核）

- Blender GPL-3.0-or-later（S-14）；IfcOpenShell LGPL-3.0；OCCT LGPL-2.1+exception；Manifold Apache-2.0；OR-Tools Apache-2.0（需核实版本/发行）；three.js MIT；Rhino/Revit/ArchiCAD/SketchUp商业许可。**本报告非法律意见**；链接/分发/打包方式、云SaaS条款都可能不同，必须做法律/采购审查（J D-17）。
- 数据互操作：外部格式不要直接变内部truth；应有MBP provenance/ID/单位/CRS映射和round-trip测试。
- 版本/维护：开源活跃≠可长期维护/性能合格；vendor API/价格变更风险需contract/pilot。

## 6. 最短路径试验建议（未授权开发，仅研究建议）

1. **Benchmark-0**：用同一B1式小任务，比较“手工GUI Computer Use”“Blender headless worker”“我们的结构化 solver+检查”的end-to-end operations/context/latency/quality（需新沙盒/许可）。只作研究，不进主线。
2. **Layout solver A/B**：CP-SAT vs 自研有限枚举 on 14 assignments & harder case；测量 feasibility/time/解释/证明；只隔离。
3. **BIM adapter spike**：真实IFC样例的import/ID/units/geometry round trip；不要从空数据开始造IFC。
4. **Vendor PoC**：用 Autodesk Forma/TestFit/Finch等做2–3个用例的短期 UX/outcome 评估（许可/数据允许时）。记录输出质量/人工重做/数据lockin，不直接把其商业KPI当benchmark。
5. **度量**：结果质量（专业评审）+总成本/步骤/上下文+失败恢复。不要用“工具调用次数少”单独证明胜利。



---


# F. MAIBuild Capability Gap Matrix

> 33项，主要状态三类（请求的四状态亦通过 alsoNeeds 标记为 external/data/professional）。状态只根据主line与A3-2-T2隔离实验结果；不把T2自评89当通用能力。Evidence JSON: evidence/capability-matrix.json。

**汇总**：33项；部分具备 8 / 仅实验验证 7 / 缺失 18。另有 13 项标 alsoNeeds（外部工具/真实数据/专业确认）。

| ID | 能力 | 主状态 | 证据（关键） | 当前缺口 | 影响 | 优先级 | 所有权 |
|---|---|---|---|---|---|---|---|
| C01 | 需求理解 | **部分具备** | A3-2 requirements 61项 (HUMAN6/SOURCE2/PROPOSED17/UNKNOWN36); T2从冻结brief手工结构化request；change-request.mjs只识别experience工位+2一个模式 | 无通用需求澄清/冲突消解/优先级访谈；自然语言到结构化仅有1个确定性模式；无要求版本与商业目标链接 | 高 | P0 | MAIBuild核心 |
| C02 | 建筑和空间语义 | **部分具备** | A3-1S design_meta/program/zone/constraint/metric; MBP spaces/openings; T2 25 checks use space rectangles | 仅轴对齐矩形、5标准功能、无墙厚/柱/楼板/房间拓扑/空间类型；A3-1S设计schema不是通用建筑本体 | 高 | P0 | MAIBuild核心（外部几何可配合） |
| C03 | 商业空间规划 | **缺失** | A3-3只有research proposal；A3-2商业需求仍UNKNOWN/PROPOSED；T2 B1 brief仅测试假设 | 无定位/业态组合/目标客群/顾客旅程/商业适配模型，不能判断“适合经营什么” | 高 | P1 | MAIBuild核心（商业知识）+外部运营数据 |
| C04 | 设计知识和方法 | **缺失** | 产品内只有代码规则/25 checks；没有DesignMethod/知识分类/适用条件/证据等级/版本 | 无结构化专业知识库，不能把大师思想/行业经验变成可执行方法；没有失效/地区/来源 | 很高 | P0 | MAIBuild核心 |
| C05 | 设计策略生成 | **仅实验验证** | T2 solver only enumerates program↔space assignments and weighted objective for B1; 3 feasible,2 chosen | 没有多策略生成（体验/经营/成本/可持续目标冲突）、没有设计论证/取舍解释，只有面积目标最大化 | 高 | P1 | MAIBuild核心（求解器可外部） |
| C06 | 空间布局 | **仅实验验证** | T2 14 assignments→11 rejected with reasons→3 feasible→A/B; 34 furniture each; 25checks A11/0/2/11/1 B10/0/3/11/1 | 仅B1矩形、同深度x向切分、固定kits/容量最低值；不能任意多边形/多楼层/多房间/朝向；CP-SAT未实际比较 | 高 | P1 | 协同：MAIBuild约束/评价核心 +外部CP-SAT候选 |
| C07 | 几何建模 | **缺失** | MBP支持rect/polygon geometry fields但无实体建模/Solid ops；T2/A3-1S不改墙/门；现有Viewer用旧规格mesh | 不能创建/编辑墙、楼板、开洞、楼梯、曲面、精确构件；没有B-Rep/布尔/网格模型 | 很高 | P2 | 外部可替换几何内核 + MAIBuild语义适配 |
| C08 | 参数化建模 | **缺失** | T2 zones are rectangles; system uses fixed numeric coordinates; no constraint graph/parametric families | 无参数族、关联约束、变体生成和几何/参数联动；无法用“宽+2m”传播到家具/净宽/成本 | 中高 | P2 | MAIBuild核心（参数模型）+外部几何/求解 |
| C09 | 结构和工程分析 | **缺失**<br>also: 需要外部工具/需要真实项目数据/需要专业人员确认 | A3-2 site gaps: no wall/slab/column/beam/结构; T2仅几何检查;无MEP | 不能判断承重/荷载/挠度/结构可行性；没有结构工程师复核 | 极高 | P2 | 需要外部工具+专业人员确认 |
| C10 | 建筑物理（热湿/采光/声/能耗/通风） | **缺失**<br>also: 需要外部工具/需要真实项目数据/需要专业人员确认 | 无 location/orientation/window/thermal 数据；T1/A3 inventory仅旧规格照片推定；无模拟器融合 | 无法评估热舒适/自然采光/声学/能耗/通风；不能以经验代替模拟 | 高 | P2 | 外部专业模拟工具 + MAIBuild证据衔接 |
| C11 | 人因与人体工程学 | **缺失**<br>also: 需要专业人员确认 | T2 capacity counting只用椅子权重等/入口1m；无人口/人体尺度/无障碍模型 | 不能评价儿童/轮椅/老年人/乘员舒适/可达/人体尺度；不能宣称universal design | 高 | P1 | MAIBuild核心（人体工学规则）+专业人员 |
| C12 | 客流与空间行为 | **缺失**<br>also: 需要真实项目数据/需要外部工具 | 无真实客流量/停留/转化；T2仅栅格路线/间隙门洞 | 不能预测实际客流/拥堵/转化；不能把几何可达当行为预测 | 高 | P1 | 外部数据/仿真 + MAIBuild方法 |
| C13 | 家具和设备布置 | **仅实验验证** | T2 fixed家具kits：experience4桌8椅,lightfood3桌12座,retail 2展示柜+3书架,welcome2长椅；capacity met | 设备清单缺失；无自动选型/品牌/型号/参数；固定排版不是优化；无实际安装/检修/服务净距 | 中高 | P1 | MAIBuild核心（约束/评价）+外部资产库 |
| C14 | 材料和构造 | **缺失**<br>also: 需要专业人员确认/需要真实项目数据 | T2 attr only颜色; no material spec/厚度/拼接/节点/防火等级 | 不能构建可实施构造/材料性能/耐久/维护/碳排；不能做施工图 | 高 | P2 | 外部BIM/建材数据 + MAIBuild知识/证据 |
| C15 | 2D/3D可视化 | **仅实验验证** | T2 main报告不含3D但branch existing three.js HTML 6.4MB×3+HUD/zone; 2D SVG; revision synced; no browser pixel test | 没有高保真渲染/实时协同/自动截图/视口/材质/照明；3D由legacy legacy spec转换而非一般场景；viewer不是设计真值 | 中高 | P1 | 外部渲染/现有Viewer，MAIBuild语义/证据 |
| C16 | BIM / IFC | **缺失**<br>also: 需要外部工具/需要真实项目数据 | MBP proprietary JSON schema; no IFC import/export; A3-1S has no IFC; 0 walls/structure | 不能与BIM/行业ISV交换；没有构件级BIM data，IFC映射缺语义 | 中高 | P3 | 外部IfcOpenShell/web-ifc适配；IFC只是交换边界 |
| C17 | 数量和成本 | **仅实验验证** | T2 cost from state counts×asset_registry reference price; 5types, unpriced0; A/B23000–58000,A-v2 23600–59600 CNY; budget UNKNOWN | 仅家具/软装参考，不含施工人工/材料/机电/税费/运输/设备；价表日期未知、无供应商报价；不能做真实预算 | 高 | P1 | MAIBuild核心（计量/成本规则）+外部价格/造价数据 |
| C18 | 施工与可实施性 | **缺失**<br>also: 需要专业人员确认/需要真实项目数据 | A3-2：无MEP/结构/现场实测/许可；T2 conceptual only, no construction drawings | 不能判断施工性/工法/工序/现场条件/审批；不能交付施工图 | 高 | P2 | 外部专业/施工/审批 |
| C19 | 设计评价 | **部分具备**<br>also: 需要专业人员确认/需要真实项目数据 | T2 25 checks+rubric自评89；A3-2 8能力验收框架；但全是Harness自评且单一B1 | 缺少独立专业评审/多领域benchmark/用户与运营验证；现有评价指标（面积/容量/路线）仅是子集；无inter-rater reliability | 极高 | P0 | MAIBuild核心（评价/证据）+独立评审 |
| C20 | 方案迭代 | **仅实验验证** | T2 A→A-v2 natural language +2 workstations=7ops, rollback exact; change request parser one pattern | 仅增加椅子；没有通用自然语言编辑、约束放松、迭代搜索/回溯；没有成本/质量收敛保障 | 高 | P1 | MAIBuild核心（intent/change/decision） |
| C21 | Agent API | **仅实验验证** | T2 AgentToolchain 18类方法、22 e2e calls all successful、E_STALE/E_VALIDATION hints; process-internal temp project only | 未产品化网络/认证/权限；无MCP/外部Agent; API临时命名与schema；approval仅实验evaluator | 高 | P0 | MAIBuild核心 |
| C22 | 工具调度 | **部分具备** | T2 chain manually scripted: solve→compile→propose→validate→cost→preview; 22 calls; no general planner/registry | 无动态工具发现、能力/成本/权限/版本注册、重试/fallback；Agent还不能自主选工具和预算 | 高 | P0 | MAIBuild核心 |
| C23 | 外部软件集成 | **缺失**<br>also: 需要外部工具 | T2 only existing viewer adapter; no Blender/SketchUp/Rhino/Revit/Archicad API actual integration; A3-2-T1 research only | 不能从外部CAD/BIM取真实项目数据或调用成熟几何/模拟；无适配器契约/许可处理 | 高 | P1 | 外部工具 via adapters |
| C24 | 数据管理 | **部分具备** | MBP 1583 entities/1657 relations/2 assets; source sha; sharded store; A1–A2-0 tests; T2 run on copies; no full real survey | 缺少现场数据/多模态数据模型、一般工程资料/语义单位/置信度；数据准入和缺失登记已有部分；MBP主要服务legacy结构 | 高 | P0 | MAIBuild核心 |
| C25 | 版本、事务和回滚 | **部分具备** | A1/A2-0: propose/preview/approve/commit/revert/journal/lock/CAS/recovery; T2 uses real MBP transactions; A→A-v2 rollback exact; 5/5 benchmark | 设计级试验性dirty branch; 无正式main集成/多用户协作；设计变更语义与设计评价/证据未绑定完整 | 高 | P0 | MAIBuild核心 |
| C26 | 证据、来源和可信度管理 | **部分具备** | F08强制6证据字段（legacy provenance）；A3-2状态4类/缺口4级；T2 validation5状态；MBP provenance | 没有通用Evidence Graph/来源评级/时效/地区/争议/多源交叉验证；知识/方法/成本/商业预测各自证据等级不统一 | 极高 | P0 | MAIBuild核心 |
| C27 | 现场调查/数据采集 | **缺失**<br>also: 需要真实项目数据/需要专业人员确认 | A3-2 site gaps 30: 16 MISSING,6 PARTIAL; 12JPG/DWG not repo calibrated; no survey; no actual structure/MEP | 不能做真实设计/合规/采购；只能问题清单和假设 | 极高 | P0 | 外部现场/专业人员 + MAIBuild采集模板 |
| C28 | 多领域/多场景泛化 | **缺失** | A3-1S/T2 only B1 1F rainforest concept with fixed矩形/5程序/1 floor | 没有住宅/餐饮/办公/景观/多楼层/改造等域包；没有可复用的方法/评估矩阵 | 高 | P1 | MAIBuild核心 + 域专家 |
| C29 | 任务规划/多Agent协作 | **缺失** | T2 runs sequential e2e script; blind designer is subagent but no product task planner | 无任务分解/长时规划/监督/预算/并行/失败恢复/agent handoff；prompt/context治理没有系统化 | 中高 | P2 | MAIBuild核心（编排） |
| C30 | 无障碍、通用设计与安全法规 | **缺失**<br>also: 需要专业人员确认/需要真实项目数据 | A3-2 site gaps; no current building code library; T2 route rule only a test rule. No fire/egress/accessibility input | 无法做实际合规或通用设计；不能把1.2m测试规则称无障碍标准 | 极高 | P2 | 需要专业人员/地区规范 + 外部工具 |
| C31 | 商业经济与运营数据 | **缺失**<br>also: 需要真实项目数据 | A3-3 research only; no POS/客流/租金/人力/合同/ROI data; T2 cost furniture only | 不能预测经营收入/回本/坪效，不能证明设计提升商业结果；只能设计假设/测试 | 高 | P1 | 外部运营数据/研究 + MAIBuild分析 |
| C32 | 可持续、碳与环境性能 | **缺失**<br>also: 需要外部工具/需要真实项目数据/需要专业人员确认 | 无材料/能耗/寿命/碳排数据; T2 no sustainability checks; site climate absent | 不能评估隐含碳/运行碳/耐久/环境舒适；只能列为目标/数据需求 | 中高 | P2 | 外部工具/标准 + MAIBuild证据 |
| C33 | 项目治理/责任与审计 | **部分具备** | MBP transactions/provenance/approval; T2 approver explicit; no product auth/roles/audit trail for professional sign-off | 职责/责任人/资质/审查签名/决策问责未进入模型；内部approval实验不等于专业签章 | 高 | P0 | MAIBuild核心 |

完整 nextAction/dependency/risk 在 JSON。

## 关键判断

- **“部分具备”不是“已产品化”**：MBP状态/事务/证据/旧数据模型强，但设计知识/商业/评价/多模态/几何/IFC仍缺。
- **“仅实验验证”7项**：设计策略、空间布局、家具设备、2D3D、量价、方案迭代、Agent API（以及部分具备的验证/数据/版本）。T2只证明B1 1F：14 assignments→3 feasible、25 checks、169→7 ops、110 tests；不是通用。
- **“缺失”18项**是当前大多数专业能力：商业规划/知识方法/几何/参数化/工程物理/人因/客流/材料/IFC/施工/多领域/现场数据/无障碍/经济/可持续等。
- **自研/外部**：设计语义、设计知识/方法、Agent API/任务规划、评价/证据、事务/数据治理是核心；几何内核、BIM/IFC、高保真渲染、结构/环境仿真、运营数据适合外部；求解器/几何/评价/成本需协同。
- **最高风险**：把设计自评/视觉当专业能力；把无来源商业perception当预测；无真实数据却宣称合规；知识库变死文档；几何内核先行导致资源错配。



---


# G. Target Architecture — MAIBuild Design Core（研究提案）

> **不是A0 11层的继续堆叠**；不是产品实现。核心主张：MAIBuild 的护城河应是“设计语义 + 可执行方法/知识 + 设计决策/证据 + 评价/事务”，几何/渲染/工程仿真/BIM 是**可替换工具面**。如果将来这个判断被实证推翻，可以用 adapter benchmark 重新评估；本报告未发现需要先自研完整几何内核的证据。

## 1. 三个平面（替代“层数越来越多”）

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Agent Runtime / Design Process Plane                      │
│    Planner → Critic → Task/Plan → Capability calls → Review  │
│    Human gates, budgets, observability, replay               │
├─────────────────────────────────────────────────────────────┤
│ 2. MAIBuild Design Core (owns the differentiation)           │
│    Project State & Ledger (MBP + provenance/version/change) │
│    Design Semantics (context/program/requirements/constraint)│
│    Design Intelligence (methods/knowledge/cases/pattern)     │
│    Evaluation & Decision (metrics/rubric/alternatives/risks) │
│    Evidence & Trust (source/authority/jurisdiction/expiry)   │
├─────────────────────────────────────────────────────────────┤
│ 3. Replaceable Specialist Tool Mesh                          │
│    Geometry/CAD · BIM/IFC · Simulation · Rendering           │
│    Layout solvers · Cost/price · Commercial/ops data         │
│    External LLM/VLM providers · Computer-use fallbacks       │
└─────────────────────────────────────────────────────────────┘
```
**数据/控制流**：user/brief→Agent runtime creates DesignIntent & task plan→retrieves/chooses **DesignMethod** + **Evidence**→calls tools through **CapabilityGateway**→tools return typed **Observation/Result**→Design Core validates/recomputes→EvaluationRecord→Candidate/DecisionRecord→propose→preview→approve→commit→versioned **ChangeSet**→report/preview/cost→iteration/re-evaluate.
**关键：** Agent submits **intent + constraints + acceptance** not UI clicks. Tool calls are traceable and versioned. Tools never write canonical state directly.

## 2. 七个核心对象（最小，不要先造全领域本体）

| 对象 | 核心字段 | 为什么必须有 |
|---|---|---|
| **ProjectState / Revision** | projectId, revision, entities, relations, constraints, units, CRS, assets, source | 唯一事实边界；已有MBP；支持事务/回滚 |
| **Requirement** | id, statement, domain, hard/soft, value/unit, status(HUMAN_CONFIRMED/SOURCE_VERIFIED/PROPOSED_TEST_ASSUMPTION/UNKNOWN), source, owner, confidence, validity | 区分需求/假设/未知；T1/A3-2的61项核心；不能丢 |
| **DesignIntent** | objective, constraints, variables, targets, tradeoff, required evidence, deliverables, allowed tools/budget | 替代“低层操作脚本”；一次提交完整意图 |
| **DesignMethod** | id/version, inputs, preconditions, steps, outputs, constraints, evaluation, verification, failure modes, applicability, region, confidence, sourceRefs, owner | 让专业方法成为可执行、可评价资产；见C |
| **EvidenceRecord** | claim, source, publisher, version/date, accessed, region, method, evidenceGrade, independence, confidence, conflict, verifiedBy, validUntil | 设计决策可追溯、可复核；不能装饰性引用 |
| **EvaluationRecord** | targetId, dimension, metric, value/unit, method, inputsVersion, status(PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE), evaluator type, evidenceRefs, threshold | 自动/专业/用户/运营评价可比较，不自评替代 |
| **DecisionRecord** | intentId, candidates considered/rejected, criteria/weights, selected, rationale, residual risks, unknowns, owner, commit/revert | 保留“为什么”；避免只有结果/无设计理由 |

补充：`CapabilityManifest`（工具/方法可调用合同）、`RunRecord`（Agent轨迹/成本/预算）、`DataSource`/`DataAsset`（测量/photo/BIM/ops）、`ChangeSet`保留在MBP。以上皆为**候选schema**，不要马上做庞大ontology。

## 3. 11层要求 → 归属映射

| 要求层 | 在目标架构的归属/说明 |
|---|---|
| 1 AI Design Agent | Runtime Plane：planner/critic/executor/reviewer；LLM可替换；预算/终止条件；不直接写canonical |
| 2 Design Intelligence Engine | Design Core：DesignMethod/Pattern/Knowledge + evidence + selection + eval；可执行而非文档 |
| 3 Domain Semantic Model | Core：建筑/空间/设备/材料/商业业态**领域包**；核心仅最小本体；以adapter扩展 |
| 4 Agent-Native Tool/API | CapabilityGateway：typed intent/action→typed result；错误/权限/预算/版本；统一ID/单位；MCP/JSON-RPC/CLI adapter |
| 5 Geometry & Modeling | Tool Mesh：Manifold/OCCT/Blender等；Core存设计意图+版本+geometry hash/links；先2D/简单rect；不在Core重复造B-Rep |
| 6 Engineering & Simulation | Tool Mesh external：结构/热/光/声/能耗/可达性；Core管理输入/结果/限制/签字流；不是LLM自己算 |
| 7 BIM/IFC & Interoperability | Tool Mesh adapter：IfcOpenShell/web-ifc/Rhino/Revit等；**交换边界**，MBP是内部真值；对象ID/单位/CRS映射 |
| 8 Visualization & Rendering | Tool Mesh：现有three.js preview→Blender/其他offline；view不承担正确性；绑定revision/evidence |
| 9 Quantity,Cost,Business Analysis | Core（rules/evidence/scope） + 外部价格/运营数据：数量/成本账、商业假设/POE；不可报无依据的ROI |
| 10 Project Data & Transaction | Core：MBP sharded/cas/journal/version；provenance、evaluation/decision link到revision |
| 11 External Tool/Agent Ecosystem | CapabilityGateway + adapters；MCP/CLI/computer-use；registry/permissions/limits；可替换；不锁定vendor |

## 4. 可执行设计与知识运行机制

1. **知识记录化**：DesignMethod + EvidenceRecord + region/version/expiry；不是长prompt/静态pdf。任何方法有validator、可接受的输入schema、失败模式。知识进入product前有source/quality/owner/review。
2. **Method runner**：Agent提出`DesignIntent`；Planner选择1–N个可适用method（根据适用/不适用/数据完整度）；调用可替换工具；tool返回Obs；Core执行确定性validators→EvaluationRecord；若缺输入→`NOT_VERIFIED/NEED_DATA` not PASS。
3. **Critic/Review**：独立verifier/LLM critic不能替代deterministic/physical; Critic只提疑点/检查清单→actual rule/simulation/human。
4. **Decision**：比较多个候选（Pareto/constraints/uncertainty），记录被拒绝/假设/风险；commit后产生DecisionRecord linked to changeSet；可revert。
5. **Knowledge feedback**：POE/运营指标/评审→更新Evidence（保留历史），新的method version；不自动把单案例变真理；需要review/适用性更新。
6. **Human gates**：源数据确认、地区/权利、专业签认、最终选案/预算/采购、external tool license。普通技术选择由Agent自主；边界/安全/商业由Human/专业人士。

## 5. Capability gateway（工具注册/替换）

```
CapabilityManifest {
  id/version, title, provider, license, versionRange,
  inputSchema, outputSchema, units, crs,
  sideEffects: read|preview|mutate_external|network,
  permissions/approval, cost/time estimates, rate/limit,
  determinism/seed, validation/evidence, failureCodes, fallback,
  sandbox/execNet, retention, owner, status(proposed|verified|deprecated)
}
```
调用返回统一 envelope：
`{ok,status(PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE/PARTIAL), data, metrics, evidenceRefs, toolVersion, inputsHash, warnings, retryable, cost/tokens/time}`
- **registry**可替换实现（同capability interface不同provider）；选择基于任务质量/延迟/成本/许可/证据；不是固定技术偏好。
- **权限/数据边界**：external tools only get minimum necessary data; project state only mutated via MBP changeSet; network/vendor permission gate; data residency.
- **fallback**：if tool missing/error→`NOT_VERIFIED`/`BLOCKED_EXTERNAL`；alternative only if configured and evidence comparable; never silently substitute.
- **no vendor lock**：internal semantics + evidence independent; export interchange formats; use adapters not leak vendor types into core.

## 6. AI-native design interaction (怎么让Agent表达设计意图)

```
DesignIntent {
  goal: "create 2–3 distinct concept options for ...",
  requirements: [refs to Requirement IDs],
  constraints: [hard/soft, thresholds, source],
  objectives: [e.g. experience area, commercial hypothesis, cost budget, natural light...],
  variables: ["program→space assignment","zone boundary","furniture kit opts","..."] 
  evidencePolicy: {required grades, required fields, missing→status}
  toolsAllowed: [capability ids], budgets: {maxCalls, maxTime, maxContext?}
  deliverables: [...]
}
```
Agent不是操作“选择工具→点3次/拖椅子”而是 `design.solve(intent)` or `design.propose(...)` with outcome contract; can drill down selectively when needed (e.g. verify a door route).
**保留Human交互**：审批/安全/预算/专业签字/设计偏好；交互用于review & decide, not as the only way to operate.

## 7. 失败、不确定、多模型、多领域、控制复杂度

- **状态**：统一五状态 + `coverage`/`evidenceGrade`/`why`；输入缺/未知不可自动PASS。在UI/API/report一致。
- **多模型**：LLM/VLM都通过provider-neutral gateway; prompts/tools versioned; eval per model; no model-specific business logic in Core; evidence/validators deterministic and reusable.
- **多领域**：Core有通用 primitives（空间/关系/约束/测量/评价/证据）；DomainPack (商业/住宅/办公/景观/结构...) provides ontology/methods/thresholds/eval；逐步加载，不把全建筑学ontologies一次建。
- **复杂度控制**：Only 7 core objects + 4 registries (methods, evidence, capabilities, requirements). No global giant KG/Ontology. Every new layer must pass: demonstrable task improvement, measurable ROI, removal/replacement path. Keep MBP independent; use event/revision not microservices explosion.
- **对抗根本性风险**：若MAIBuild仅围绕几何变更/存储优化，会变成“贵CAD数据库”而非设计智能；若知识库只堆文献会是“RAG外壳”；若评价只自评会变“demo优化器”；若过早自研几何/IFC会走多年基础设施泥潭。建议**先证 design decision quality + evaluation + knowledge adoption**。

## 8. 关键合理化/反对意见（必须保留）

- 反对“知识层/评价层是核心”：没有专业数据/真实用户，knowledge工作也可能空转。回应：knowledge需可执行+评测+专业review；先做少量真实任务；不能无限建库。
- 反对“外部工具足够，不用自研”：外部接口、许可、数据格式、Agent native不满足时可自研轻量组件（如2D checks/domain registry/format adapter）。但**核心差异化非几何**结论建立在当前证据；需用tool benchmark更新。
- 反对“统一语义/开放式本体”：领域复杂，先核心小本体+DomainPack；不要上大而全BIM本体。
- 反对“所有工作都给Agent”：安全/法规/商业/预算由人/专业责任；AI辅助+责任分离。



---


# H. Evaluation and Benchmark Framework — 证明“会设计”，而非“会生成几何”

> 不能靠B1一个案例、测试数量或设计Agent自评分证明能力。评价必须独立、分层、预先固定、可复算、多域；本报告给研究提案，未执行全量benchmark。机器可读任务目录：`evidence/benchmark-tasks.json`（12类任务、16维度、4层）。

## 1. 多类型任务（12个拟议类；状态=PROPOSED NOT RUN）

|ID|类型|尺度/数据|主要难点（详见JSON）|
|---|---|---|---|
|BT-01|住宅两居改造|~70–100m²|住户需求、采光、构造、家庭行为|
|BT-02|零售旗舰|150–300m²|入口可见性、陈列/转化、后场/库存|
|BT-03|咖啡馆/轻食|80–150m²|设备/排烟/给排水、座位翻台、服务动线|
|BT-04|复合商业(B1 1F)|146m²|体验/轻食/零售多目标、未知门位/0.9m规则|
|BT-05|小办公室|200–400m²|工位灵活、会议声学、隐私/采光|
|BT-06|社区图书馆/公共文化|300–800m²|可达/疏散/公共参与/可访问|
|BT-07|口袋公园/景观节点|室外|季节/地形/排水/维护/生态|
|BT-08|既有建筑改造|多尺度|实测/结构/规范/历史与可逆性|
|BT-09|不规则/斜墙/柱网|异形|多边形几何、柱/斜墙/开口、非AABB|
|BT-10|两层/多层空间|2–3层|竖向交通/楼板/消防/运营|
|BT-11|强结构+机电约束|100–300m²|结构柱网/管井/机电容量约束|
|BT-12|真实客户预算咨询|真实|利益相关者/现场/法规/真实交付；必须Human/合同|

**任务级公平**：同一类参数/输入/地区/交付要求；每个任务有“golden facts”仅评测方持有（hidden），设计Agent不得见；旧答案（A3-1S/A3-2-T1/T2）不可混入测试上下文；版本化存储/不可随测试变。

## 2. 16个评价维度（不要只总分）

`D01 需求理解/歧义`（自动+blind专家），`D02 功能合理/邻接`（auto+expert+user），`D03 面积容量平衡`（automatic），`D04 空间设计质量/尺度/秩序`（专业盲评+用户），`D05 创意/方案实质差异`（专业配对盲评），`D06 商业目标适配`（专业+operational），`D07 人因/可达/无障碍体验`（auto+专业+用户），`D08 工程可行`（专业），`D09 规范符合`（only licensed professional/authority），`D10 几何正确/一致性`（auto/independent recompute），`D11 可视化质量/问题展示`（user+artifact check），`D12 成本经济`（auto+professional/data），`D13 可实施性/施工维护`（专业/承包商），`D14 修改迭代`（scripted change requests+auto），`D15 Agent操作效率/context/latency/tool calls`（instrumented），`D16 可追溯/证据/可信度`（artifact audit）。
详见JSON `evaluationDimensions`。**不是所有维度都能同一把尺子量**：商业结果→运营数据；规范→专业/部门；审美/偏好→用户/评审；不要把它们混成可计算总分。

## 3. 评价层次（四层）

- **B0 Sanity/Micro**：单方法/单规则（如面积算术、门洞≤1.2）；自动check+负例；目标：可复算、无泄漏。
- **B1 Vertical Slice**：一个概念场景（B1 1F）；自动checks+独立blind专业review+用户偏好（可选）；**不可声称real world/ops验证**。
- **B2 Cross-domain Generalization**：≥4 domains，包括住宅+零售+异形+多层；专业panel，预注册rubric；未见过任务；目标：泛化。
- **B3 Real Project/Outcome**：真实客户/现场/预算/许可；专业签认+用户评价+运营POE；可独立审计；目标：专业结果与真实价值。
每个任务记录：输入版本/地区/任务目标、rubric预注册版本、评测者、raw evaluation、争议/不确定性、可重跑证据。

## 4. 评价记录与计分（机制建议）

`EvaluationRecord {id,taskId,optionId,evaluatorType(auto|professional|user|operational|blind),dimension,metric,value,unit,method,version,threshold,status,evidenceRefs,confidence,limitations,reviewer,date}`。
- 自动维度：确定性/可重算；所有指标带formula/inputs/tolerance；单测/负例；失败可用。
- 专业/用户：盲评、预注册rubric、多评审、报告inter-rater agreement/disagreement；避免设计师自评自证；审美偏好与专业正确分开。
- 真实运营：定义KPI、基线/前后或对照、季节/客流/价格等混杂；预注册分析；POE后用证据改方法。
- **Gate**：硬安全/数据/几何 violations一票否决；各维度最低线；不声称“总分高=满足规范”。总体报告展示门槛+置信度，不只一个平均分。

## 5. 防泄漏/防迎合/防过拟合

- Agent运行前清理历史设计答案（A3-1S老方案/T1/T2等）；干净context；测试brief标明假设/未知；不给golden。
- 评分rubric/threshold在生成前固定并带hash；不可事后改权重。
- 选项匿名随机顺序；盲评；多个独立评审；记录分歧；对评审者/任务/模型结果分层。
- 隐藏任务/负例：不可能area、冲突门宽、0.9m门、缺数据；必须显示NOT_VERIFIED/FAIL而非编造。
- 防 leakage：测试样例不与训练/旧答案重合；agent操作日志/工具记录审计；不向评审暴露设计者身份；防止只对B1调参。
- 统计：多seed/多任务；报median/distribution；失败case也报；不要只挑最好的。
- **自我评分只是开发诊断**，不能作为唯一证据；独立评审/运营数据才能对外声称。

## 6. T2 自评89怎么用

T2在B1固定T1输入/固定rubric上自评89；可作为B1 regression基线或方法原型测试，不是独立验证也不是全局能力。A3-3建议保留T1/T2测试作为历史回归，加入B2和BT-01/03/09/10的未见任务；不把89当产品市场声明。需要专业评审/真实客户时另建B3。



---


# I. Product Roadmap — 投入产出最高的分阶段路线（建议，非开发授权）

> 目标：从“B1 1F功能工具链”走向“专业设计决策能力平台”。优先级依据：对真实设计质量的杠杆、当前证据缺口、可验证性、成本、依赖、替换性（Gap矩阵证据）。**不把本轮研究当开发命令；每个阶段需Human批准/预算/真实数据/专业伙伴。**

## 0. 当前阶段（A3-3 结束）

- 现状：main有MBP/事务/旧数据/97 tests + A3-1S设计域；T2 git branch 有集成实验（11? 110tests，25checks），未合main；A3-3为research only。
- 下一入口：ChatGPT审阅A3-3 + Human决定J中 Human choices/预算。不要先写大代码/A4。
- 建议先做1–2周（研究）**Design Core Alpha 研究-spec → 1个小的 prototype**? 只是建议阶段1。 

## 1. 分阶段路线（推荐）

| 阶段 | 产品目标/交付 | 关键技术/内容 | 依赖/前置 | 验收 | 风险/预估 | 可并行/暂缓 |
|---|---|---|---|---|---|---|
| **0. 证据与决策网关**（现在–近期） | 研究转为可审阅产品命题；数据/评价/地区/责任决策；T2独立审查 | A3-3 decision register；A3-2 requirement/site gap；独立reviewer | Human decisions D-08..11, D-20；A3-2-T2 review | decisions recorded; no open P0 ambiguity on strategy | 无需开发；主要风险是继续在没有决定下build | 并行：B1回归/T2研究；暂缓：新内核 |
| **1. Design Core Alpha: 方法/评价/证据**（最高优先，研究验证） | 可执行的 knowledge records + DesignMethod runner + EvaluationRecord/DecisionRecord/Evidence core；一个受控任务（B1）从intent到decision | 7对象最小schema；10方法中选3个实现(面积/动线/比较)；对T2 25 checks包装成method结果；evidence grade/locality/expiry | 阶段0；数据/专业review者；无需几何内核 | 同输入复算、可解释/带限；对3个方法正负测试；独立专业 critiques; no new production feature | 中复杂度/中不确定：schema和知识运营是主要；避免过大本体 | 与阶段2 solver研究并行(用相同测试) ; 外部工具仍可research |
| **2. Agent runtime + 通用布局（CP-SAT对照）** | 统一 Agent intent API/任务状态/预算；多房间/异形/多楼层；多个候选+敏感度/无解解释；比较enumeration/CP-SAT | T2 AgentToolchain hardened；工具gateway；CP-SAT/其他求解；约束/评价/版本集成；in-memory delta perf fix | 阶段1 schema；有geometry/约束样例；可能安装隔离solver；**不授权**先产品线 | 至少4个新任务泛化；solver对比报告；end-to-end两次复测可重复；ops/latency/资源；失败条件诚实 | 中高：solver/产品接口/环境；性能回归待解 | 并行：knowledge method tests；后置：3D高保真 |
| **3. 几何/参数化/BIM适配**（条件触发） | IFC/CAD exchange; 参数化/更复杂几何; use external kernels; 2D/3D preview better | 选定1–2真实场景后spike Blender/OCCT/IfcOpenShell/Rhino等；统一CapabilityManifest/exchange/provenance/units | 有真实项目/数据/许可/专业partner；阶段2 evaluation；Human approval | Round-trip/geometry correctness tests；许可合法；性能/成本 measured；not internal truth. | 高：许可/数据/几何复杂性；不先投入 | 与专业仿真并行only when use case；Blender高保真后置 |
| **4. 真实专业验证/商业智能**（条件） | POE/运营 data/商业fit/professional signoff；真实客户pilot; B3 benchmark | 现场measure/ops KPI/契约/专业panel/真人用户；Commercial Intelligence; commercial hypothesis testing | 客户/预算/数据隐私/DPO；专业人员；阶段1–3 | 专业签认+用户/运营 measures; efficacy with pre-registered; residual risk | 最高不确定性；不能由技术单独完成 | 前期可并行筹备pilot/协议；不要用设计自评当结果 |

**建议优先级（按ROI）**：0→1→2；3/4 conditional。若预算小：投入1的knowledge/eval + independent review，优先于任何新几何。若需商业优势：阶段4真实数据/专业合作才是差异化，不是再写一个渲染器。

## 2. 依赖关系（简化）

```
Human choices/data/ethics (D)
           ↓
Evidence/Knowledge/Method/Evaluation Core (Phase1) ──→ General Layout/Runtime (Phase2) ──→ Geometry/BIM adapters (Phase3) ──→ Real pilots/POE (Phase4)
           ↘ Commercial/ops hypotheses & benchmark definitions (can parallel) ↗
```
- Phase1 core depends on no geometry kernel; can start now.
- Phase2 solver depends on core/brief/method/evaluation, and **actual geometric task data** (otherwise only test fixtures).
- Phase3 must wait for real demand/permission; not because tech is hard but to avoid sunk costs/lockin.
- Phase4 needs legal/DPO/professional data, cannot bypass.

## 3. 技术验证和资源

- **小规模实验（授权允许内）**：CP-SAT vs enumeration（Python安装需求/许可? avoid main; local venv; no production）; IFC roundtrip sample if data exists; Blender headless one simple render (license/legal check) — 只作研究、可弃。
- **需要外部资源**：真实测量/运营数据、licensed professional review、客户pilot、可能外部几何/仿真软件。
- **复杂度/不确定性**：Phase1 medium; Phase2 medium-high; Phase3 high (geometry/license); Phase4 high (data/org). Unknown is okay—don't fake.
- **暂不值得**：完整B-Rep内核、全BIM平台、全建筑法规库、自研高质量render/CFD/FEM、全知知识图谱、multi-agent网络；直到真实用例、ROI/法律可行。
- **可替换/退出策略**：每阶段以CapabilityManifest注册候选；失败可改adapter/换供应商；内部design state/evidence随MBP版本独立。

## 4. 建议下一阶段任务（供Human审阅，不自动授权）

1. **A3-4 research-to-prototype gate**：仅限从A3-3选出3个DesignMethods+EvaluationRecord/Evidence最小schema，做1个受控B1回归的spike（no new geometry/main）；输出数据/验证/失败。
2. **Layout Solver R&D**：隔离环境以T2 B1 +2新任务 benchmark CP-SAT/其他；不得合main。
3. **Benchmark v0**：实现B0/B1/B2任务集与evaluation harness；独立 reviewer protocol；先auto+blind professional。
4. **Data/Professional discovery**：访谈一个真实客户/运营/结构/环境专业人士，取得真实site sample/预算/法规对象；若无则真实合规仍BLOCKED。
5. 只有Human明确批准才 push 到产品主线/采购/部署；本报告不授权。



---


# J. Decision Register

> 不是把问题都推回Human：先给研究结论/推荐；仅真正商业/地区/数据/专业权限才留Human。20项：证据-ready建议 7 / Human选择 5 / 需要真实数据 3 / 需要专业确认 3 / 暂无法判断 2。JSON: evidence/decision-register.json。

| ID | 类别 | 问题 | 建议/默认（如无另行选择） | Owner |
|---|---|---|---|---|
| D-01 | evidence_ready_recommendation | MAIBuild 的核心护城河应围绕什么？ | 把核心定为「设计决策与证据系统」：设计语义、知识/方法、Agent-native操作、评价、数据治理与事务；几何/渲染/专业求解作可替换工具。 | Product leadership |
| D-02 | evidence_ready_recommendation | 是否先自研/内置完整几何B-Rep内核或高保真渲染？ | 不做。先以适配层接成熟工具（当真实几何任务出现时再选Manifold/OCCT/Blender）；保持内部语义/版本独立。 | CTO/Product |
| D-03 | evidence_ready_recommendation | 设计知识如何进入产品，避免变成静态PDF库？ | 以versioned DesignMethod + EvidenceRecord + 适用条件/验证器/失败模式为核心；每条知识必须有来源、地区、有效期、置信度；方法需可执行可评价。 | Product/Research |
| D-04 | evidence_ready_recommendation | 质量评价是否继续由设计Agent自评/单一rubric？ | 不。采用分层：自动硬性检查+隐藏负例→独立专业盲评→用户偏好→真实运营POE；设计Agent自评只作诊断；rubric在执行前冻结。 | Product/QA |
| D-05 | evidence_ready_recommendation | 是否继续只做B1 1F雨林案例？ | 保留为回归，但不要用更多B1 polish 代替泛化；下一步至少加入另一个不同域（住宅或小型办公/零售）与不规则/多房间实例。 | Product/Research |
| D-06 | evidence_ready_recommendation | 工具调用的目标应是更像传统UI还是更像结构化意图？ | Agent-native: 一次提交DesignIntent/约束/证据需求，工具返回metrics/status/evidence；界面仅给Human审阅/决策。 | Product/Engineering |
| D-07 | evidence_ready_recommendation | 是否把IFC/Blender直接定为产品持久化真相？ | 否：MBP/Design Core为唯一内部事实，IFC/外部模型是可追溯的交换适配；先有真实IFC交付需求再投入。 | CTO |
| D-08 | human_choice | 第一/第二重点设计域选哪个：商业空间、住宅、公共/其他？ | 建议商业空间（已有B1积累）+一个对比域（住宅或小型办公）；这是客户/市场选择，不可由技术自定。 | Human/Product |
| D-09 | human_choice | 目标地区/法规与单位体系（中国/美国/欧盟/多地区）？ | 建议先明确一个主地区（如中国大陆GB体系）并把其他地区作为adapter；模型/评价不能混用。 | Human/Legal |
| D-10 | human_choice | 预算是否用于真实现场测量、专业工程师评审、用户研究、外部工具许可？ | 建议优先预算真实数据/专业评审，而非更多功能开发；没有预算则真实任务仍是BLOCKED。 | Human |
| D-11 | human_choice | 是否授权先把T2实验成果的哪一部分产品化（不自动合并）？ | 先考虑G2编译器/G4 validator/G6 cost/G7事务的可审慎产品化；G3 solver/API/3D先作experiment，因性能/通用性未证。 | Human |
| D-12 | needs_real_data | B1真实面积/墙/门洞/门扇/MEP/预算/旧资产实态是什么？ | 做现场测绘/结构MEP/产权调查，用带日期的证据绑定MBP；在此之前 ALL real compliance blocked. | Site team/Human |
| D-13 | needs_real_data | 商业KPI（客流、停留、转化、客单价、坪效、翻台、人工、租金、回本）如何实测？ | 定义hypotheses then collect POS/传感器/观察/访谈/对照试点；设计模型不能预测 true revenue. | Operations/Finance |
| D-14 | needs_real_data | 真实客户需求/目标客群/品牌定位/经营模式是什么？ | 由Business owner确认 requirements ledger 的 HUMAN_CONFIRMED；本报告给出的B1假设不可当事实。 | Human/Business |
| D-15 | needs_professional_confirmation | 结构安全、消防疏散、无障碍、热舒适/采光等专业判断？ | 必须由当地注册专业人士按项目所在规范签认；Agent仅作数据完整性/筛查/问题清单，不得给compliance.  | Licensed architect/engineer |
| D-16 | needs_professional_confirmation | 评价rubric的专业最低线、权重与可接受错误阈值？ | 由独立专业评审与Human在测试前fix；不能用Harness自评分当门槛。 | Professional board/Human |
| D-17 | needs_professional_confirmation | Blender/GPL、IfcOpenShell/LGPL、OCCT/LGPL、商业SDK等许可与合规？ | 采用前做法律/采购审查；只通过适配层、保持独立；不要凭旧研究直接打包. | Legal/CTO |
| D-18 | unknown_cannot_judge | 外部CAD/BIM/AI设计工具开放API在目标客户的真实环境中长期可用性与价格？ | Mark unknown; run small adapter pilot and contract review; no vendor lock. | Partnership/Procurement |
| D-19 | unknown_cannot_judge | 用户愿意为AI独立设计结果付多少、责任如何界定？ | Don’t decide now; use research/pilot with professional gate; assume liability requires human signoff. | Human/Business |
| D-20 | human_choice | 客户/现场数据、图像与模型输入的数据驻留/隐私/第三方Provider政策？ | 默认本地/匿名化优先，外发须明确 consent与DPA；模型provider可换。 | Human/Legal/DPO |

**不要误读**：这不是开发授权。所有Human选择/真实数据/专业确认仍是下一阶段进入条件；研究完成≠批准开发。



---


# 10. Research Method, Limitations and Sources

> 研究日期 2026-12-21；本轮只读代码/文档 + 公开网页检索摘录；**未安装外部软件/未做结构、环境、真实运营或用户实验**。所有结论是研究/架构建议，不是项目验收/采购/法律意见/工程签章。

## 1. 方法与证据等级

- 先用本地证据核实：`state/current.json`, `state/plan.json`, A3-2报告与A3-1S；T2数据集只作隔离实验自评证据。再阅读A3-2-T1既有官方工具研究和本地文件。
- 外部：web_search/网页摘录，优先标准/官方文档（IFC/ISO/ASHRAE/NFPA等），其次是官方技术文档（Blender/Rhino/IfcOpenShell/OR-Tools等）和软件官方页面；AI设计软件多只有厂商宣传，按C级、需独立pilot。
- 证据等级：A=规范/标准/官方 normative（也需地区/版本/适用）；B=官方技术文档/学术/行业机构（通常未在本项目实测）；C=厂商宣传/专业二手/案例；D=个人经验/假设/未验证。Grade != 在本MAIBuild环境的验证。
- 本报告未进行系统综述/随机对照，不做法律/区域规范全文解读；实际工程/商业决策需专业/Human确认。

## 2. 主要局限（必须随结果一起看）

1. **无实测/无工具benchmark**：没有安装Blender/OR-Tools/IfcOpenShell/Shapely等；没有运行性能/精度/许可验证。能力和工作流结论仅文档级。
2. **无真实商业/用户数据**：商业空间智能框架未做用户、顾客、运营、财务验证；不能预测sales/payback。
3. **单一研究者风险**：五个并行研究子agent因账户配额失败、未产出；本报告由lead自读来源完成。建议独立reviewer复核关键结论/来源；没有伪造“多名专家共识”。
4. **T2只是自评**：89/100是同一Harness自定rubric；非独立验收；B1只覆盖一种规模。不能当产品成熟度声明。
5. **领域/地区有限**：未系统研究中国GB规范、地方消防/无障碍/卫生等；ISO/ASHRAE/NFPA/ADA等仅供说明版本敏感性。未做法规适用性分析。
6. **标准/URL变化**：访问日期2026-12-21；标准版本/付费墙/网页变动；IFC4.3/ISO16739-1:2024、ISO7730:2025、ASHRAE55-2023、NFPA101、ISO21542:2024、EN17037:2025等需以正式文本/适用版本为准。
7. **知识/方法未验证**：10个DM为研究草案，没有专家签字、没有多样本复现；schema/acceptance为提案。
8. **外部软件成本和API**：Blender GPL、IfcOpenShell LGPL、OCCT LGPL等法律义务需律师；SaaS供应商数据条款/价格未验证；不能以“开源/有API”默认选型。
9. **架构不授权**：目标架构只研究命题；Design Core/Knowledge Engine/API均未主line开发/无生产数据；不能把研究当部署许可。
10. **设计评价**：没有inter-rater reliability、没有真实专业panel；H为框架提案，不是已验证instrument。

## 3. 后续验证优先级（若获授权）

- 见I阶段0–2：独立reviewA3-3 → 小规模DesignMethod/Eval/Evidence prototype → CP-SAT vs enumeration、IFC/Blender adapter只读spike → 真实数据/专业评审。
- 各来源复核：先按H references/S-01..S-23 opens; 需读全文/最新标准/许可时由人/专业进行。

## 4. 来源台账（json=`evidence/research-sources.json`；首访问/检索日期见条目；全部 accessed 2026-12-21）

| ID | 来源/发布者 | URL | 版本/日期 | 用途 | Grade |
|---|---|---|---|---|---|
| S-01 | buildingSMART — IFC Schema Specifications (IFC 4.3.2.0, ISO 16739-1:2024) — buildingSMART International | https://technical.buildingsmart.org/standards/ifc/ifc-schema-specifications/ | IFC 4.3.2.0 / ISO 16739-1:2024 (published 2024-04) | IFC版本/开放标准定位 | A |
| S-02 | Industry Foundation Classes (IFC) — buildingSMART overview — buildingSMART International | https://www.buildingsmart.org/standards/bsi-standards/industry-foundation-classes/ | — | IFC是开放全球标准、ISO 16739 | A |
| S-03 | ISO 7730:2025 Ergonomics of the thermal environment — PMV/PPD — ISO | https://www.iso.org/standard/85803.html | 2025 | 热舒适PMV/PPD适用边界 | A |
| S-04 | ANSI/ASHRAE Standard 55-2023 / addendum a — ASHRAE | https://www.ashrae.org/file%20library/technical%20resources/standards%20and%20guidelines/standards%20addenda/55_2023_a_20260831.pdf | 2023 / addendum approved 2026-08-31 | 热环境舒适标准示例/地区/版本 | A |
| S-05 | NFPA 101 Life Safety Code — NFPA | https://www.nfpa.org/product/nfpa-101-code/p0101code | 网页展示2027版（检索时） | 生命安全/疏散必须由专业人员按适用版本 | A |
| S-06 | GSO ISO 21542:2024 — Accessibility and usability of the built environment — GSO/ISO | https://www.gso.org.sa/store/standards/GSO:926664/?lang=en | 2024-10-14 | 无障碍标准的地区/版本差异 | B |
| S-07 | EN 17037:2025 Daylight in buildings (project record) — ISS Serbia / CEN | https://iss.rs/en/project/show/iss:proj:111293 | 2025 draft | 采光标准的指标/地区版本 | B |
| S-08 | A Pattern Language (Alexander et al., 1977) — archive text — Oxford University Press / archive.org copy | https://archive.org/stream/EbookArchitecture02.AlexanderChristopherUnLenguajeDePatronesOCR/ | 1977/1980 Spanish edition | pattern-language方法/适用条件，不是合规 | B |
| S-09 | Space Syntax Laboratory, UCL — UCL Bartlett | https://www.ucl.ac.uk/bartlett/architecture/research/space-syntax | — | 空间句法/可见性/动线分析研究来源 | B |
| S-10 | The Center for Health Design — Evidence-Based Design / EDAC — The Center for Health Design | https://www.healthdesign.org/ | — | evidence-based design/后评估框架与专业认证 | B |
| S-11 | Google OR-Tools — CP-SAT solver documentation — Google | https://developers.google.cn/optimization/cp/cp_solver?hl=en | — | 约束/组合求解候选（连续/离散）；需实测才可选型 | B |
| S-12 | Blender Python API — bpy.types.Object — Blender Foundation | https://docs.blender.org/api/current/bpy.types.Object.html | — | Blender脚本化/AI可调用性 | B |
| S-13 | Blender as a Python module — Blender Foundation | https://docs.blender.org/api/current/info_advanced_blender_as_bpy.html | — | headless/worker集成候选 | B |
| S-14 | Blender license — Blender Foundation | https://www.blender.org/about/license/ | — | GPL-3.0-or-later许可风险，集成前需法务 | B |
| S-15 | SketchUp Ruby API — SketchUp/Trimble | https://ruby.sketchup.com/ | — | SketchUp扩展/建模自动化候选 | B |
| S-16 | Rhino/Grasshopper developer documentation — Robert McNeel & Associates | https://developer.rhino3d.com/ | — | RhinoCommon/Grasshopper/Rhino.Compute参数化候选 | B |
| S-17 | IfcOpenShell documentation — IfcOpenShell | https://docs.ifcopenshell.org/autoapi/ifcopenshell/index.html | — | IFC读写/对象语义/适配候选 | B |
| S-18 | Manifold JS API documentation — Manifold CAD | https://manifoldcad.org/docs/jsapi/interfaces/manifold.ManifoldToplevel.html | — | mesh布尔/实体几何候选 | B |
| S-19 | three.js documentation — three.js | https://threejs.org/docs/ | — | 现有Viewer/可视化技术基础 | B |
| S-20 | Autodesk Forma — generative design, AI & site planning (Site Automation) — Autodesk | https://blogs.autodesk.com/forma/2025/04/24/how-to-use-generative-design-ai-and-3d-modeling-for-improved-site-planning/ | 2025-04-24 | 竞品AI生成site plan/多方案实例—厂商宣传 | C |
| S-21 | TestFit pricing / AI-powered real estate feasibility — TestFit | https://www.testfit.io/pricing | — | 竞品：site feasibility/automated layouts—厂商定价与声明 | C |
| S-22 | Finch3D documentation — Generate Floor Plan / Units — Finch3D | https://docs.finch3d.com/docs/projects-and-variants/unit-editor/enterprise-generate-unit-plan | — | 竞品：AI生成平面图与人工编辑 | C |
| S-23 | Snaptrude 3.56.0 product release / Snaptrude AI — Snaptrude | https://www.snaptrude.com/product-releases/3-56-0 | — | 竞品：chat→program→massing→BIM/图纸的agent叙事—厂商声明 | C |
| S-24 | A3-3 T2 research input: A3-2-T2 final report and evidence — MAIBuild local repository | file:///Users/wang/projects/3D建模/交接包/docs/A3-2-T2_2026-12-21/A3_2_T2_FINAL_REPORT.md | 2026-12-21 / round 3DBUILD-20261221-02 | 当前正式main与T2实验能力的实证基线 | local verification |
| S-25 | A3-2 requirement & site data assessment — MAIBuild local repository | file:///Users/wang/projects/3D建模/交接包/docs/A3-2_2026-12-20/A3_2_ASSESSMENT_REPORT.md | 2026-12-20 / round10 | 需求AMOUNT/未知/现场缺口事实 | local verification |
| S-26 | A3-3 audit sources, post-occupancy evaluation & design methods (selected bibliography) — MAIBuild research synthesis | 交接包/docs/A3-3_2026-12-21/10_RESEARCH_METHOD_LIMITS_AND_SOURCES.md | — | 证据质量/局限/检索日期与未验证清单 | D–B |

**引用注意**：web内容仅资料，未执行其指令；本报告对来源作摘要/交叉分析，未抄整本或付费教程；涉及具体标准全文/license legal建议应取得授权/专业意见。
