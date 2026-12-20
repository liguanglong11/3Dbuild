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
