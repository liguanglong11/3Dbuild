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
