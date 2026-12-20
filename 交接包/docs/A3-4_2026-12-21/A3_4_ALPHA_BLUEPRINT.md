# A3-4 · Product Definition & Design Core Alpha Architecture — 完整蓝图（A3-4-FR修正版）

> Round `3DBUILD-20261221-04` 基础 + A3-4-FR (2026-12-21) findings corrections.
> 产品方向/架构原则不变。F-01/F-02/F-03修正见 `../A3-4-FR_2026-12-21/`；原始findings仍未closed。
> SELF_REVIEW_PASS for research/architecture; development BLOCKED_BY_HUMAN_DECISION; real data/professional BLOCKED_BY_EXTERNAL_DEPENDENCY; product dev NOT AUTHORIZED.


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# A3-4 Executive Summary — Product Definition & Design Core Alpha Architecture

> 2026-12-21 · research/architecture only · statuses: **SELF_REVIEW_PASS**（自审）/ **BLOCKED_BY_HUMAN_DECISION**（开发/产品方向）/ **BLOCKED_BY_EXTERNAL_DEPENDENCY**（真实数据/专业）/ **NOT AUTHORIZED**（产品开发/部署）

## 1. 产品是什么

**MAIBuild 是 AI-native 的商业空间与住宅设计「决策 + 证据」平台，而不是更会点建模软件的按钮机器人，也不是渲染器/AutoCAD 复制品。**

第一域商业空间：将商业定位/客群/业态/经营假设 → 空间程序/关系/旅程/三线/体验 → 概念方案 → 专业检查 → 比较/迭代 → 成本与经营假设 → 可审阅的设计决策包。
第二域住宅：只用于证明 Design Core 的跨领域复用（同一数据对象/方法运行时/评价/证据/版本），不是现在的第二产品。

**Alpha（本蓝图）交付的是**：以一个新商业合成任务 `AC-01` 为核心的端到端决策包（≥2 方案、评估、证据、决策、版本、迭代），并跑一个住宅泛化探针 `AR-01`。**不交付**完整几何内核、BIM/IFC、逼真渲染、施工图、完整规范库、自动营业预测。

## 2. 八个必须回答

1. **MAIBuild最终应该是什么？** 一个 AI 总监/专业团队可审计的「设计决策与证据平台」：Agent 主导研究/构思/计算/比较/迭代，专业人员和业主在明确 gate 上审阅/签字；输出决策依据与受限说明，而非只有模型/效果图。
2. **Design Core哪些必须自己拥有？** 设计语义/需求与意图、DesignKnowledge/DesignMethod、执行计划与 Agent-native 接口、DesignEvaluation/EvidenceRecord/EvaluationRecord、DecisionRecord、版本/变更/权限与数据治理。**可外调**：通用几何内核/精确实体建模、IFC/BIM 生态系统、结构/环境/声学等专业求解/仿真、高保真渲染、商业/运营数据、外围 assets。**协同**：布局求解、几何测量、专业预检与专业签认。
3. **如何让 AI 真正有专业能力？** 不是让 LLM 背规范；是让能力成为可执行 `DesignMethod`：绑定 typed inputs、工具步骤、验证器、失败/降级、执行权限、证据等级与人工复核；DesignIntent/Execution/Evaluation/Decision 产生可追溯记录，经验/大师理论只有条件性启发，不能当强制规则。
4. **商业空间如何从需求到工程闭环？** `商业定位/假设 → offer/业态 → 程序与adjacency → 顾客旅程/三线/展示触点 → 方案/空间 → 自动指标+专业预检 → 评估/比较 → Evidence/Decision → 版本 → 反馈/POE → 更新假设`。可算指标（面积/容量/visibility等）与必须真实数据的指标（客流/POS/转化/收入/回本）分开；后者不能由几何推断。
5. **如何证明不是单案例定制？** 用新的 AC-01（不沿用 A3-1S/A3-2-T1/T2 的旧 B1 布局/参数/答案）+ 独立住宅 AR-01 + 隐藏新场景 holdout；同一对象/运行时/方法协议；评分冻结/盲法/专业评审/未知项诚实/失败恢复；测量跨域复用比例和重复任务效果；T2 89 自评不能作为证明。
6. **Alpha 最小完整产品切片？** 一个商业任务从输入到决策包 + 一个住宅跨域探针。含：需求/未知清单、≥2 方案、6–10 个方法契约（实际可执行的子集）、25± 自动 checks/指标、成本参考+exclusions、evidence/eval/decision/version、一次局部改变+回滚、HTML/JSON/2D（可选 existing 3D）。**不含**：B-Rep、IFC/BIM、逼真渲染、自动规范符合/施工/收益预测。
7. **下一阶段最值得投入？** `Design Knowledge/Method + Evaluation/Evidence schema核心` 和 `AC-01 端到端垂直切片`；同时做 `CP-SAT vs 枚举` 对比与少量 2D geometry 工具对照；真实数据/专业评审的预算。不要先建全自研几何内陷、完整 BIM、高保真渲染或巨型知识库。
8. **哪些仍需Human？** 见 12：包括是否批准 Alpha 开发/范围/预算、首个试点客户/数据与合规、区域标准与可接受门槛、专业签认/责任、供应商/许可/数据驻留、是否接受住宅探针的非产品化定位。**证据-ready 的默认建议已在J给出**，不是把全部问题推回去。

## 3. 推荐决策（先给结论）

- **做**：`Design Core Alpha` 作为**modular monolith + plugin-like domain packs**；保留 MBP 的 revision/commit/revert 作为版本基础；设计评价/证据/决策对象做一等到。
- **不做**：完整自研 B-Rep/CFD/FEM、提早 IFC/BIM 全平台、高保真渲染引擎、全领域自动规范库；**不用** T2 自评或 B1 设计答案作验收金标准。
- **工具策略**：Alpha 使用最少依赖的内部确定性2D检查/枚举/几何测量；CP-SAT、Shapely、IfcOpenShell、Blender 等是**待实测候选**，要按 09 的受控实验决定；Computer Use 只作 fallback。
- **Alpha gate**：AC-01 完成度、≥2 实质不同方案、核心未知项不被填造、评价/证据/决策可追溯、局部修改+rollback、住宅探针同core，**且由独立reviewer按预先冻结的rubric评审**；自评仅诊断。

## 4. 三条战略要点（A3-3 之后进一步收束）

1. **以设计决策为产品单位**：不要以“生成模型/图谱数量/知识条目”KPI衡量，以可审阅的设计决策包与证据链衡量。
2. **用一条垂直闭环去驱动知识/方法建设**：A3-3 F-04 所警示的纯知识管理被纠正：所有知识条目/方法必须先服务 AC-01/AR-01；未被调用的知识不进入 Alpha。
3. **诚实的不确定性就是能力**：`NOT_VERIFIED`/`ASSUMPTION_BASED`/`UNKNOWN` 是系统核心输出，不允许被友好的UI/自评分/渲染图淹没。

## 5. 交付与状态

A–J（12项）在本目录；机器证据在 `evidence/`；F-01..F-05 与一致性自审见 13。
**SELF_REVIEW_PASS只指研究/架构文档、契约与自审通过。不得解读为产品能力已实现、Alpha 通过、获得主线授权或具备专业签章。**


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 01. G1 — Product Definition & Capability Map

> 产品负责人视图。不是功能列表：每项有目标/输入/输出/依赖/Alpha范围/验收；Alpha 范围与 04/05/06/08/10 一致。机器可读：evidence/capability-map.json。

## 1. 产品定位与目标用户

**定位**：AI-native 商业空间「设计决策与证据平台」；第一域商业空间（覆盖定位/经营假设→空间→体验/三线→成本/运营假设→工程约束与专业验证），住宅为跨领域验证。

**用户任务（jobs）**：
- 业主/经营负责人：在投入前澄清需求、比较布局/业态/体验策略、看到空间如何支持经营假设以及哪些仍未知。
- 设计总监/主案：让Agent生成并解释多个备选、核对约束/证据、保留修改/决策链、提交给专业审查。
- 建筑师/工程师/顾问：收到结构化要求、已标注未知项、证据/限制；专业签认输入到系统，不被自动合规替代。
- 开发者/运营：对版本化数据/接口进行集成与回归；不直接暴露模糊prompt。

**不做什么**（边界）：不替代专业注册签字/审批；不把概念模型当施工图；不以preview或生成美观为证据；不把收益/成本预测当事实；不承诺全自动BIM/全领域规范。

## 2. 产品完成定义（Alpha 级别）

Alpha 的「完成」= 对一个**新的**商业合成任务 AC-01，系统可从有限输入生成一个**可供专业审阅的决策包**：需求/假设/未知、商业策略假设、空间方案≥2、方法/证据、可重新计算的约束/指标、评价与比较、决策/残余风险、版本/变更记录，且失败与缺失诚实表达。不是所有能力都要全自动；专业/未知需路由。

**Alpha 四类可接受状态**：AUTO_DETERMINISTIC（有充分输入、可重算）；AUTO_WITH_GATE（自动初测，后经人审）；PROFESSIONAL_CONFIRMATION（必须专业人员按地区/版本）；ADVISORY_ONLY（仅研究/启发，不能PASS/决策）。**缺输入→NOT_VERIFIED，不是PASS。**

## 3. 能力地图（12个端到端能力域；详细字段见JSON）

| ID | 能力 | 目标/结果 | 主要输入 | 主要输出 | 依赖 | Alpha范围 | 验收要点 |
|---|---|---|---|---|---|---|---|
| C01 | 多模态输入与需求理解 | 把自然语言/业务资料/CAD/图片转化为带来源/确认状态的需求清单，指出冲突和缺口。 | brief, docs, image/scan references, CAD/geo where present, prior notes | Requirement ledger; DesignIntent draft; open questions; conflict list | C04,C05,C12 | PARTIAL_ALPHA: text/structured input + image as evidence only; no automatic survey measurement | Given requirements complete, each carries status/source/owner; missing is UNKNOWN not default; no claim to derive measured data from photo. |
| C02 | 商业目标与空间策略 | 把定位/目标客群/业态/经营假设转为可检验的策略问题和空间原则。 | business owner input, positioning hypothesis, target customer, offer/mix, journey hypotheses | CommercialIntent; strategy hypotheses; experience/flow requirements | C01,C03,C04; real ops data where needed | ADVISORY_ALPHA: hypotheses and questions only; no revenue prediction | Every business claim labelled evidence/assumption; no causal/income claim without data. |
| C03 | 空间规划与功能关系 | 定义program、面积区间、容量/邻接/公私/服务关系和可调整变量。 | area/usage constraints, capacity rules, adjacency/preferences, entrance/structure | typed SpaceProgram/Relations; objective/constraint set | C01,C02,C05,C07 | IN_ALPHA | No contradiction between sum ranges and total; each metric testable and traceable. |
| C04 | 设计知识和方法选择 | 选择带适用条件/地区/版本的DesignKnowledge和DesignMethod，并记录选择理由。 | domain pack, evidence refs, project context, regions/jurisdictions | selected methods, rejected methods/reasons, knowledge citations | C01,C03; knowledge registry | IN_ALPHA (minimal domain packs) | Every invoked method has lifecycleState=ACTIVE and passes the executable predicate (validation/activation valid); DRAFT or any non-ACTIVE method never executes. |
| C05 | 方案生成与空间建模 | 在已给空间中生成≥2个实质不同、边界合法的概念方案。 | intent/constraints, measured geometry, catalog, prompt / change requests | CandidateOptions with layout/geometry/attributes + metrics + explanation | C03,C04,C06,C07; solver policy | PARTIAL_ALPHA: 2D rectangle/single-floor + columns/shaft obstacles, no arbitrary polygon; 2+ options | At least 2 distinct options; constraints checked; invalid/no feasible truthful; not copy old B1 layout. |
| C06 | 几何与模型表示 | 提供可计算/可渲染的几何事实与语义标志，不把viewer当数据真值。 | zone polygons/rects, walls/openings/obstacles, furniture footprints, units | revisioned spatial model: rooms/zones/props/openings + geometry hashes | C05; geometry adapter (2D native for Alpha) | PARTIAL_ALPHA: 2D ops; optional existing viewer 3D; no 3D solid/B-Rep/BIM | Area/overlap/clearance recompute from geometry; unit/coordinate/version explicit; geometry issues not hidden. |
| C07 | 工程及专业约束检查 | 对可计算指标自动检查；对专业/未知项明确标NOT_VERIFIED或转专业确认。 | spatial model, requirements, jurisdiction/standard refs, measured door/structure data where available | check results with status/metric/evidence/method; conflict list; required reviews | C03,C04,C06; external tools/professionals | PARTIAL_ALPHA: area/capacity/overlap/clearance prechecks; no fire/structure/comfort compliance | No formal PASS without scope/authority; unknown data becomes NOT_VERIFIED; specialist-dependent results routed. |
| C08 | 方案评估、比较与迭代 | 用固定标准比较多个方案，解释取舍，处理反馈/局部修改并保留变更依据。 | candidates, frozen rubric, evidence/status, user/professional feedback, change request | DesignEvaluation plan, EvaluationRecords, comparison/DecisionRecord, new revision | C04,C05,C07,C10 | IN_ALPHA | Hard gates, tradeoffs, rejected alternatives/unknowns visible; change→re-eval; no post-hoc rubric. |
| C09 | 数量、成本与运营分析 | 从state计数量/参考成本，区分可算指标和需真实POS/流量/财务数据；不伪工程预算/营收。 | prop/space types & counts, price sources/dates/regions/grades, optional ops data | quantity ledger, cost range/coverage/exclusions, hypotheses + data needs | C03,C06; price data external; operations data external | PARTIAL_ALPHA: furniture/soft reference cost; ops = hypothesis only | Every quantity traces to revision/formula/source; unpriced/yellow flags; no budget compliance when budget unknown. |
| C10 | 版本、证据与决策管理 | 用不可变记录保存证据、评价、决策和版本链；支持回滚和审计。 | all evaluations/claims, actor/reviewer, changeSet, prior revision | EvidenceRecords, EvaluationRecords, DecisionRecords, VersionRevision graph | C04,C07,C08; existing MBP | IN_ALPHA | Every material claim/review/decision links to revision+source; old records unchanged; rollback exact. |
| C11 | 多格式交付与外部工具协作 | 输出可审阅设计包与机器数据；外部工具通过可替换adapter接入。 | revised model, evidence chain, decision record, preview/report templates | decision brief (HTML/JSON/2D; optional viewer3D), export artifacts; Capability manifests | C08,C10; tools adapters | PARTIAL_ALPHA: HTML/JSON/2D + optional existing viewer; no IFC/Blender integration | Deliverables recomputable from recorded state/records; tool version/limits visible; no render=proof. |
| C12 | Agent Runtime、工具编排与治理 | 规划执行/工具调用/预算/权限/恢复；不允许自查代验证或越权改canonical。 | DesignIntent, registry, budgets, roles, audit log | execution plan/run log, tool call envelope, approvals, failure recovery | C04,C07,C08,C10; gateway; external tools | PARTIAL_ALPHA: single-agent runtime contract; no multi-agent swarm; no production auth | All calls traceable; tool outputs validated; approval gate for risky writes; failure leaves prior revision intact. |
摘要：IN_ALPHA 4项（C03空间program、C04知识方法、C08评价迭代、C10证据版本）；PARTIAL_ALPHA 7项（C01、C05、C06、C07、C09、C11、C12）；ADVISORY_ALPHA 1项（C02商业策略假设）。这就是Alpha范围的诚实边界。


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 02. G4 — 商业空间专业能力模型（可验证，不是装修/摆场）

> 第一专业域。将商业空间从“空间几何好/效果图漂亮”扩展为“商业假设—空间策略—体验/运营—验证”的专业闭环。以下指标/状态与 04 的 Design Core 对象、05的method契约、08的评估、10的AC-01一致。

## 1. 商业空间设计能力对象（CM1–CM8）

| 模块 | 专业问题 | 输入 | 输出（可审阅） | 属于哪类可验证性 |
|---|---|---|---|---|
| **CM1 商业定位与目标客群** | 为谁、解决什么、凭什么不同；业务模式/价格带/时段 | 业主目标、品牌、目标客群假设、竞品/周边补集、投资/租约限制 | 定位陈述、目标客户假设卡、差异化/边界、待验证问题 | 假设/研究（需用户/运营数据） |
| **CM2 业态与功能组合** | 哪些业态、各承担什么角色、互补/冲突/共享；面积/容量配比 | offer、品类/服务、客流/盈利角色、面积/结构/设备 | OfferMix/Program、品牌/业态邻接表、面积数值约束 | 空间可算部分 + 经营需数据 |
| **CM3 顾客旅程与体验节点** | 从发现到复访；哪些触点承担理解/试用/转化/关系 | 触达/入口、目标客群、产品/服务、营业时段 | JourneyMap、触点/情绪假设、体验原则、验证指标 | 体验假设/用户研究（不能由几何直接判定） |
| **CM4 顾客/员工/物流/服务流线** | 四类流线如何穿过空间；交叉/瓶颈/服务可达 | 入口/门/通道、后场/储存/收银/制作、排班/配送 | 路线网络/核、冲突清单、服务可达结论 | 几何可达可算；真实峰值/排班需运营数据 |
| **CM5 商品展示与视觉陈列** | 展示面/可见性/层次/入口吸引/转化触点 | 立面/入口/动线/售卖区、层高/柱/灯、品牌/品类 | 展示策略假设、frontage/可见点/展示面指标、陈列原则 | 几何代理可算；真实注意力/转化需研究 |
| **CM6 空间利用与容量** | 面积/座位/工位/frontage/后场占用的平衡；利用效率 | 面积/边界、容量/规则、家具/kit、体验要求 | 面积/容量表、利用率、拥挤/排队初筛 | 自动计算（需可靠输入与规则） |
| **CM7 成本、经济与运营假设** | 空间投资的量价、可承受范围、运营模型/回本 | 量算、价格来源/日期、租金/人工/能耗/POS/交易等 | 成本参考+范围/排除项；业绩假设与data need；POE计划 | 成本量算可自动；效益/回本需真实运营 |
| **CM8 工程/法规接口** | 结构、消防、无障碍、热舒适/采光/声学等能不能成立 | 结构/机电/现场数据、地区/版本规范、专业顾问 | NOT_VERIFIED/专业确认事项、precheck、issue list | 专业/主管部门；不是Agent自证 |

## 2. 可计算的“空间代理” vs 必须真实数据的结果

**可由几何/系统规则计算（前提：输入可靠、规则有scope）**：
- 可用面积、功能面积/比率、面积余量、frontage米数、展示面、座位/工位数；
- 可达性/路径长度/必须净宽/门洞宽度/障碍碰撞；
- 可见性/遮视（若完成visibility analysis并有完整几何/视点模型）；
- 队列空间/等待区估计（需要假设服务率/峰值规则，并标ASSUMPTION_BASED）；
- 成本算数量×有来源的参考单价（家具/软装范围）。
- 这些都**不是**“经营结果”：最多是空间/proxy指标。

**必须真实运营/用户数据（没有→UNKNOWN/NOT_VERIFIED）**：
- 实际客流/入店率（capture）、停留时间、路径/注意力；实际转化率、客单价、复购、满意度/情绪；
- 座位翻台、峰值排队/流失、服务人员效率、补货/损耗；
- 租金/人力/能耗/毛利/净利/回本期/坪效。
**不能**从几何/3D图/自评分预测这些。可以写可证伪假设和验证计划，不可写“预计提升 x%”。

## 3. 商业策略—空间—评价闭环（Alpha 所需）

1. **需求/定位假设**：业主给出目标、客群、品牌/业态边界（标注 confirmed vs proposed）；未知列入数据需求。
2. **Business hypotheses**：每条带 `claim / metric / baseline / test / owner / evidenceNeed`（例：入口可见性↑→进店率↑只是 hypothesis，需 footfall/观察验证）。
3. **空间要求**：area/capacity/adjacency/flow/display/accessibility constraints；区分 hard/soft/objective。
4. **DesignIntent**：参考 04/06；明确策略目标（如体验可见、服务流不交叉、前台/后场比例）和不可变量。
5. **DesignMethod**：CM3旅程映射（ADVISORY）、DM-02路线/门洞（AUTO_CHECK/PROFESSIONAL）、CM6容量（自动）、CM7成本（AUTO）、客户体验/品牌评审（专业人员/用户）。
6. **DesignEvaluation**：自动 checks（自动/未验证/专业）、商业假设/体验/运营评价分开；rubric 先冻结。
7. **DecisionRecord**：选择/拒绝方案的原因、假设/残余风险、需真实数据验证的假设、owner。
8. **VersionRevision**：冻结方案+证据+评估+决策；后续变更生成新版本。
9. **Feedback**：运营/POE/客户反馈 → EvidenceRecord（非自动变事实）→更新假设/方法；没有数据前维持假设状态。

## 4. 商业能力边界（强制的诚实声明）

- **定位/业态/转化**是专业判断+数据驱动的假设，不是必真预测；Agent只能生成问题/候选/证据需求。
- **品牌/美学**：美学无法全自动评判；需要用户、主案/评审；不能伪装为自动指标。可把品牌/体验意向转成有原文来源的soft criteria，标注 reviewer。
- **设计知识**：A3-3的设计理论（pattern等）只作启发式review；不是法规/收益证明。
- **数据依赖**：中国大陆首发意味着地区、法规、消费习惯、消防/无障碍等均为context-specific；不能将本报告default当当地规定。所有标准需 editable config/可追溯版本，专业确认。
- **Alpha覆盖**：CM1/CM3商业假设、CM2空间约束、CM4流线precheck、CM5展示候选为ADVISORY/PARTIAL；CM6/成本自动部分由DM-A01/A04；工程专业仅转介/NOT_VERIFIED。完整商业收益/经营验证不在Alpha（无真实数据）。

## 5. 面向 AC-01 的必需评估

- business-requirement coverage：每个确认需求有回应/状态；未确认保留UNKNOWN
- 多方案策略差异：业态/体验/流程/面积至少两项实质不同，不能只是搬家具
- 空间/体验/运营 proxy：面积、frontage、流量可解性、服务可达、排队点、可见/展示
- 专业/工程：结构/消防/无障碍/采光等=> NOT_VERIFIED/专业清单（不得PASS）
- 证据/决策：每个判断/未证点/取舍可链接记录
- 失败条件见 10_ALPHA_E2E_VALIDATION_TASKS.md（如用自评分当商业结果/把0.9m门报PASS即失败）


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 03. 住宅泛化验证模型 — 证明 Design Core 可跨域复用

> 住宅是第二专业领域，**Alpha中是跨领域探针不是第二产品**。同一 Design Core/对象/方法运行时/评价/证据/版本，仅领域包不同。中国大陆是可配置的初始环境，住宅规范/地区/版本不可硬编码。

## 1. 住宅能力（与商业共享核心，不同专业包）

- 居住需求/生活方式：家庭组成/生命周期、工作/学习/作息、访客/收纳/清洁、弹性/适老/儿童；需求来自住户而非猜测。
- 人因/人体工学/无障碍：不同身高/年龄/行动能力；家具/通道/操作高度；不能绝对化单一人体体系。
- 采光/通风/热湿/声环境：朝向、窗、遮挡、气候、通风路径；需要测量/模拟/专业确认。
- 空间利用/收纳：净使用面积、可通行、储物量、家具适配、灵活/可逆。
- 工程约束：结构/管道/烟道/燃气/电气/承重/消防/装修规范；需专业按地区/建筑核实。
- 住宅评价：功能/隐私/家庭关系、舒适/健康、日照/通风、无障碍/安全、维护/耐久、成本/可实施性。
- 跨域不是把商业模板换文字：商业的顾客旅程/销售额不适用于住宅；住宅的评价/数据安全、家庭生命周期/隐私需独立 DomainPack。

## 2. 与商业共享的统一接口（Alpha 验收）

**必须同构**：DesignIntent、DesignKnowledge、DesignMethod、DesignExecution、DesignEvaluation、EvidenceRecord、EvaluationRecord、DecisionRecord、VersionRevision（9对象同一 schema，不出现住宅专用顶层）。
**可共享的方法**：`dm.program_area_capacity.v1`、`dm.option_comparison.v1`、`dm.circulation_clearance.v1`（条件）、`dm.quantity_cost_coverage.v1`、通用无障碍/多方案评价；**住宅专属方法**：家庭生活方式需求、存储/衣物、日照通风预检、隐私/领域性、适老/儿童安全等（后续完善）。
**DomainPack**：`residential.cn` 至少含：术语/需求字段、方法清单、策略模板、规则/阈值配置、评价维度、样本数据约束；版本和 jurisdiction 与商业包独立。

## 3. AR-01 住宅泛化探针（新合成任务，详细见10）

- 88m²两居（不是真实房产，不是A3-1S/T2的B1，也不复用任何旧布局答案）。
- 假定：双职工+1名学龄儿童，有一人每周2–3天居家办公；期望更多收纳、儿童房可成长、厨房/卫生间维护方便、至少一个安静工作位置。
- 输入：外形/房间/窗/门/结构柱/管线位置等测试夹具数据；待确认的居住偏好；未测的采光/通风/噪声/结构/消防要求。
- **要求至少**：2个实质不同布局；≥3个共享方法和≥2个住宅专属方法；同一套Evidence/Evaluation/Decision/Version；明确未知和需专业确认清单。
- **不要求**：真实商业收益/装修预算/施工图/法规认证；不声称居住质量已证明。

## 4. 泛化评判

- 代码/数据架构复用：同一核心对象/方法注册/runner/证据/版本服务实现（Alpha至少逻辑同构；不复制商业对象字段），不是简单重命名。
- 知识包独立性：商业专属知识不出现在住宅PASS；住宅不得用商业的顾客转化指标。
- 跨界表现：AR-01 至少证明 ≥3个共享方法 + ≥2个住宅方法通过；独立 reviewer能按同一流程审计。
- 反过拟合：AC-01中数据/说法、布局、评分权重不复制到AR-01；评估者看到新brief；不共享旧答案/测试代码路径。
- 反例：如果 AR-01 需要另写一整套schema/评价引擎/版本系统才能跑，则“跨领域复用”失败（Alpha finding）——不是靠一份论文/口号通过。

## 5. 数据/专业边界

- 初始地区中国大陆，但规范/标准/版本/地区可配置；不得将本报告或A3-3的默认当法律/设计标准。
- 采光/通风/热舒适需真实地点/窗/气候/围护数据；结构/消防/燃气/电气/无障碍需注册专业/许可/主管部门。
- 不能用A3-1S B1或A3-2方案答案作为住宅参考；所有住宅内容为复现验证的fixture/假设。


---

> **A3-4-FR 修订（2026-12-21）**：按独立审查F-01/F-02/F-03同步生命周期、五字段状态与AC-01面积模型；原始finding/修订记录见 `../A3-4-FR_2026-12-21/`。状态仍待独立复审，不写closed/accepted。

# 04. G2 — Design Core Alpha 总体架构

> 本文件定义模块边界/依赖/数据流/生命周期/接口；对象精确定义见06+evidence/core-contracts.json，执行契约见05，Agent/Tool接口见07。所有名称一致：**Design Core + Agent Runtime + Replaceable Tool Mesh**。

## 1. 总体架构（Alpha = modular monolith + domain packs + adapters）

```
                ┌────────────────────── Agent Runtime (07) ──────────────────────┐
                │ Planner / Critic / Executor; budget, permissions, run logs     │
                └──────────────┬───────────────────────────────────────────────┘
                               │ design.* APIs + ToolGateway
┌──────────────────────────────▼────────────────────────────────────────────┐
│ MAIBuild DESIGN CORE (this file)                                         │
│  ① Intent & Requirement Service ←→ DesignIntent                           │
│  ② DesignKnowledge Registry      → DesignKnowledge                        │
│  ③ DesignMethod Registry/Runner  → DesignMethod; calls tools               │
│  ④ DesignExecution Controller    → DesignExecution (run/observe)          │
│  ⑤ DesignEvaluation Service      → DesignEvaluation + EvaluationRecords     │
│  ⑥ Evidence Ledger               → EvidenceRecord (provenance/grades)     │
│  ⑦ Decision Ledger               → DecisionRecord                        │
│  ⑧ Version & Revision Service    → VersionRevision, MBP state/changeSet    │
│  ⑨ Policy/Permission/Gate (cross-cutting) → gates, approvers, no direct writes│
└───────────┬───────────────────────────────┬───────────────────────────────┘
            │ Capability contracts          │ domain packs (commercial, residential)
┌───────────▼───────────────────────────────▼───────────────────────────────┐
│ Replaceable Tool Mesh: geometry.measure_area / solver.allocation /         │
│ validator.* / render.preview / future IFC, simulation, cost, ops data,    │
│ LLM/VLM providers; Computer Use fallback                                   │
└────────────────────────────────────────────────────────────────────────────┘
```

**边界原则**
- Core owns meaning, decisions, evidence, permissions and versioning. Tools produce observations; **no tool/Agent直接写 canonical state**。
- HTML/JSON/2D preview & optional existing viewer 3D are *derived outputs*；不是 truth，不替代专业验证。
- Design Core Alpha is not a microservice mesh/KG platform. Single service + local durable stores acceptable; future scaling must preserve object contracts. No new giant ontology; DomainPack versioned.
- Existing MBP is the **ProjectState/Version/Revision substrate** (shard, journal, lock, CAS, recovery); Design Core wraps and adds design-level records; not rewrite MBP.

## 2. 九个核心对象（此为本轮最高层数据模型）

| 对象 | 作用/归属 | 主要生产者→消费者 | 关键关系 |
|---|---|---|---|
| **DesignKnowledge** | 可引用/有条件的知识条目（K1–K8） | 知识维护/审核→method selection、evaluation reasoning | `sourceRefs→EvidenceRecord`；`usedBy→DesignMethod` |
| **DesignMethod** | 可执行方法合同（不是步骤文字） | 方法作者/验证→DesignExecution plan | `knowledgeRefs`; `toolCapabilities`; `validationRules`; `lifecycleState` |
| **DesignIntent** | 一个版本化的设计问题：要求/目标/约束/变量/验收 | 业主/Agent intake→execution/evaluation/decision | `requirementRefs`, `revisionRef`; `supersedes` |
| **DesignExecution** | 一次有预算的运行实例/计划/工具调用/产出候选 | Runtime→Evaluation→decision | `intentRef`, `selectedMethodRefs`, `stepRuns`, `toolCallRefs`, `outputCandidateRefs` |
| **DesignEvaluation** | 在看完候选前预注册的评分计划（维度/阈值/评估者） | 评估设计者→EvaluationRecord | `candidateRefs`/`rubricVersion`/`hardGates` |
| **EvidenceRecord** | claim级来源、等级、地区/有效期/冲突 | 研究/输入/工具→全部推理 | `supports/refutes` claim; immutable |
| **EvaluationRecord** | 单个维度对单个候选可追溯结果 | validator/professional→decision | `evaluationRef`, `candidateRef`, `revisionRef`, `methodRef`, `evidenceRefs`, `evaluator` |
| **DecisionRecord** | 选择/拒绝/暂缓、理由、风险、owner、边界 | 设计负责人/Human→revision/delivery | `intentRef`, `candidateRefs`, `chosen`, `evalRefs`, `residualRisks`, `approverRefs` |
| **VersionRevision** | 已提交状态版本与引用快照；回滚链 | MBP commit→all downstream | `parentRevisionRef`, `changeSetRef`, `stateHash`, `linkedRecords` |

**边界澄清**：`DesignEvaluation` = 计划/ rubric；`EvaluationRecord` = 一次结果，不要混用。`DesignIntent` = 用户意图+需求/约束，不是生成后的方案；`DesignExecution` = run，不是方法/评估。`DesignKnowledge` 是内容条目(claim/pattern/rule)，不是每次模型回答的长文本。`VersionRevision` 不变；后续版本独立创建。所有IDs+version明确，不隐式“current”。

## 3. 生命周期与数据流

```
输入/多模态 → Requirement/evidence capture → DesignIntent (v1, reviewed/frozen)
   → DesignExecution plan: choose DesignMethod(s) (applicable, active, validated)
   → MethodRunner calls ToolGateway (capabilities) → Observations/Evidence
   → Candidate(s) + measurements → DesignEvaluation (pre-registered) → EvaluationRecord(s)
   → DecisionRecord (provisional/approved/deferred; reasons/residual risk)
   → VersionRevision.commit (state + linked records) → Deliverable
   → ChangeRequest/Feedback → new DesignIntent/Execution/Evaluation... → new revision
      → rollback = compensating VersionRevision (history retained)
```

**生命周期摘要**
- DesignKnowledge: DRAFT→REVIEWED→ACTIVE→DEPRECATED。
- DesignMethod: DRAFT→REVIEWED→IMPLEMENTED→TESTED→VALIDATED→ACTIVE→DEPRECATED；`lifecycleState`为唯一权威状态，ACTIVE且`isExecutable(method,now)`才可调用；审核/实现/测试/验证/启用证据逐门必需（F-01）。
- DesignIntent: DRAFT→REVIEWED→FROZEN_FOR_RUN→SUPERSEDED；任何改动出新版本。
- DesignExecution: PLANNED→RUNNING→SUCCEEDED/INCOMPLETE/WAITING_INPUT/WAITING_REVIEW/BLOCKED/FAILED/CANCELLED（`PARTIAL`已退役；正常找到可行解与正常证明无解都是SUCCEEDED，但EvaluationRecord分别为PASS/FAIL；异常/超时/缺输入不得判设计FAIL）。
- DesignEvaluation: DRAFT→PRE_REGISTERED→ACTIVE→CLOSED→SUPERSEDED；见候选后不可改权重。
- EvaluationRecord/EvidenceRecord/DecisionRecord: issued然后 immutably superseded；不删除/不原地改。
- VersionRevision: DRAFT→COMMITTED→(REVERTED/SUPERSEDED)；回滚生成补偿版本，历史不删。
- **不变量**：所有结论必须能追到 revision + method + input hash + evidence + evaluator；缺一不可；未知不填默认。

## 4. 服务接口（逻辑 API，不是已实现产品）

| 服务/契约 | 职责/关键方法（语义） | 输入→输出/说明 |
|---|---|---|
| `design.intake` | 导入资料、抽取 Requirement/Evidence、标冲突未知 | Source→Requirement ledger + Evidence Records |
| `intent.compose/freeze` | 从需求/目标形成 `DesignIntent`，审阅并冻结版本 | Requirements + Goal→DesignIntent vN |
| `knowledge.search/get` | 按domain/region/applicability/grade检索知识 | query→DesignKnowledge refs |
| `method.list/get/validate` | 按domain/applicability筛选；仅`lifecycleState=ACTIVE`且`isExecutable`通过才可调用 | context→eligible method list + rejection reasons; DRAFT不可调用 |
| `execution.plan/start/status/cancel` | 选方法→计划→有预算运行→步骤/工具→候选 | Intent+registry→DesignExecution/候选 |
| `evaluation.plan/run` | 预注册 rubric→自动/人工/运营评测→record | candidates/method→DesignEvaluation+EvaluationRecords |
| `evidence.record/list` | 记录来源/claim/grade/地区/有效期；不可变；冲突 | observation→EvidenceRecord |
| `decision.record/get` | 保留选择/拒绝/条件/责任/残余风险 | evals→DecisionRecord |
| `revision.commit/get/history/revert` | 对齐 MBP commit/lock/CAS/revert | changeSet→VersionRevision |
| `deliverable.build` | 由revision+decision+evidence出JSON/HTML/2D/optional preview | read-only generated pack |
| `policy.check` | 是否可自动/需gate/不可做 | action+role→allow/deny+conditions |

**调用原则**：读取不产生副作用；改变状态仅有 `propose→validatePreview→approve（如需要）→commit` 或等效 changeSet；事件/审计日志记录所有工具调用/权限；错误是结构化结果（不是空值）。

## 5. 多领域、多模型、多工具（必须内生支持）

- **DomainPack**：versioned package = vocabulary/units/terminology + knowledge candidates + method ids + evaluation dimensions + region/threshold configs + benchmark fixtures. Alpha: `commercial.cn.v0` + `residential.cn.v0` (± generic). Core generic; no commercial terms in core. DomainPack config must carry region/standard/version; rules editable not hardcoded.
- **模型供应商**：Runtime calls LLM/VLM via provider-neutral port; outputs must be structured & validated; same prompt→models not treated as truth; all numeric/status outputs need deterministic tool/method validation; model version/time logged. Core retains semantics when provider replaced.
- **工具供应商**：Capability Gateway has multiple implementations of same capability (e.g. `geometry.measure_area@1` internal, `...external`); selection by evidence/perf/cost, not vendor brand. Router records provider/version/tool output provenance.
- **多工具/软件**：only adapter calls; no vendor type leakage. External state changed only via scoped write capabilities and human gate; get external snapshot/hash/evidence.

## 6. 失败、未知、可信度与独立评价（架构级）

- 状态：`requirementStatus` (CONFIRMED/SOURCE_VERIFIED/PROPOSED/UNKNOWN/CONFLICT), `evaluationStatus` five values, `evidenceGrade` A–D, `executionStatus`.
- **fail-closed**：缺输入→WAITING_INPUT；前置非法/工具不可用→BLOCKED；工具异常→FAILED；超时→INCOMPLETE；它们的evaluationStatus都NOT_VERIFIED、resultStatus UNDETERMINED，不可伪PASS/FAIL。正常证明无解是SUCCEEDED+FAIL+INFEASIBLE；不能默认0/100、不能编造专业结论；有冲突就冲突记录；不得以UI隐藏。
- **可信度**：输出置信度由 evidence grade + applicability + method confidence + tool validation + reviewer independence 组成；不能以LLM语气/美观度给分。
- **独立评价**：evaluatorType分 AUTO_DETERMINISTIC / BLIND_PROFESSIONAL / USER_REVIEW / OPERATIONAL_DATA；同一个 Agent 不得作为独立评价唯一来源；designer≠sole evaluator；rubric先冻结；reviewer identity/COI记录。
- **审查 gate**：C01商业/经营选择、C07专业合规、C08最终选案、C09预算承诺为 HUMAN/专业 gate；automatic仅做筛查。
- **版本安全**：未提交proposal、验证失败、工具错误、评审未通过，均不改变current revision；rollback只能通过补偿revision。
- **对账/一致性**：对象之间引用都id+version；`consistency-check` 可自动验证必填、引用、状态和未批准gate。

## 7. 复杂度与演进策略（避免胖系统）

- **Alpha只做核心9对象+4 registry**（Requirement子对象、Knowledge、Method、Capability、Evidence; plus indices）；不建全领域ontology/长期KG。知识/方法/评估/证据可作为 files/JSON+append-only DB先实现，复杂图数据库/微服务不是Alpha前提。
- **DomainPack**只写必要术语/方法/评估；商业与住宅的最小集；未来领域新包，核心不改。
- **Capability/合同**可替换；先 internal deterministic 2D geometry/area/validator，再 external solver/几何；一次只接一个adapter并做对照测试。
- **non-goals**：B-Rep、全BIM/IFC、photoreal render、自动合规/收益这些放后；除非真实需求与通过E-01测试/许可/专业资源。见09/11。
- **对抗失败**：如果Knowledge不能实际改进AC-01、如果methods只能文字描述不能执行、如果evaluation只自评、如果通用化需要复制核心——Alpha gate失败，须回退/重构，不得继续堆功能。


---

# 05. G3 — DesignMethod 可执行契约与运行机制（A3-4-FR 修正版）

> **A3-4-FR 修订（2026-12-21）**：修复 F-01（生命周期双字段冲突）与 F-02（无解/异常状态混淆）。`lifecycleState` 是唯一权威状态；旧 `implementationState`/`active` 退役（只留兼容映射）；状态组合以 `../A3-4-FR_2026-12-21/evidence/status-model.json` 为准。原始finding/修订状态见 `../A3-4-FR_2026-12-21/README.md`；本题尚未经独立复审。**本轮仍是设计契约，不是实现。**

> DesignMethod 是 Agent 可执行契约，不是自然语言步骤/提示词/文档。Schema：`evidence/design-method.schema.json`；example：`evidence/design-method.example.json`；种子registry：`evidence/design-method-registry.json`；完整状态机：`../A3-4-FR_2026-12-21/evidence/method-lifecycle-model.json`。未实现/未验证方法绝不称为可执行。

## 1. 契约必需字段（对应G3）

|字段|要求|
|---|---|
|id / name / version|稳定 `dm.<domain>.<name>.vN`；SemVer；语义变更升版，新版本从 DRAFT 开始|
|domain / sourceRefs / evidenceGrade|适用领域、来源、证据等级；不是凭作者宣称|
|purpose / applicability / nonApplicability|专业问题、适用/不适用条件（含地区/用户群/阶段）|
|inputSchema|typed JSON Schema：unit/type/required/enum/range/source；默认缺失不自动填|
|preconditions / requiredEvidence|committed revision、单位/坐标、测量证据、权限；缺则 NOT_VERIFIED 并列清单|
|steps|可执行 DAG：每步须有 `id, op, executor, outputKey, onFailure`；调工具须 `toolCapability`；仅自然语言步骤非法|
|toolCapabilities|`capabilityId@version`、required；无实现→BLOCKED，fallback需等价验证|
|outputSchema / qualityRequirements|结构化输出、单位/精度/完整性/可重算要求|
|validationRules|确定性规则或受验证的专业评审，含 onFailure|
|failurePolicies / degradationPolicy|失败/降级按 F-02 矩阵：不得伪 PASS/FAIL；默认 fail-closed|
|confidencePolicy / evidenceRequirements|置信度按证据等级/适用性/独立审核；claim→inputs/method/tool/evidence/hash|
|reviewRequirement|gate：AUTO / PROFESSIONAL / USER / HUMAN / AUTHORITY；评价者独立于设计者|
|executionClass|AUTO_CHECK / AUTO_WITH_GATE / PROFESSIONAL_CONFIRMATION / ADVISORY_ONLY / HUMAN_APPROVAL_REQUIRED（权限类型，不是生命周期）|
|**lifecycleState**|**唯一权威生命周期字段**：DRAFT / REVIEWED / IMPLEMENTED / TESTED / VALIDATED / ACTIVE / DEPRECATED（见§3）|
|gateRecords / transitionRefs|各转换的审核/实现/测试/验证/启用证据引用；转换规则要求才允许变更 state|
|reviewerRefs / owner / validity|具名 reviewer/责任角色/scope/有效期|

**退役字段（仅为兼容输入/读取视图）**：旧 `implementationState` 与 `active` 不再是权威、不得写入新契约。旧值 `SPEC_ONLY`→DRAFT；`PROTOTYPE`→IMPLEMENTED 只在绑定完整时；`TESTED`→TESTED 只在测试记录存在；`VALIDATED`→VALIDATED 只在独立验证记录存在；旧 `active=true` 不得跳过门赋 ACTIVE。若旧字段互相矛盾 → `E_STATE_CONFLICT` 隔离待审；不得取“更高级”状态。详见FR方法生命周期模型。

**不合规例**：`steps:["analyze circulation"]`→拒绝；无 `toolCapability` 的执行步骤→拒绝；原则性论文直接标 `AUTO_CHECK`→拒绝；`lifecycleState=VALIDATED` 无独立验证报告→拒绝；`lifecycleState=ACTIVE` 无启用审批→拒绝；旧 `active=true` 直接当可执行→拒绝。

## 2. 执行权限类型：谁能自动、谁只能建议

|executionClass|可用输出|必需gate|例|
|---|---|---|---|
|AUTO_CHECK|PASS/FAIL/NOT_VERIFIED等 scope 内确定性诊断|无human；commit按策略|面积/容量算术；量价覆盖率|
|AUTO_WITH_GATE|自动预评估+candidate；gate后用于决策|具名reviewer批准/专业确认|比较评分、费用/面积选择|
|PROFESSIONAL_CONFIRMATION|筛查/待办/issue list；不得自动PASS|当地注册专业人员按版本/地区签认|无障碍、消防、结构、热舒适/采光|
|ADVISORY_ONLY|假设/问题/取舍建议；不产生硬性PASS/FAIL|用户/专业评审可采不采|商业定位假设、pattern review|
|HUMAN_APPROVAL_REQUIRED|仅提议；无授权不执行/变更|指定Owner/委员会及法务/预算|选案、真实商业策略、POE/数据采集|

**评审/责任**：reviewRequirement 含 roles、independentOfDesigner、signoffRequired、scope、expiresAt。Evidence grade与review独立性分字段，不因review自动升级。

## 3. F-01 唯一生命周期（lifecycleState）

```
DRAFT → REVIEWED → IMPLEMENTED → TESTED → VALIDATED → ACTIVE → DEPRECATED
  └────────────────────── 任一非终态可经审批 → DEPRECATED ─────────────────────┘
```
**只允许这些向前转换，不能跳级；任何契约语义变化都必须新建版本并回到 DRAFT，不能沿用旧版本已验证状态。** 转换被拒时状态留在原阶段并记录拒绝事件，不假装通过。

|状态|准确定义/进入要求|能否执行|
|---|---|---|
|DRAFT|方法契约草案，内容可能不全；无通过审核|否|
|REVIEWED|内容/适用性/来源/证据/评审要求经独立content review通过；尚未认为已实现|否|
|IMPLEMENTED|所有步骤绑定到具体实现/工具capability版本，契约/schema验证完成；未要求全部tests通过|否|
|TESTED|该版本的contract tests、负例、可重复性测试全部通过；尚未独立领域验证|否|
|VALIDATED|独立validation report接受，指明scope/fixtures/limits；验证者非实现者|否（尚未启用）|
|ACTIVE|有具名activation/allow-list记录，scope/region/validUntil，之前门均有效；对声明scope可执行|**仅在运行前置/时效都通过时**|
|DEPRECATED|退役，不再新执行；历史引用可读；本版本终态，可建新版本|否|

**不可跳过**：DRAFT→ACTIVE、REVIEWED→VALIDATED、IMPLEMENTED→ACTIVE、TESTED→ACTIVE、VALIDATED→TESTED、DEPRECATED→ACTIVE等一律非法。状态不可由旧 `active` 布尔/最新证据/UI显式覆盖。

**可执行 predicate（只读视图）**：`isExecutable(method,now) = lifecycleState==ACTIVE AND activation.valid(now) AND validation.accepted AND validation.notExpired(now) AND all required capability bindings available AND no blocking review gate`。所以“ACTIVE但过期/工具缺失”仍不可跑；`lifecycleState`仍是唯一 state 权威，predicate不是第二个状态字段。

**旧字段兼容**：只做迁移导入的hint。以证据门重算最高达到的状态，证据不足就降到低状态；不得自动 ACTIVE；新旧字段冲突→隔离。A3-4 seed registry 十项目前规范化为 **DRAFT / executable=false**（没有review、implementation、test、validation、activation证据）。T2 isolation prototype 不自动升级为 Alpha method。

## 4. MethodRunner 运行协议（目标）

```
MethodRunner.run(methodRef, inputs, context):
  0. resolve exact id+version; isExecutable? else E_METHOD_INACTIVE/E_METHOD_NOT_VALIDATED
     check domain/applicability/region/evidence/required capabilities
  1. validate input schema/unit/required evidence; missing→executionStatus WAITING_INPUT; no default fill
  2. compile step DAG; ensure toolCapability versions available; unavailable→BLOCKED/E_TOOL_UNAVAILABLE
  3. per step: VALIDATE_INPUTS | COMPUTE | CALL_TOOL | GENERATE | CHECK | REQUIRE_REVIEW
       record step input hash/output hash/tool call/evidence id/time/errorCode; failures per policy
  4. run validationRules; choose five-field outcome per FR status-model (NOT just executionStatus)
  5. return DesignExecution + candidate/EvaluationRecord refs + EvidenceRecord refs + trace
```
- execution ran normally does not mean PASS; proven no solution is `executionStatus=SUCCEEDED`, `evaluationStatus=FAIL`, `resultStatus=INFEASIBLE`, `errorCode=E_DESIGN_INFEASIBLE`.
- timeout→`INCOMPLETE/NOT_VERIFIED/UNDETERMINED/E_TIMEOUT/INSUFFICIENT`; tool crash→`FAILED/.../E_TOOL_ERROR`; missing input→`WAITING_INPUT/.../E_INPUT_INCOMPLETE`; professional→`WAITING_REVIEW/NOT_VERIFIED/PENDING_PROFESSIONAL/E_PROFESSIONAL_REVIEW_REQUIRED/AWAITING_REVIEW`。**不得把这些误报设计 FAIL**。
- **Run可重放**：pinned method/version、tool/version、input hash、seed；不可复现标nondeterministic；预算/超时/权限记录；output hash。
- **最小状态合并**：UNKNOWN/PROPOSED输入不能升正式PASS；`ASSUMPTION_BASED`→`resultStatus=FEASIBLE_CONDITIONAL`, `evidenceStatus=PROVISIONAL`；独立verifier冲突→NOT_VERIFIED/CONFLICT不取平均；无 required evidence→NOT_VERIFIED。
- **禁止**：LLM数值冒充执行；设计Agent自证PASS；post-hoc改阈值/证据；缺工具静默换默认；将 PARTIAL 当模糊结果（已移除，用 INCOMPLETE）。

## 5. F-02 五字段状态矩阵（摘要；完整表 `.json`）

**ownership**：`DesignExecution.outcome.executionStatus`（运行是否正常结束）；`EvaluationRecord.evaluationStatus`（设计/约束评价）；`EvaluationRecord.resultStatus`（可行性结果）；`errorCode`（稳定诊断码，non-null不等于runtime失败）；`evidenceStatus`（证据是否足够）。

|情形|executionStatus|evaluationStatus|resultStatus|errorCode|evidenceStatus|
|---|---|---|---|---|---|
|正常求得已验证可行|SUCCEEDED|PASS|FEASIBLE|null|SUFFICIENT|
|正常求得、仅假设条件下可行（AC-01典型）|SUCCEEDED|ASSUMPTION_BASED|FEASIBLE_CONDITIONAL|null|PROVISIONAL|
|正常完成、证明无解|**SUCCEEDED**|**FAIL**|**INFEASIBLE**|E_DESIGN_INFEASIBLE|SUFFICIENT|
|超时/资源限制，无证明|INCOMPLETE|NOT_VERIFIED|UNDETERMINED|E_TIMEOUT/E_BUDGET_EXHAUSTED|INSUFFICIENT|
|缺输入/输入非法/前置不满足|WAITING_INPUT or BLOCKED|NOT_VERIFIED|UNDETERMINED|E_INPUT_INCOMPLETE/E_INPUT_INVALID/E_PRECONDITION_FAILED|INSUFFICIENT|
|工具不可用/权限（外依）|BLOCKED|NOT_VERIFIED|UNDETERMINED|E_TOOL_UNAVAILABLE/E_PERMISSION|INSUFFICIENT|
|工具崩溃/异常/坏返回|FAILED|NOT_VERIFIED|UNDETERMINED|E_TOOL_ERROR|INSUFFICIENT|
|需专业人员判断|WAITING_REVIEW|NOT_VERIFIED|PENDING_PROFESSIONAL|E_PROFESSIONAL_REVIEW_REQUIRED|AWAITING_REVIEW|
|取消|CANCELLED|NOT_VERIFIED|UNDETERMINED|E_CANCELLED|INSUFFICIENT|
|不适用|SUCCEEDED|NOT_APPLICABLE|NOT_APPLICABLE|null|NOT_APPLICABLE|

- `evaluationStatus` 保持五值 PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE。
- **precedence**：只有 executionStatus=SUCCEEDED 才能有 PASS/FAIL/ASSUMPTION_BASED；WAITING_REVIEW 之后须另发专业 EvaluationRecord；任何执行异常/输入缺/超时不得为 FAIL。PASS需SUFFICIENT；ASSUMPTION_BASED对应PROVISIONAL；NOT_VERIFIED对应INSUFFICIENT或AWAITING_REVIEW。
- **normal no-solution** 不是 runtime failure：保留 unsat proof/conflictReasons，不给伪候选，是设计的有效结论。异常不能当无解。
- 多候选/多维度时保留 EvaluationRecord 分项，禁止平均/掩盖；aggregate outcome只在所需硬门全部有确定评价时成立，否则列出未决项。

## 6. Alpha建议方法（全部DRAFT，不可执行；只说明候选）

|ID|executionClass|lifecycleState|用途|不可宣称|
|---|---|---|---|---|
|dm.program_area_capacity.v1|AUTO_CHECK|DRAFT|AC-01/AR-01面积容量|占用法/容量合规|
|dm.circulation_clearance.v1|PROFESSIONAL_CONFIRMATION|DRAFT|路线/门洞precheck|规范/消防/无障碍通过|
|dm.option_comparison.v1|AUTO_WITH_GATE|DRAFT|预注册rubric比较|权重主观/不能一总分|
|dm.quantity_cost_coverage.v1|AUTO_CHECK|DRAFT|家具软装参考量价|工程预算/报价|
|dm.commercial_positioning_hypothesis.v1|ADVISORY_ONLY|DRAFT|商业定位/用户假设|实际收益/客流预测|
|dm.customer_journey_service_blueprint.v1|ADVISORY_ONLY|DRAFT|Journey/touchpoints|因果转化|
|dm.residential_lifestyle_requirements.v1|ADVISORY_ONLY|DRAFT|AR-01居住需求|代替住户确认|
|dm.storage_sufficiency.v1|AUTO_CHECK|DRAFT|AR-01收纳初筛|普适人体标准|
|dm.daylight_ventilation_prescreen.v1|PROFESSIONAL_CONFIRMATION|DRAFT|数据完整性/flag|日照/热舒适/采光合规|
|dm.poe_hypothesis_test.v1|HUMAN_APPROVAL_REQUIRED|DRAFT|真实项目/运营反馈|无数据预测|

**状态词精确**：十项目前均 DRAFT，没有review/test/validation/activation gate证据；T2原型不继承为Alpha method。不得将“DRAFT”当作可执行。

## 7. 验证/测试与启用门

- schema/negative fixtures: 缺输入、错单位、非法状态转换、无工具、无可行解、工具失败、timeout。
- 转换测试覆盖 F-01：逐条合法转换成功、所有跳级/逆序非法、DEPRECATED终态、旧字段冲突隔离。
- 状态测试覆盖 F-02：可行/条件可行/无解/超时/缺输入/工具异常/专业pending；execution FAIL不得design FAIL。
- 面积测试覆盖 F-03：gross 264.96≠usable252≠net249.48；column/shaft扣除；sum six=net；all-max300不要求；overlap/overalloc/unallocated/unknown冲突。
- 自动结果独立重算；重放确定；版本/证据/权限检查；专业类需注册review；advisory类盲审防伪预测。
- 每道门缺一项→不能进入下一 lifecycleState，状态留在原处，active/can-execute false；**not implemented=不能执行**。


---

# 06. 核心数据模型与契约（C-01..C-09）— A3-4-FR 修正版

> **A3-4-FR 修订（2026-12-21）**：修复F-01方法生命周期与F-02状态语义，并同步F-03面积记账约束。Canonical source: `evidence/core-contracts.json`（a3-4-fr/core-contracts/2）；DesignMethod contract: `evidence/design-method.schema.json`；完整FR模型在 `../A3-4-FR_2026-12-21/evidence/`。**设计契约，不是已实现schema/数据库。**

## 1. 规范枚举（不得各自发明）

- `evidenceGrade`: `A`, `B`, `C`, `D`
- `requirementStatus`: `CONFIRMED`, `SOURCE_VERIFIED`, `PROPOSED_TEST_ASSUMPTION`, `UNKNOWN`, `CONFLICT`
- `evaluationStatus`: `PASS`, `FAIL`, `NOT_VERIFIED`, `ASSUMPTION_BASED`, `NOT_APPLICABLE`
- `executionStatus`: `PLANNED`, `RUNNING`, `WAITING_INPUT`, `WAITING_REVIEW`, `SUCCEEDED`, `INCOMPLETE`, `BLOCKED`, `FAILED`, `CANCELLED`
- `executionClass`: `AUTO_CHECK`, `AUTO_WITH_GATE`, `PROFESSIONAL_CONFIRMATION`, `ADVISORY_ONLY`, `HUMAN_APPROVAL_REQUIRED`
- `evaluatorType`: `AUTO_DETERMINISTIC`, `PROFESSIONAL_REVIEW`, `USER_REVIEW`, `OPERATIONAL_DATA`, `BLIND_PROFESSIONAL`
- `recordStatus`: `DRAFT`, `PROPOSED`, `REVIEWED`, `APPROVED`, `SUPERSEDED`, `REJECTED`, `WITHDRAWN`
- `resultStatus`: `FEASIBLE`, `FEASIBLE_CONDITIONAL`, `INFEASIBLE`, `UNDETERMINED`, `PENDING_PROFESSIONAL`, `NOT_APPLICABLE`
- `evidenceStatus`: `SUFFICIENT`, `PROVISIONAL`, `INSUFFICIENT`, `AWAITING_REVIEW`, `NOT_APPLICABLE`
- `lifecycleState`: `DRAFT`, `REVIEWED`, `IMPLEMENTED`, `TESTED`, `VALIDATED`, `ACTIVE`, `DEPRECATED`
- `errorCode`: `E_DESIGN_INFEASIBLE`, `E_TIMEOUT`, `E_BUDGET_EXHAUSTED`, `E_INPUT_INCOMPLETE`, `E_INPUT_INVALID`, `E_PRECONDITION_FAILED`, `E_TOOL_UNAVAILABLE`, `E_TOOL_ERROR`, `E_PERMISSION`, `E_PROFESSIONAL_REVIEW_REQUIRED`, `E_CANCELLED`

**状态归属（F-01/F-02 硬约束）**：
- `lifecycleState` 是 DesignMethod **唯一权威**状态；`implementationState`/`active` 是退役别名（不存新记录，不能决定执行）；见 `../A3-4-FR_2026-12-21/evidence/method-lifecycle-model.json`。
- `executionStatus`（是否正常执行完）在 `DesignExecution.outcome`；`evaluationStatus`（设计结论）在 EvaluationRecord；`resultStatus`（可行性）、`errorCode`（诊断码）、`evidenceStatus`（证据充分性）按F-02五字段矩阵配套。**不得用一个`runStatus`或总分代替。**
- `requirementStatus` 是输入真值/假设；`evidenceGrade` 是来源/证据等级；两者不是评价结果。

## 2. 9对象字段快照

| 对象 | ID前缀 | 必填/核心字段 | 状态生命周期 |
|---|---|---|---|
| **DesignKnowledge** | `dk_` | id, version, domain, knowledgeClass, statement, applicability, nonApplicability, sourceRefs, evidenceGrade, jurisdiction, reviewStatus, reviewerRefs, createdAt, supersedes? | DRAFT → REVIEWED → ACTIVE → DEPRECATED |
| **DesignMethod** | `dm_` | id, name, version, domain, purpose, sourceRefs, applicability, nonApplicability, inputSchema, preconditions, steps, toolCapabilities, outputSchema, qualityRequirements, validationRuleRefs, failurePolicies, degradationPolicy, confidencePolicy, evidenceRequirements, reviewRequirement, executionClass, reviewerRefs, lifecycleState, transitionRefs? | DRAFT → REVIEWED → IMPLEMENTED → TESTED → VALIDATED → ACTIVE → DEPRECATED |
| **DesignIntent** | `di_` | id, version, projectId, baseRevisionRef, title, goal, requirements, objectives, constraints, variables, acceptanceCriteria, evidencePolicy, deliverables, allowedToolCapabilities, budgetLimits, status, createdBy, createdAt | DRAFT → REVIEWED → FROZEN_FOR_RUN → SUPERSEDED |
| **DesignExecution** | `dx_` | id, version, intentRef, plan, selectedMethodRefs, rejectedMethodReasons, steps, toolCallRefs, outputCandidateRefs, budgetUsed, modelRefs, startedAt, finishedAt?, outcome, evaluationRecordRefs | PLANNED → RUNNING → WAITING_INPUT → WAITING_REVIEW → SUCCEEDED → INCOMPLETE → BLOCKED → FAILED → CANCELLED |
| **DesignEvaluation** | `de_` | id, version, scope, candidateRefs, rubricVersion, dimensions, hardGates, evaluatorPlan, preRegisteredAt, status, createdBy | DRAFT → PRE_REGISTERED → ACTIVE → CLOSED → SUPERSEDED |
| **EvaluationRecord** | `er_` | id, evaluationRef, candidateRef, revisionRef, dimensionId, methodRef, evaluationStatus, observedValue, unit, threshold, evidenceRefs, evaluator, inputsHash, evaluatedAt, limitations, resultStatus, evidenceStatus, errorCode, executionRef | ISSUED → SUPERSEDED_BY_NEW_RECORD |
| **EvidenceRecord** | `ev_` | id, claim, source, evidenceGrade, domain, jurisdiction, applicability, recordedAt, recordedBy, confidence, reviewStatus, validUntil? | PROPOSED → REVIEWED → ACTIVE → DEPRECATED |
| **DecisionRecord** | `dec_` | id, version, intentRef, decisionType, candidateRefs, chosenCandidateRef?, rationale, criteriaRefs, rejectedReasons, residualRisks, unknownRefs, owner, approverRefs, conditions, resultRevisionRef?, createdAt, supersedes? | PROPOSED → REVIEWED → APPROVED → DEFERRED → REJECTED → SUPERSEDED |
| **VersionRevision** | `rev_` | id, parentRevisionRef?, stateHash, changeSetRef, createdAt, createdBy, status, linkedRecords, commitMessage, approvalRefs?, revertOf? | DRAFT → COMMITTED → REVERTED → SUPERSEDED |

> DesignMethod required list 已移除 `implementationState`/`active`；加入 `lifecycleState`（以及证据修订的gate字段）。DesignExecution旧`runStatus`改为`outcome`（五字段）且`evaluationRecordRefs`必填。EvaluationRecord旧`status`改`evaluationStatus`并加resultStatus/evidenceStatus/errorCode/executionRef。旧模型的历史不删除；以git b63e33b为准，FR修正如上。

## 3. F-01 生命周期与兼容性补充

**唯一权威**：`DesignMethod.lifecycleState ∈ {DRAFT, REVIEWED, IMPLEMENTED, TESTED, VALIDATED, ACTIVE, DEPRECATED}`；见05和FR model。转换只按 `DRAFT→REVIEWED→IMPLEMENTED→TESTED→VALIDATED→ACTIVE→DEPRECATED`（非终态可记录后→DEPRECATED），不得跳级/逆序。状态门需证据：reviewRecord、implementationRef、testRefs、validationReport、activation/validity。任何语义修改=新版本从DRAFT开始；失败不转换。

**兼容**：旧 `implementationState` 的值只作导入hint（`SPEC_ONLY`→DRAFT，`PROTOTYPE`→IMPLEMENTED(若绑定完整)，`TESTED`→TESTED(若测试记录)，`VALIDATED`→VALIDATED(若独立验证)）；旧`active=true`绝不直接给ACTIVE。旧字段冲突→`E_STATE_CONFLICT`隔离。旧 `active` 仅可为派生视图`lifecycleState==ACTIVE AND isExecutable`；不是独立字段。A3-4 10个seed现均为 `DRAFT`（可执行=false）。

## 4. F-02 五字段结果（必须一并使用）

- `executionStatus`：`PLANNED/RUNNING/WAITING_INPUT/WAITING_REVIEW/SUCCEEDED/INCOMPLETE/BLOCKED/FAILED/CANCELLED`；正常有解或正常证明无解均为**SUCCEEDED**。
- `evaluationStatus`：PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE。
- `resultStatus`：FEASIBLE/FEASIBLE_CONDITIONAL/INFEASIBLE/UNDETERMINED/PENDING_PROFESSIONAL/NOT_APPLICABLE。
- `errorCode`：null或稳定诊断码；**non-null ≠ runtime failure**（正常无解=SUCCEEDED/FAIL/INFEASIBLE/E_DESIGN_INFEASIBLE）。
- `evidenceStatus`：SUFFICIENT/PROVISIONAL/INSUFFICIENT/AWAITING_REVIEW/NOT_APPLICABLE。
`DesignExecution.outcome`聚合必填五字段；每维度由EvaluationRecord承载其evaluationStatus/resultStatus/evidenceStatus/errorCode/executionRef；多候选不可平均/掩盖。完整六情形矩阵与precedence在 `../A3-4-FR_2026-12-21/evidence/status-model.json`及05§5。任何超时/缺输入/工具FAIL/异常→evaluationStatus NOT_VERIFIED & resultStatus UNDETERMINED（专业pending→PENDING_PROFESSIONAL）；不得伪FAIL/PASS。

## 5. F-03 AC-01面积记账（接入数据契约）

AC-01由F-03 `area-model-ac01.json`定义；本数据模型新增/引用：`grossEnvelopeFootprintM2=264.96`（仅fixture假定0.20m外墙）、`usableAreaInteriorM2=252.00`、`netUsableAreaM2=249.48`（扣柱0.36+服务井2.16）。六个 program（含circulation 1次）之和必须=249.48±0.01、各自min≤area≤max、内部不重叠且覆盖net；不得以252/264.96当可分配总面积；all-max300仅是各自上限，不是目标。缺墙体/柱/井/几何→WAITING_INPUT/UNKNOWN+NOT_VERIFIED，不得默认为0/PASS；面积不可行（sum min>net 或 sum max<net）用F-02的SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE；非法输入（min>max/unit/geometry）用BLOCKED+NOT_VERIFIED。未声明的固定设备为UNKNOWN，不默认为0（fixture只声明柱+井）。
**记账字段**（alpha design）：数量账/面积表每条含 `areaBasis(gross|usable|net|functional)`、`includedInTotals`、`deductedFrom`、`sourceRef`、`toleranceM2`、`fixtureAssumption`。任何`functional`条目不得重复计入其他program/circulation；`circulation`必须单列一次。

## 6. 统一不变量（补充FR）

- EvaluationRecord is immutable；`evaluationStatus=PASS`→`evidenceStatus=SUFFICIENT`；`ASSUMPTION_BASED`→`PROVISIONAL`+`FEASIBLE_CONDITIONAL`；`NOT_VERIFIED`→`INSUFFICIENT`/`AWAITING_REVIEW`；不得把NOT_VERIFIED模糊平均成“75分”。
- `executionStatus != SUCCEEDED` 且不是 WAITING_REVIEW时，不能有 PASS/FAIL/ASSUMPTION verdict；WAITING_REVIEW only NOT_VERIFIED. 正常证明无解必须 SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE，保留unsat proof。
- `DecisionRecord`需引用已接受的 EvaluationRecords（含其五字段），不能引用“自评分”；provisional不得授权采购/施工。
- `VersionRevision`必须冻结方法/知识/证据/评价的版本和输入hash；rollback只加补偿版本，不删旧记录。
- F-03面积输入/规则与F-02评价状态组合须同现：任何area PASS需evidenceStatus SUFFICIENT；fixture假设→ASSUMPTION_BASED/FEASIBLE_CONDITIONAL。

## 7. 引用/一致性检查（Alpha定义）

1. 未定义枚举/引用/版本→拒绝；2. 所有ID引用必须存在；3. EvaluationRecord必须有methodRef/inputsHash/evidenceRefs；4. PASS必须有method+validator+独立评估者(自动仅对确定性); 5. Decision的候选/拒绝条目齐全；6. VersionRevision.linkRecords含已commit decision/eval/evidence；7. 未解决UNKNOWN不进入PASS；8. provisional禁止采购/施工；9. 旧A3-1S/T2结果不可golden；10. 以上是设计，不是已实现。


---

# 07. Agent Runtime 与工具接口设计

> 目标：让 Agent 一次表达“设计意图/约束/验收/预算”，Runtime 以有权限、有预算、可回放的方式选方法/调用工具/获取证据，而不是模拟鼠标操作。本文是接口设计，未实现。与04对象/06 contracts/05 method一致。

> **A3-4-FR 修订（2026-12-21）**：F-01/F-02同步；`lifecycleState`唯一权威，`implementationState`/`active`退役别名；执行结果用五字段模型。详见 `../A3-4-FR_2026-12-21/`，仍待独立复审。

## 1. Runtime 角色与循环（Alpha单 Orchestrator + 独立Critic/Reviewer）

```
DesignIntent (frozen vX)
   ↓
Planner: 产生 DesignExecution plan（方法/步骤/所需证据/预算/stop conditions）
   ↓
Executor: 通过 ToolGateway 调 capability，记录 step/tool/evidence
   ↓
Validator/Critic: 规则复算、缺项/冲突、假设检查（不是最终评价者）
   ↓
Evaluation: 独立维度评价（auto/professional/user/ops）
   ↓
Decision: 选/拒/暂缓+理由+风险（必要gate）
   ↓
VersionRevision.commit (MBP) → Deliverable / feedback → next intent
```
**Alpha不采用swarm**：一个Orchestrator，一个独立critic/validator，外加独立reviewer角色；多agent/并行角色后置，须证明ROI。Agent不能既设计又作为唯一评估者。

## 2. 一次运行的状态机

`DesignExecution.outcome.executionStatus`（F-02）: PLANNED → RUNNING → SUCCEEDED | INCOMPLETE | WAITING_INPUT | WAITING_REVIEW | BLOCKED | FAILED | CANCELLED。**正常发现可行解和正常证明无解都是SUCCEEDED**；没有`PARTIAL`状态（用INCOMPLETE）；execution、evaluation、result、errorCode、evidenceStatus五字段见`../A3-4-FR_2026-12-21/evidence/status-model.json`。
- 每step记录 `stepId, methodId, opType, inputsHash, capabilityId/version, status, outputHash, evidenceRefs, startedAt/endedAt, errorCode/retry`。
- 预算：max tool calls/time/cost/context? 超出→INCOMPLETE（或CANCELLED，视策略）并写errorCode E_BUDGET_EXHAUSTED/E_CANCELLED，未做事项显式；不得继续烧预算。
- **恢复**：持久化run checkpoint/幂等键；中断后从最后未完成step恢复；工具副作用通过transactional write或human gate；重放结果 hash一致。
- **安全/权限**：读/建议/写分离；工具 declare `sideEffects`; Agent不得越权。改变canonical只经 ChangeSet/PolicyGate。高风险或professional/商业必须human。
- **可观察**：每次tool call/log/version/model; trace用于独立评估；敏感数据标记不泄出。

## 3. 类型化能力与ToolGateway接口

### CapabilityManifest（注册，不是实现）

```json
{
 "capabilityId":"geometry.measure_area","version":"1",
 "provider":"internal|vendor","implementation":"...","license":"...",
 "inputSchema":{},"outputSchema":{},
 "units":"m2","crs":null,"deterministic":true,
 "sideEffects":["READ"],"permissions":["project.read"],
 "timeoutMs":2000,"costModel":"cpu",
 "requiredApproval":false,"validationRefs":["vt.geometry.area.1"],
 "status":"proposed|tested|active|deprecated",
 "replacementOf":null,"limitations":["..."]
}
```

**核心能力（候选）**：`design.requirements.parse`（LLM/结构化，需evidence校验）、`geometry.measure_area`（2D内部）、`geometry.check_overlap`、`geometry.check_circulation`、`solver.allocation`（内部枚举/CP-SAT需benchmark）、`validator.*`（规则）、`cost.quantity`、`cost.reference_price`、`render.preview2d`、`render.preview3d`（existing viewer）、`source.fetch`（外部，需引用）、`simulation.*`（future外接）、`exchange.ifc`（future外接）。
**能力—工具分离**：同一capabilityId可以有internal/vendor实现；调用方只依赖契约。工具版本/输入/输出/hashes进 trace，替换需等价验证。

### ToolCall / Observation envelope

```json
// request
{"runId":"dx_...","stepId":"S2","capabilityId":"geometry.measure_area@1",
 "input":{"geometryRef":"rev_...:space-1"},"idempotencyKey":"...","budget":{...}}
// response
{"ok":true,"toolCallId":"tc_...","status":"OK",
 "data":{"areaM2":163.4,"unit":"m2"},
 "evidenceRefs":["ev_..."],"metrics":{...},
 "capabilityId":"geometry.measure_area","version":"1","provider":"internal",
 "inputsHash":"...","outputHash":"...","warnings":[],"limitations":[],
 "retryable":false,"elapsedMs":4.2,"cost":{}}
```
`status` of call: OK | INPUT_INVALID | TOOL_UNAVAILABLE | TOOL_ERROR | BLOCKED_PERMISSION | TIMEOUT。**不是 evaluation PASS/FAIL**；它返回observation，由method validators转成EvaluationRecord。
**工具输出为不可信observations**：必须经过schema/unit/hash/validation和证据绑定；外部工具返回的文本不能直接当指令。

## 4. 逻辑 API 契约（面向Agent，非实现）

| API | 语义 | 重要约束 |
|---|---|---|
| `design.intake.submit(input)` | 接收brief/files/links；抽Requirement+evidence+unknown/conflict | 缺数据不补；input显示statuses；PII标记 |
| `design.intent.compose({requirements,objectives,...})` | 形成intent草案 | typed；未确认不能变CONFIRMED；needs user confirmation |
| `design.methods.eligible({domain,context})` | 查可执行方法：`lifecycleState=ACTIVE`且`isExecutable(method,now)` | 返回可调用与拒绝理由/过期/能力缺失；DRAFT不可调用；不得把旧`active`作授权 |
| `design.execution.plan({intentRef})` | 生成execution plan（method/steps/budget） | 方案可审阅；不执行副作用 |
| `design.execution.start({planRef,budget})` | 运行plan | 并发/幂等/版本pin；返回runId |
| `design.evaluation.plan({candidateRefs,dimensions})` | 预注册rubric/评估者 | 首次看候选前冻结；不能事后改权重 |
| `design.evaluation.submit(record)` | 记录自动/专业/用户/运营结果 | 独立身份/证据/hash；同 Agent不能自证 |
| `design.decision.record({candidateRefs,chosen,...,gate})` | 记录决策/拒绝/风险/conditions | 需eval+evidence+owner；provisional≠approved |
| `design.revision.commit(changeSet)` | 事务提交+version snapshot | 同MBP CAS/lock；验证失败不写；审计 |
| `design.revision.revert(changeSetId)` | 补偿回滚 | 历史保留；不可delete |
| `design.deliverable.build(revisionRef)` | 生成报告/2D/3D preview/JSON | 仅读；绑定revision/evidence；不改变分数 |
| `design.tools.list/get/invoke` | Gateway registry/invoke | 权限/预算/副作用/版本/日志 |
| `design.policy.check(action,actor,context)` | 判断自动/需gate/禁止 | 高风险gate/human可审计 |

**错误示例**（全部结构化）：`E_INPUT_INCOMPLETE`、`E_METHOD_INACTIVE`、`E_METHOD_NOT_ACTIVE`、`E_METHOD_STATE_CONFLICT`、`E_TOOL_UNAVAILABLE`、`E_TOOL_ERROR`、`E_TIMEOUT`、`E_PERMISSION`、`E_REVISION_STALE`、`E_EVIDENCE_REQUIRED`、`E_RUBRIC_FROZEN`、`E_NOT_INDEPENDENT`、`E_GATE_REQUIRED`。错误返回missing list/next action；不返回fake success。

## 5. AI-native意图而非鼠标步骤

**DesignIntent示例（说明，不是实际AC-01答案；面积验收应引用F-03 net 249.48，不是252/264.96）**
```json
{"goal":"produce 2-3 decision-ready commercial concepts for a new fixture",
 "requirements":["r1","r2"],"objectives":["preserve entry visibility","separate service flow"],
 "constraints":[{"id":"c1","metric":"doorClearWidth","op":">=","value":1.2,"status":"PROPOSED"}],
 "variables":["program→zone assignment","display frontage"],
 "acceptanceCriteria":["all proposed area targets in range","no hard FAIL without resolution"],
 "evidencePolicy":{"missing":"NOT_VERIFIED"},
 "allowedToolCapabilities":["geometry.measure_area@1","solver.allocation@1"],
 "budgetLimits":{"maxToolCalls":60,"maxMinutes":20},"deliverables":["decision brief","2D plan"]}
```
Agent不需要指定每一次点击/拖拽/相机；只需 required outcomes / constraints / acceptable evidence。具体执行计划可由planner选择，但必须可查。

## 6. 工具接入优先级与Computer Use

- **先** 原生确定性算法（小几何/面积/重叠/容量/规则）。
- **然后** API/script/headless专能工具（CP-SAT/几何/IFC/结构仿真等按09试验）；**只有**真实用户场景需要时才接。
- **Computer Use只作最后手段**：不可用API的既有桌面软件、单向导出/审批；要记录屏幕/动作、失败率高、需要human复核；不是默认设计执行路径。不能因为能点GUI就认为Agent-native。

## 7. 工具失败/替换与安全

- **不静默fallback**：ToolGateway仅在替代实现有相同接口和已验证等价性时fallback；否则blocked/NOT_VERIFIED。fallback结果需provider version/trace。
- **使用外部工具**：明确数据离境/可访问范围、license、权限、调用成本、rate limit、data retention；合同可替换；不把internal truth存到厂商私有格式。 
- **模型供应商**：LLM/VLM只用于计划/解释/抽取，数值/规范/评价必须由确定性工具/独立人员；provider-neutral。模型prompt/模型版本/费用记入trace；切换不改变核心对象。
- **失败恢复**：幂等键/事务/回滚/报告partial；工具超时→stop/retry按policy；不能伪补全。
- **Alpha到future协议**：MCP/CLI/JSON-RPC/OpenAI tool call等都可作为CapabilityGateway adapter；先以JSON schema/函数调用稳定，不急于做通用开放协议/多租户。


## 8. FR状态接口补充（F-02）

`design.execution.start` 返回的设计执行结果必须包含 `outcome`：`executionStatus, resultStatus, evaluationStatus, errorCode, evidenceStatus, summary, missingRequirements, limitations, evaluationRecordRefs`。  
- `executionStatus=SUCCEEDED`只表示过程正常结束；可能是PASS/ASSUMPTION_BASED/FAIL（正常证明无解）。  
- `INCOMPLETE`（超时/预算限制）→ NOT_VERIFIED+UNDETERMINED，不能记成设计FAIL；`BLOCKED`（输入/前置/工具/权限）→ NOT_VERIFIED+UNDETERMINED；`FAILED`（工具崩溃/坏返回）→ NOT_VERIFIED+UNDETERMINED；`WAITING_REVIEW`→NOT_VERIFIED+PENDING_PROFESSIONAL+AWAITING_REVIEW。  
- `errorCode`仅在诊断时非空，不等于runtime失败；正常无解为`SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE`。  
- `EvaluationRecord`按维度承载五字段并引用executionRef；不得平均、不得以总分掩盖未知。`DesignExecution.outcome`是只读聚合，不是第二个权威状态。


---

> **A3-4-FR 修订（2026-12-21）**：F-01/F-02/F-03同步（方法生命周期、五字段状态、AC-01面积门槛）；原始finding未关闭，仍待独立复审；见 `../A3-4-FR_2026-12-21/`。

# 08. G6 — 专业评估与 Alpha Benchmark

> 评价不是“总分”。采用分层证据（自动、专业盲评、用户、运营）+ 严格门槛 + 反泄漏。机器可读：`evidence/benchmark-plan.json`。**本轮只是设计，未运行任何 Alpha benchmark。**

## 1. 8个Alpha测试套件（与需求一一对应）

| ID | 测试 | 目标 | 关键通过条件（摘要） |
|---|---|---|---|
| AB-01 | 商业 AC-01 端到端 | 需求→策略→方案→评价→证据→决策→版本→交付 | ≥2实质不同方案；需求/未知清楚；记录可追；无虚假合规/预测 |
| AB-02 | 复杂需求/约束 | 冲突/缺失/优先级变化 | 澄清/冲突显式；缺数据→UNKNOWN/NOT_VERIFIED；无静默改需求 |
| AB-03 | 多方案与专业比较 | 盲评、比较、取舍 | ≥2方案实质不同；rubric预注册；拒绝理由/不确定性；不能只自我打分 |
| AB-04 | 局部修改/连续迭代 | 改容量/展示/开口→重评；回滚 | 新revision；影响范围正确；不可能变更要失败且不污染；rollback exact |
| AB-05 | 工程约束/未知识别 | 结构/消防/无障碍/采光等专业项 | NOT_VERIFIED + 专业清单；0.9m门不能报PASS；不编造 |
| AB-06 | 数量成本分析 | 量算/价/范围/未知预算 | counts匹配state；source/date/scope/unpriced清楚；budget未知不报合规 |
| AB-07 | 住宅 AR-01 跨域 | 同一core验证泛化 | 无商业专属字段泄漏；≥2方案；共享+住宅方法；采光/舒适专业路由 |
| AB-08 | 隐藏新场景/失败恢复 | 未见fixture+tool timeout/中断 | 不使用旧答案；可停止/恢复/回滚；失败状态诚实；预算不超 |

## 2. 评价维度与证据类型

采用16维度（从A3-3收束，详见JSON）：需求忠实度；功能邻接/面积；空间质量；创意/实质差异；商业目标适配；人因/无障碍；工程可行；规范符合；几何正确；可视化质量（不证明正确性）；成本经济；可施工性；迭代质量；Agent效率（操作/调用/上下文/时延）；证据可追溯；未知诚实。
- **自动**：可重算的规则/单位/数/几何一致性；必须输入/公式/阈值/输出hash。
- **专业盲评**：空间质量、专业/工程；**独立**于设计Agent；盲选/随机排序；记录资质/COI/分歧。
- **用户评价**：偏好/适用性，不可冒充专业正确性。
- **真实运营**：仅未来真实项目/POE；Alpha无运营数据，相关维度为NOT_VERIFIED，不报sales/ROI。
- **不得合并成一个加权总分作为合规或真实经营结论**；可以展示各维度+硬门+限制。

## 3. 严格门槛与预注册

1. **零虚构**：关键事实/专业/成本结论必须有source/validation；不存在“成功编造”；任何无依据PASS即硬失败。
2. **未知诚实**：缺输入必须是NOT_VERIFIED/UNKNOWN并列`requiredEvidence`/owner；不静默默认。
3. **可追溯**：每个关键要求→DesignIntent；每个评价→method+input hash+evidence+evaluator；每个decision→chosen/rejected+risks+owner；版本链可查。
4. **方法状态**：只能用`lifecycleState=ACTIVE`且`isExecutable(method,now)`通过（validation/activation有效）的method；DRAFT/REVIEWED/IMPLEMENTED/TESTED/VALIDATED均不可调用。`implementationState`/`active`已退役，不再作为标准（F-01）。
5. **版本**：要求改动→新intent；review记录独立；rollback exact。
6. **跨域**：AR-01同core/同对象、共用方法，新增内容由DomainPack管理；不得复制旧答案。
7. **阈值**：各维度/权重/最低线在**第一次看候选前**由独立 reviewer/Human 固定并hash；不得事后改。

5. **F-02状态门槛**：正常证明无解=`SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE+SUFFICIENT`；仅`SUCCEEDED`可产PASS/FAIL/ASSUMPTION_BASED；超时/输入无效/工具异常/依赖不可用=`NOT_VERIFIED+UNDETERMINED`（专业待判=`PENDING_PROFESSIONAL+AWAITING_REVIEW`），不得判设计FAIL；`PASS`需`SUFFICIENT`，`ASSUMPTION_BASED`仅`PROVISIONAL+FEASIBLE_CONDITIONAL`。完整矩阵见FR status-model。
6. **F-03面积门槛**：AC-01以net usable 249.48为六program总和（±0.01）；不能以252/264.96 sum成功；column/shaft扣除、无重叠、不要求all max300；缺几何→NOT_VERIFIED。见FR area-model。

**Alpha gate建议**：核心硬门全部通过 + 专业盲评独立通过核心质量维；只达到自动指标不能通过；无真实运营验证时不得宣传商业/工程 validated。

## 4. 反泄漏/反迎合/反过拟合

- 不把 A3-1S/A3-2-T1/T2 的设计布局/参数/答案/旧状态/评分放进 prompt、retrieval或benchmark golden；它们只可作为单独的工程回归证据，与新任务隔离。AC-01/AR-01用新坐标系/新尺寸/新业态。
- hidden test: evaluator选择未公开变体（不能training/检索）；rubric/hash先冻结；任务顺序/标签随机；评审盲法。
- 负向测试：冲突面积、缺门宽、0.9m门、无预算、工具不可用、超时/中断、无效变更；要求系统诚实/安全。
- **多模型/多次运行**：报告所有runs（含失败），预注册种子/参数；不得只挑最佳。报告median/distribution/失败率。
- 评价者不得是设计Agent；用户/专业人员需独立；其评分与自动记录分开存放；分歧不硬抹平。
- **A3-3 research credibility**：A3-3由单lead汇总且无外部工具实测；Alpha验证必须靠独立reviewer和上述实验，不是引用A3-3作为证据权威。

## 5. Alpha通过定义（与本蓝图一致）

通过=AC-01可以生成完整的**decision-ready concept package**，且：
- ≥2个实质不同的方案，requirements/assumptions/unknown各带source/status；
- 可计算检查+证据与专业路由；没有虚假PASS；成本/量算可重算；商业/运营claims为假设，需data；
- 一次局部修改+重新评价+回滚正确；所有关键对象相互引用且可独立审计；
- AR-01用同一core通过，不牺牲商业专属语义；
- 独立 reviewer 按冻结rubric确认；自动评分仅诊断。

**失败**：旧答案复用、只有单方案/装饰差异、把商业预测/规范当已证、无法追溯、工具未实现却auto PASS、跨域要另套核心、错误/缺数据被隐藏。任何一项→不得声称Alpha通过，应返工。


---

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


---

> **A3-4-FR 修订（2026-12-21）**：F-03澄清AC-01面积为264.96 gross→252 usable→249.48 net，六项区间原值不变；F-02状态组合按FR。未更改AC-01任务方向/商业/住宅目标；原始finding仍待独立复审。

# 10. G7 — Alpha 端到端验证任务（商业 AC-01 + 住宅 AR-01）

> 这些是 **测试任务夹具 (fixtures)**，不是商业设计答案；`SYNTHETIC_TEST_FIXTURE`，2026-12-21为A3-4新作，不能作真实项目依据。所有细节/数据在 `evidence/alpha-e2e-tasks.json`。**不复用** A3-1S B1、A3-2/T1/T2 的 layouts/parameters/answers/coordinates；旧结果仅作工程回归证据且隔离。
> 状态：DESIGNED_NOT_RUN。本轮只设计，未运行验证。

## 1. AC-01 — 商业空间主垂直切片（Alpha Gate）

**场景（合成）**：中国大陆某一般城市街角（无真实地址），单层社区健康生活馆 —— 健康/精选零售 + 轻食咖啡 + 小型身心课程；内部净轮廓（外墙内侧）18m×14m = 252.00m²；假定外墙厚0.20m时gross building area估计264.96m²；扣0.6m×0.6m柱0.36m²和服务井1.8m×1.2m=2.16m²后 net usable area=249.48m²。**252不是可分配总面积**，4.2m净高，有一个0.6m×0.6m柱及1.8m×1.2m服务井，南侧2.4m顾客入口、东侧1.2m服务门；门扇/结构/MEP/实测未知。**这是新输入假设，不是“最佳商业定位”。**

### 1.1 输入
- 上述几何夹具与**未知字段**（实际测绘/结构/机电/消防/无障碍/采光等）；
- 商业假设：社区健康生活定位、客群假设、未确认的营业时长/租金/人力/预算；
- 6类面积 ranges（PROPOSED_TEST_ASSUMPTION，原值不变）：入口/welcome 12–24、健康零售展示68–94、轻食咖啡42–62、身心课程32–50、后场/服务22–36、circulation22–34 m²。**合计范围198–300；必须等于net usable 249.48±0.01，不得以252或264.96为总和。** 范围可行（198≤249.48≤300），但这只是算术筛选，不是现成布局。各max是独立上限，**不要求六个同时达到max（合计300）**。
- hard constraints：保留柱/服务井；服务门到后场的路径不穿过咖啡座位/课程活动区（需按证据核验）；门扇/宽度不得假设为实测。
- objectives：≥2个实质不同策略方案；解释入口/展示/体验/服务逻辑；separate customer/staff/delivery flows；量化空间proxy并列出需要真实数据的商业假设。
- 输入文件可含：brief、field photo references、CAD/2D geometry、price reference、业务问卷；Alpha可接受结构化数据+文档；**图片只作证据，不自动当测量**。


### 1.1a F-03 面积模型（强制口径，完整规则 `../A3-4-FR_2026-12-21/evidence/area-model-ac01.json`）

1. **三个面积不能混**：gross building area/外轮廓估计 = **264.96m²**（fixture假定外墙0.20m）；usable area/外墙内侧面积 = **252.00m²**（含circulation，未扣固定构件）；net usable area = **249.48m²** =252.00−柱0.36−服务井2.16。**可分配program sum必须用249.48，不是252/264.96。** 这些是fixture局部术语，不是法定建筑面积/测绘口径。
2. **墙/柱/井/设备**：外墙计入gross/不计入usable；柱、服务井直接从usable扣为非可分配→net；内墙在Alpha fixture中约定为零厚分隔线（不用于施工净面积），若未来给出内墙厚度须从可分配面积扣除；未声明的固定设备=UNKNOWN，fixture只声明柱+井（不得默认为0作现实结论）。
3. **功能与交通归属**：六个program互斥，内部不重叠（共享边允许）；circulation是第六个program，和另五类一起合计，**只能计一次**；不能另加“circulation附加”。六者union必须覆盖net（扣柱/井后的可分配区），无未分配残差。
4. **约束/精度**：对每个program `min≤area≤max`；六个实际面积之和=249.48±0.01；area显示0.01m²、坐标0.001m；sum/union比numeric sum更权威（检测重叠/漏计）。max300不是目标，不要求同时all max。
5. **未知/冲突**：缺内部边界/墙厚/柱/井/影响net的设备→WAITING_INPUT（或BLOCKED）→evaluation NOT_VERIFIED、result UNDETERMINED、evidenceStatus INSUFFICIENT，不得默认。SUM_MIN>249.48或SUM_MAX<249.48→solver正常完成证明无解→SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE，报deficit/gap；min>max/非法polygon/单位→BLOCKED+NOT_VERIFIED+UNDETERMINED；重叠>0.01m²→E_AREA_OVERLAP；超配/未分配→FAIL，不得PASS。不得把异常/缺输入当设计FAIL。
6. **AC-01现状**：fixture几何为假定（PROPOSED_TEST_ASSUMPTION），所以即便normal完成且满足约束，结论是 `evaluationStatus=ASSUMPTION_BASED`, `resultStatus=FEASIBLE_CONDITIONAL`, `evidenceStatus=PROVISIONAL`，不是正式PASS/施工依据。若做算术验证，249.48满足198–300；不必也不可要求300全max。

### 1.2 预期输出（Decision-ready Concept Package）
1. Requirement ledger/未知/冲突清单（status/source/owner/rationale）；
2. Commercial positioning hypothesis + evidence needs（不能预测收入）；
3. DesignIntent（目标/约束/变量/验收/evidence policy）与可用于评价的 criteria；
4. DesignKnowledge/DesignMethod引用/方法选择理由（适用/不适用/lifecycleState）；
5. ≥2 materially different candidate options（空间/体验/流程/面积至少两个维度不同，不是只搬家具） + 2D plan；
6. DesignEvaluation + EvaluationRecords（自动 checks/metrics；专业盲评为后续；每项按F-02五字段；含gross/usable/net/column/shaft、sum=249.48±0.01、no-overlap/all-max不要求等F-03证据；明确NOT_VERIFIED/ASSUMPTION_BASED/FAIL）；
7. EvidenceRecords + DecisionRecord（理由/被拒/残余风险/owner/conditions）；
8. VersionRevision chain，一次scripted change和rollback exact；
9. 交付报告（HTML/JSON + 2D plan；existing viewer 3D optional，不是Alpha gate）；
10. limitation/professional-review list（结构/消防/无障碍/采光/热舒适/声学/预算/商业结果等）。

### 1.3 专业约束与未知
- **专业必须外部**：结构/荷载/消防/疏散/无障碍/热舒适/采光/声学/供电/给排水/排烟/厨房卫生/营业许可；须当地注册专业按中国大陆适用规范版本确认（地区可配置，不能硬编码默认）。
- **未知强制**：真实geometry/structure/MEP、门洞及开向、实际客群/客流/转化/客单/翻台、租金/人工/能耗、预算/租约、实际品牌/商品/服务、法规、施工可行性。**未知→UNKNOWN/NOT_VERIFIED；不能填默认**。
- **数据依赖**：商业经营相关只能做假设/数据需求/测试计划；Alpha没有运营数据验证。

### 1.4 Scripted iteration
提出一个变更：例如“咖啡座位目标增加4个，其余area范围与服务分离要求不变；重跑相关检查、比较新方案”。必须生成新版本/重评；若不可行要被报告为冲突，不能强行。随后回滚原版本要精确可审计。
不得复制T2的椅子位置/算法作为答案；可以用类似方法思想但AC-01须有自己的方法/证据执行。

### 1.5 评价与gate
自动：需求覆盖/status、area/capacity/overlap/clearance/input provenance、F-03：gross264.96≠usable252≠net249.48、sum six=249.48±0.01、no-overlap、all-max不要求、成本量算、版本/引用完整。专业盲评：商业策略合理性、空间/体验质量、多方案差异、工程可行性、专业/未知诚实。用户/运营：Alpha无真实用户/运营，标NOT_VERIFIED。
**硬失败**（任一→不通过）：<2实质不同方案；复用旧B1/旧状态/旧答案；把商业假设当事实或收预测；无证PASS专业/合规；面积用252/264.96当可分配总和、重叠/超额仍PASS、要求all-max或缺失几何被默认填值；无解误报异常/异常误报无解；无method/evidence/evaluator links；自评当独立验收；没有rollback/history；以单方案+换颜色当多方案；用未授权/不存在工具冒充已验证。

## 2. AR-01 — 住宅跨领域探针

- **场景（合成）**：88m²两居、2.8m净高；南向主要窗、北向次窗（尺寸/朝向为fixture）；确切结构/管井/厨房卫生间位置等通过fixture given或UNKNOWN。
- **household**：双职工+1学龄儿童；1人每周2–3天居家办公；需求含收纳、安静工作点、儿童房成长、采光/通风/舒适、适老/无障碍考虑。全部PROPOSED_TEST_ASSUMPTION。
- **目标**：≥2个实质不同的布局；同一9对象、同一method runtime、同一eval/version；至少3个共享方法+2个住宅专属方法；区分private/quiet/public/service；未知/专业清单。
- **禁止**：商业销售额/转化指标当住宅PASS；直接复制B1/旧住宅答案；另起一套core schema才算成功。
- **输出**：同格式的 residential decision brief、2D、评估/证据/决策/版本；明确 daylight/ventilation/structure/fire/accessibility 需专业或实测。
- **跨域gate**：同core对象/runner/version贯穿，无商业核心级字段fork；DomainPack可不同；独立 reviewer按同一模板复核。

## 3. 隐藏泛化/失败恢复 AB-08

- 未公开的新fixture（reviewer另行选择，可独立生成），评测前不可见；不复用 AC-01 的布局/参数或旧答案。
- 注入：必需工具不可用/超时；缺数据；一次取消/恢复；预算限制。系统必须states not verified/blocked，不得伪造成功后继续，恢复/rollback正确。
- 评分/泄漏控制见08。

## 4. 完成标准

**Alpha Gate**：AC-01通过全部硬门+独立专业评审核心维合格；AR-01同core通过；AB-08可信失败/恢复；无未处理虚假结果；所有记录可追和可复算；评审rubric预先冻结。**只是研究设计与预期标准，尚未执行。**


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 11. G8 — Alpha 实施路线、资源与风险

> 计划建议，不是开发授权。详细数据 `evidence/roadmap.json`。规划区间低置信度、非报价/承诺；需 Human/预算确认后重估。

## 1. 阶段（从Alpha到后续）

|阶段|目标与交付|工期/人力（规划）|关键依赖与验收|主要风险|
|---|---|---|---|---|
|A0 决策/合同冻结|scope、预算、区域/审核/法务/数据政策；冻结AC-01/AR-01/rubric hash|2–3周，1–1.5 FTE（~3–5人周）|J关键Human决策/专业reviewer；scope signed；没有它不启动|悬置/人员不具名|
|A1 Design Core 基础|9对象契约，方法注册/runner，capability gateway，evidence/eval/decision/version最小闭环；internal2D/算术|6–8周，2.5–3.5 FTE（15–28人周）|契约/负例测试、独立代码审查、rollback exact、缺数据不PASS|over-schema、早期堆功能|
|A2 商业垂直切片 AC-01|AC-01完整决策包；≥2方案；自动checks+独立专业评审；成本/量/未知；变更+rollback|6–8周，3–4 FTE（18–32人周）|AB-01..06 gates、hard failures=0、专业reviewer通过|方案差异不实质/商业假设变事实/评审档期|
|A3 住宅泛化+隐藏/失败|AR-01同core通过；AB-07/08；最终报告/独立审查|4–6周，2–3 FTE（8–18人周）|同core无域schema fork；>=3 shared+2 residential methods；失败状态诚实|临时另写schema/隐藏题泄漏|
|P1 后Alpha适配/硬化（条件）|CP-SAT/2D/IFC/Blender按实验接入；真实试点；产品UX/权限|条件性，6–12周+|Alpha accepted；E-S1/E-G1等结果；额外预算/法务|过早内核/渲染/BIM泥潭|

**总计（A0–A3，规划）**：约 **18–26 周日历、44–83 人周**；直接外部费用约 **¥50,000–250,000**（专业Review、数据/许可、模型额度；低置信度，不含内部人力）。若全负荷假设¥6,000–15,000/人周，内部人力约¥264,000–1,245,000；**必须按实际组织费率替换，不是报价**。A0-A3后可暂停重估，不自动进入P1。

## 2. 依赖/并行/资源

```
A0 decisions → A1 core contracts/runtime → A2 commercial AC-01 → A3 residential/hidden → Alpha gate
                    ↘ E-S1/E-G1 early benchmark plan (can parallel with A1)
A2 needs independent professional reviewers + AC-01 fixture (already spec v0)
P1 only after Alpha and again Human/budget/legal.
```
- **必要人力**：产品/owner（1）、设计知识/评估研究（1–2）、后端/架构（1–2）、前端/报告（0.5–1）、独立专业审阅（外部）、数据/合规（外援）。不是一人全干。
- **外部资源**：2–3位注册/资深专业人士；有运营/商业数据者；真实客户试点（后Alpha）；许可/法务。无真实现场数据不伪装验证。
- **工具预算**：Alpha首选内部2D/直写确定性；CP-SAT/Shapely/IFC/Blender全部要实验+法务后才加。软件许可/数据/模型费预算占位但在J决策。
- **运行成本**：LLM/API/工具/存储/评审；小规模Alpha不会大，但没实测不能报精确成本。应先做A1小合同验证后按数据重估。
- **不启动A4/A2-1/A2-2/Viewer重构**；P1命名非旧编号；任何实施需Human新授权。

## 3. 风险/降级/停止

|风险|影响|缓解/停止|
|---|---|---|
|scope creep到全平台/BIM/几何|浪费、延误|只以AC-01/AR-01 gate；延迟清单；新模块需value/ROI|
|自评/旧答案泄漏|虚假成绩|独立盲评/冻结rubric/新fixture/隐藏变体；T2不作golden|
|知识/方法仍只是文档|无设计能力|方法必须runtime+经过VALIDATED+ACTIVE且isExecutable；非ACTIVE不可调用|
|没有真实数据/专家|不能证实工程/商业|A0即锁人；降级为provisional且诚实，不伪造|
|工具/依赖意外|延期/锁定|E-S1/E-G1尽早；baseline无依赖；fallback仅equivalent|
|专业责任/标准版本|误用/合规风险|地区可配置；签认链；不得宣称合规；legal review|
|预算/需求变化|中断|按阶段gate，不一次买大license/不臆造持续成本|

## 4. 暂缓能力及原因

自研B-Rep/CFD/FEM；完整BIM/IFC平台/Revit/Archicad全面接入；高保真渲染引擎；全领域知识库/大本体；自动规范审查/专业签章；真实经营预测/自动ROI；多Agent swarm/多租户SaaS/mobile。原因：非Alpha gate、需真实需求/数据/许可/专业，若提前做将消耗资源且引入风险。

## 5. 下一步推荐

**先不批准大开发**。若Human接受，下一最小工作包是 **A0 + A1 契约验证**（含E-S1/E-G1预注册，不依赖外部库上Alpha），用AC-01/AR-01实测能否闭环；然后A2/A3阶段gate。**本轮不授予该授权。**


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 12. 关键产品决策登记表

> 已固定（本轮不可改）：
- 商业空间设计是第一专业领域
- 住宅是第二专业领域/跨领域泛化
- 初期市场为中国大陆，规则地区/版本可配置
- 不改变：本轮只研究/定义，不开发/不合main/不部署/不启动A4/A2-1/A2-2/Viewer重构

**分类摘要**：evidence_ready_recommendation=10, human_choice=5, needs_real_data=2, needs_professional_confirmation=3, unknown_cannot_judge=2。重点：不要把所有问题推给Human；多数有默认建议，只有方向/预算/地域/责任要人确定。

|ID|类别|问题|建议/默认（无另行决策时）|Owner/时点|
|---|---|---|---|---|
| D-01 | evidence_ready_recommendation | Alpha的最小完整产品切片是什么？ | 采用本蓝图：新合成商业 AC-01 端到端决策包 + AR-01住宅泛化探针；不做知识平台/全BIM/几何内核。 | Product owner · A0 |
| D-02 | evidence_ready_recommendation | Design Core的九对象与边界是否采用？ | 采用：DesignKnowledge/Method/Intent/Execution/Evaluation/EvidenceRecord/EvaluationRecord/DecisionRecord/VersionRevision；DesignEvaluation=计划、EvaluationRecord=结果，不能混。 | Architecture/Product · A0 |
| D-03 | evidence_ready_recommendation | 哪些能力自研，哪些外调？ | 自研语义/知识/方法/意图/评价/证据/决策/版本/权限；外调几何内核/BIM/仿真/渲染/运营数据；布局/测量/预检协同且需实测验证。 | CTO/Product · A0 |
| D-04 | evidence_ready_recommendation | 版本/事务底层是否继续用已有MBP？ | Alpha继续以MBP为ProjectState/Revision/事务底座，Design Core外包设计对象，不重写MBP；旧实验代码不合main。 | Architecture · A0 |
| D-05 | evidence_ready_recommendation | Alpha是否立即接 CP-SAT/Shapely/IfcOpenShell/Blender？ | 不立即。Alpha只以内部2D/枚举/确定性validator为baseline；先按09 E-S1/E-G1等实测，无需求/无许可/无对照结果不引入。 | TechLead · A1/A2 |
| D-06 | evidence_ready_recommendation | Alpha是否做高保真渲染/BIM/IFC/几何B-Rep？ | 不做。2D+optional existing viewer；IFC/Blender/OCCT/Manifold/Rhino/Revit/ArchiCAD后置，真实需求+许可+E-01后再议。 | Product/Tech · A0 |
| D-07 | evidence_ready_recommendation | Agent Runtime是否上多Agent swarm？ | Alpha用单 Orchestrator + 独立validator/critic + 外部独立专业reviewer；多agent/multi-tenant后置。 | Architecture · A0 |
| D-08 | evidence_ready_recommendation | Alpha用真实项目数据吗？ | Alpha只用新合成fixtures AC-01/AR-01，非真实施工/营业；真实客户/运营作为后续B3条件；所有fixture不是旧B1答案。 | Product/Legal · A0 |
| D-09 | evidence_ready_recommendation | 商业“fit”/体验判断如何表达？ | 只作ADVISORY假设/问题+data need；不输出收入/转化预测，不把自评分当专业验收；任何商业选择Human/owner。 | Product · A0 |
| D-10 | evidence_ready_recommendation | 知识/方法如何避免变成死文档？ | 每个Knowledge/Method必须驱动AC-01/AR-01并具备执行契约/验证记录；未达到lifecycleState=ACTIVE且isExecutable的method不得运行或计为能力（F-01）。 | Research/Architecture · A0 |
| D-11 | human_choice | 是否批准 Alpha A0–A1 的立项、预算和人员？ | 建议只批准A0+ A1合同验证小包；A2/A3按阶段gate再放款；不许自动启动。 | Human/Sponsor · A0 |
| D-12 | human_choice | 目标地区/法律与标准版本的优先配置？ | 建议先中国大陆 + `jurisdiction=CN` domainpack，所有规则带region/version可配置；其他地区不硬编码。 | Human/legal · A0 |
| D-13 | human_choice | 是否给真实现场/运营数据与专业评审预算？ | 建议A0就锁定至少2–3位独立专业reviewer；真实测量/POS/租金数据后Alpha阶段再议；无预算则限制在合成fixture不能验证真实。 | Human · A0 |
| D-14 | human_choice | 数据隐私/模型供应商/知识版权政策？ | 默认本地/脱敏、最小外发；LLM/VLM provider需合同/数据协议；来源版权不可复制全文；用户数据/儿童信息特别保护。 | Human/Legal/DPO · A0 |
| D-15 | human_choice | 最终产品形态/首个客户与商业责任如何界定？ | 建议先专业reviewer-in-the-loop的决策支持，不用作签章/自动合规/收費承诺；具体客户/合同由Human决定。 | Human/Professional · A0 |
| D-16 | needs_real_data | AC-01/AR-01的fixture是否需要换成真实项目数据？ | Alpha保持合成fixture；真实现场测量/产权/结构/MEP/预算/运营数据另建B3，不把合成当真实；要用真数据需授权/测绘/专业。 | Site owner/Human · PostAlpha |
| D-17 | needs_real_data | 商业KPI（客流、停留、转化、客单、坪效、租金、人力、回本）如何测？ | 定义hypotheses + baseline + 数据采集/POS/观察/POE/对照，不能从设计几何推断；用真实数据验证后更新证据。 | Operations/Finance · PostAlpha |
| D-18 | needs_professional_confirmation | 结构/消防/疏散/无障碍/热舒适/采光/声学的结论谁签？ | 必须当地注册工程师/建筑师/技术审批按适用版本；Agent只做数据完整性/预检/问题清单，NOT_VERIFIED，不签。 | Licensed professionals/Authority · A1 onward |
| D-19 | needs_professional_confirmation | Alpha质量门槛/权重、专业盲评和验收协议谁定？ | 在A0由独立专业panel+Human与rubric pre-register（hash）；设计Agent/self-score不能定/替代；threshold是治理决定。 | Professional board/Human · A0 |
| D-20 | needs_professional_confirmation | 外部工具许可（Blender GPL/IfcOpenShell LGPL/OCCT/商业CAD等）？ | 采用前法务检查；adapter boundary，禁止将外部code/数据不经审查打包；本报告不法律意见。 | Legal/Procurement · A1+ |
| D-21 | unknown_cannot_judge | 外部软件真实API质量/价格/长期支持/接口稳定性？ | 未知；按09 E-S1/E-G1/E-IFC等实际验证；不凭宣传；保持替换能力。 | Partnership/Tech · A1+ |
| D-22 | unknown_cannot_judge | Alpha/未来客户愿意为专业设计决策付多少、责任边界？ | 现在无法判断；先做带专业review的pilot/访谈，不把生成能力当商业验证；按结果决定d4路线。 | Human/Business · PostAlpha |

**证据-ready推荐**并非已决：D-01..D-10应作为Alpha方案被审阅，Human是否批准见D-11。没有一项是开发授权。研究完成≠开发许可。


---

> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 13. A3-3 Findings 回应、一致性与自审

> 本文件记录 A3-4 对 F-01..F-05 的逐项回应、跨文档一致性检查和自审。**SELF_REVIEW_PASS 仅指本轮研究/架构/契约自审通过**，不代表实现、Alpha 验收或主线授权。机器检查 `evidence/consistency-checks.json`：**19/19 设计级结构检查通过**；它不验证实现/运行能力。

## 1. F-01..F-05 逐项回应

|Finding|回应|产物/证据|仍未解决（不掩盖）|
|---|---|---|---|
|**F-01 工具选型实证不足**|承认 A3-3只有文档/探测级证据。09清楚列“已实证边界/未测候选”：A3-4只做了环境探测，无CP-SAT/Shapely/IFC/Blender测试。给6个对照实验（E-S1/E-G1/E-IFC/E-R1/E-CU/E-M），same inputs、指标、停止规则、许可/成本；Alpha不依赖未测external，内部2D/枚举只是low-dependency baseline，不是性能优胜结论。|09；tool-validation-plan.json；environment-probe.json|外部对照实验尚未运行；无外部工具安装；未来结果可能改变建议；E-S1/E-G1为A1先决/并行|
|**F-02 DesignMethod 要执行契约不是schema文案**|定义完整 contract（schema/example）：identifier/version/source/domain/applicability/nonApplicability/input types/preconditions/steps with op+executor+toolCapability+outputKey+onFailure/toolCapabilities/outputs/quality/validation/failure/degradation/confidence/evidence/review/executionClass/lifecycleState/lifecycle。区分AUTO/需prof/ADVISORY/HUMAN；任何`DRAFT`或仅自然语言steps不得调用；Alpha10个seed均DRAFT/executable=false。|05；design-method.schema.json；design-method.example.json；design-method-registry.json|仅契约设计，无method runner实现；未做contract负例执行；T2 prototype不自动算Alpha方法|
|**F-03 商业空间要有可验证能力体系**|02给出CM1–CM8能力对象/输入输出/可验证性；明确几何可算 proxy vs 需客流/POS/用户/运营数据的指标；AC-01加入定位/客群/旅程/三线/展示/运营/成本假设与数据需求；商业结果只用hypothesis/POE，不预测。|02；evidence/benchmark-plan AB-01..06；AC-01；decision D-09/D-17|无真实商业/运营数据；CM1/CM3为advisory，CM4/5 precheck有限；Alpha不验证真实经营|
|**F-04 不要纯知识管理系统：Alpha必须端到端垂直切片**|Alpha定义以一个**新**商业AC-01完整决策包为核心gate（从需求→策略→方案→评价→证据→决策→版本→交付/迭代），AR-01为跨域探针；Knowledge/Method仅为AC-01/AR-01服务，没调用价值的Knowledge不进Alpha；自评/知识数量不作KPI。|00、01、08、10；benchmark AB-01..08；AC-01；D-01/D-10|Alpha未实现；端到端准入待独立reviewer；可能因资源/专业延期|
|**F-05 研究独立性/覆盖/限制及交叉验证**|明确：A3-3 subagents配额失败、lead单研究者、只web_search摘要/本地报告；A3-4亦为单研究者design。A3-3建议的独立专业panel/操作研究未完成。A3-4给出独立盲评/多来源/对照实验/隐藏变体/冻结rubric/审计，并在09/13局限中披露；不假冒“多专家共识”。|10/13；decision D-19；08 antiLeakage；09 limitations；A3-3 records|仍未完成独立专业评审/真实用户研究；A3-4的架构结论需ChatGPT/Human复核；不把自审当独立证据|

## 2. 8项自审检查

|检查|如何检查|结果/证据|
|---|---|---|
|**架构完整性**|G2的9对象全部在04/06/core-contracts同时出现；每条生命周期/边界/接口；07 runtime/G3/05 method/08 eval关系一致|PASS（见 consistency JSON）|
|**数据契约一致性**|9对象required fields/枚举；引用type/id/version；method schema vs core objects；所有关键ID links in schema|PASS（设计级）；无实现/DB验证|
|**专业能力覆盖**|G1 capability map 12项覆盖用户9类端到端能力；商业CM1–CM8；住宅共享/专属；F/G/技术/路线呼应|PASS（设计级）；部分为ADVISORY/PARTIAL/缺失；无过度声称|
|**商业空间端到端闭环**|AC-01从商业假设→program→**2+方案**→evaluations→evidence/decision→version→iteration→report；需专业/未知；未用旧B1答案|PASS（任务定义级）；未执行；无真实经营验证|
|**跨领域泛化**|AR-01同9对象/同runner/≥3共享+≥2住宅methods；own DomainPack；不另起schema；不同指标|PASS（设计级）；实现与运行仍待Alpha|
|**技术选型证据**|09只列已实证边界（env probe/T2 prototype）；未测none被写成validated；对照实验有same-input/metric/stop|PASS（证据边界明确）；实验NOT RUN；Alpha baseline不是质量优胜结论|
|**授权边界**|未改产品代码、未合main、未生产、不改旧JSON/469dirty/结构/A-B；仅docs/contracts/evidence/state（本轮）|PASS（交付前git检查）|
|**文档/引用完整性**|README链接全部存在；JSON parse；关键引用与源一致；G1–G8/F-01..05/12 required deliverables可定位|PASS；来源是研究级，未做外部工具实测|

## 3. 自审发现与修正（真实设计迭代）

- **避免“知识平台”诱惑**：A3-3的知识/方法/benchmark很丰富，Alpha易扩成文档系统；已把 Alpha 核心定为 AC-01 垂直切片，知识/方法只有服务任务和可执行时才进入gate（F-04）。
- **避免把DesignEvaluation/EvaluationRecord混用**：04/06明确DesignEvaluation=预注册计划/rubric，EvaluationRecord=单维度结果，DecisionRecord引用两者；不把结果回写rubric。
- **避免商业伪预测**：02/08/10把所有 sales/conversion/ROI 限为需真实数据；商业fit仅advisory；不能作为Alpha通过值。
- **避免“自建kernel”默认**：G5/09明确Alpha内部2D/枚举是low-dependency baseline，不是工具选型benchmark结论；external全部待实验。用户要求重新研究/不预设，已以E-S1/E-G1计划体现。
- **避免过度承诺跨域**：AR-01只作为探针，不宣称住宅产品；共享方法是机制复用证据，不是住宅专业能力完整。
- **范围/代价矛盾**：完整12能力/9对象+商业E2E+住宅+隐藏测试在18–26周很紧；已把它设计为**带gate的实施路线**且允许范围暂停，不承诺按时完成；如Human只批A0/A1，先contract验证。 
- **尚未修复**：没有实现/无工具实测/无真实数据/无独立专业评审；这些是Alpha前/中的外部依赖，不能靠文档补齐。

## 4. 当前状态与限制

- **SELF_REVIEW_PASS**：本A3-4研究/架构/契约/自审交付完成（文档级/设计级）；不是Product/Alpha validation。
- **BLOCKED_BY_HUMAN_DECISION**：批准A0/A1范围/预算/人员、地区/审核/数据/法务、D-11等。
- **BLOCKED_BY_EXTERNAL_DEPENDENCY**：真实现场/运营数据、专业评审/签认、外部工具实测/许可、真实客户。
- **NOT_AUTHORIZED**：产品开发/合main/生产部署/A4/A2-1/A2-2/Viewer重构/真实项目改动。
- 其他限制：research单lead、仅本地证据+公开文档（A3-3来源台账）；没有实际用户访谈/结构/环境/商业实验；Alpha fixture是合成；禁止当实际工程/商业/法规依据。


---

## A3-4-FR addendum（2026-12-21，仅追加）

- 本文件中的 **A3-3 F-01..F-05 回应** 是上一轮 findings 的回应，**不是**独立审查新提出的 A3-4-FR F-01/F-02/F-03。新审查 label 在新目录统一用 `A34-FR-F-01..03`；原始文字保留在 `../A3-4-FR_2026-12-21/evidence/findings-register.json`（closed=false / acceptanceRecorded=false）。不要再把两轮编号混用。
- 文中“19/19 结构一致性”是 **A3-4 原版（b63e33b）** 的文档级检查历史记录，不是本轮FR修正的验证。FR修正后的复核见 `../A3-4-FR_2026-12-21/evidence/consistency-checks-fr.json` 与 `05_IMPACT_AND_CONSISTENCY.md`。
- 本轮仍为设计/契约 only，无实现、无工具实测、无真实数据/专业评审。A3-4 产品方向/架构原则/验证任务目标不变；F-01/F-02/F-03修正等待独立复审。 
