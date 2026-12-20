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
