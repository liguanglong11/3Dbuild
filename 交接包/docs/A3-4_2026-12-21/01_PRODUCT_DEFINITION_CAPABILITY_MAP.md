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
