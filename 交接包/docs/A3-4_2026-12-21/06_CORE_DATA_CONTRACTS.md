# 06. 核心数据模型与契约（C-01..C-09）

> Canonical source: `evidence/core-contracts.json`（字段/枚举/不变量）；`evidence/design-method.schema.json` 和 `.example.json` 为 G3 合同。本文给人类可读总览。**这是Alpha设计契约，不是已实现的数据库/产品schema**；与04对象名/07 API/08评价/10任务一致。

## 1. 规范枚举（不得各自发明）

- `evidenceGrade`: `A`, `B`, `C`, `D`
- `requirementStatus`: `CONFIRMED`, `SOURCE_VERIFIED`, `PROPOSED_TEST_ASSUMPTION`, `UNKNOWN`, `CONFLICT`
- `evaluationStatus`: `PASS`, `FAIL`, `NOT_VERIFIED`, `ASSUMPTION_BASED`, `NOT_APPLICABLE`
- `executionStatus`: `PLANNED`, `RUNNING`, `WAITING_INPUT`, `WAITING_REVIEW`, `PARTIAL`, `SUCCEEDED`, `FAILED`, `BLOCKED`, `CANCELLED`
- `executionClass`: `AUTO_CHECK`, `AUTO_WITH_GATE`, `PROFESSIONAL_CONFIRMATION`, `ADVISORY_ONLY`, `HUMAN_APPROVAL_REQUIRED`
- `implementationState`: `SPEC_ONLY`, `PROTOTYPE`, `TESTED`, `VALIDATED`
- `evaluatorType`: `AUTO_DETERMINISTIC`, `PROFESSIONAL_REVIEW`, `USER_REVIEW`, `OPERATIONAL_DATA`, `BLIND_PROFESSIONAL`
- `methodLifecycle`: `DRAFT`, `REVIEWED`, `IMPLEMENTED`, `VALIDATED`, `ACTIVE`, `DEPRECATED`
- `recordStatus`: `DRAFT`, `PROPOSED`, `REVIEWED`, `APPROVED`, `SUPERSEDED`, `REJECTED`, `WITHDRAWN`

**两种状态不能混**：`executionStatus` is run lifecycle；`evaluationStatus` is evaluation result；`requirementStatus` is input truth/assumption；`implementationState` is method maturity；`evidenceGrade` is evidence quality. 不能用“PASS”代替“已确认”。

## 2. 9对象字段快照

| 对象 | ID前缀 | 必填/核心字段 | 状态生命周期 |
|---|---|---|---|
| **DesignKnowledge** | `dk_` | id, version, domain, knowledgeClass, statement, applicability, nonApplicability, sourceRefs, evidenceGrade, jurisdiction, reviewStatus, reviewerRefs, createdAt, supersedes? | DRAFT → REVIEWED → ACTIVE → DEPRECATED |
| **DesignMethod** | `dm_` | id, name, version, domain, purpose, sourceRefs, applicability, nonApplicability, inputSchema, preconditions, steps, toolCapabilities, outputSchema, qualityRequirements, validationRuleRefs, failurePolicies, degradationPolicy, confidencePolicy, evidenceRequirements, reviewRequirement, executionClass, implementationState, active, reviewerRefs | DRAFT → REVIEWED → IMPLEMENTED → VALIDATED → ACTIVE → DEPRECATED |
| **DesignIntent** | `di_` | id, version, projectId, baseRevisionRef, title, goal, requirements, objectives, constraints, variables, acceptanceCriteria, evidencePolicy, deliverables, allowedToolCapabilities, budgetLimits, status, createdBy, createdAt | DRAFT → REVIEWED → FROZEN_FOR_RUN → SUPERSEDED |
| **DesignExecution** | `dx_` | id, version, intentRef, plan, selectedMethodRefs, rejectedMethodReasons, runStatus, steps, toolCallRefs, outputCandidateRefs, budgetUsed, modelRefs, startedAt, finishedAt?, errorRefs? | PLANNED → RUNNING → WAITING_INPUT → WAITING_REVIEW → SUCCEEDED → PARTIAL → FAILED → BLOCKED → CANCELLED |
| **DesignEvaluation** | `de_` | id, version, scope, candidateRefs, rubricVersion, dimensions, hardGates, evaluatorPlan, preRegisteredAt, status, createdBy | DRAFT → PRE_REGISTERED → ACTIVE → CLOSED → SUPERSEDED |
| **EvaluationRecord** | `er_` | id, evaluationRef, candidateRef, revisionRef, dimensionId, methodRef, status, observedValue, unit, threshold, evidenceRefs, evaluator, inputsHash, evaluatedAt, limitations | ISSUED → SUPERSEDED_BY_NEW_RECORD |
| **EvidenceRecord** | `ev_` | id, claim, source, evidenceGrade, domain, jurisdiction, applicability, recordedAt, recordedBy, confidence, reviewStatus, validUntil? | PROPOSED → REVIEWED → ACTIVE → DEPRECATED |
| **DecisionRecord** | `dec_` | id, version, intentRef, decisionType, candidateRefs, chosenCandidateRef?, rationale, criteriaRefs, rejectedReasons, residualRisks, unknownRefs, owner, approverRefs, conditions, resultRevisionRef?, createdAt, supersedes? | PROPOSED → REVIEWED → APPROVED → DEFERRED → REJECTED → SUPERSEDED |
| **VersionRevision** | `rev_` | id, parentRevisionRef?, stateHash, changeSetRef, createdAt, createdBy, status, linkedRecords, commitMessage, approvalRefs?, revertOf? | DRAFT → COMMITTED → REVERTED → SUPERSEDED |

## 3. 关系（有向，以 id+version 引用）

- `DesignMethod` --uses--> `DesignKnowledge`
- `DesignIntent` --selects--> `DesignMethod`
- `DesignExecution` --instantiates--> `DesignIntent`
- `DesignExecution` --calls--> `ToolCapability`
- `DesignEvaluation` --evaluates--> `Candidate/Revision`
- `EvaluationRecord` --belongs to--> `DesignEvaluation`
- `EvaluationRecord` --cites--> `EvidenceRecord`
- `DecisionRecord` --selects/rejects--> `Candidate`
- `DecisionRecord` --cites--> `EvaluationRecord,EvidenceRecord`
- `VersionRevision` --contains snapshot of--> `State + linked records`
- `EvidenceRecord` --can be source for--> `DesignKnowledge,EvaluationRecord,DecisionRecord`

## 4. 统一约束（design-wide）

- **不可变性和版本化**：EvaluationRecord / EvidenceRecord / DecisionRecord / VersionRevision 签发后不可改；修正=superseded_by新记录。DesignIntent的任何需求变动产生新version，Execution绑定intent version。
- **明确引用**：`ref` 必须包含对象类型+id+version；不能用“current”隐式指针；引用完整性校验必做。
- **revision绑定**：每个候选、事实、评估、决定须能追到 base revision/changeSet/commit；commit由VersionRevision统一管。
- **evidence/claim**：任何断言（包括"总面积为X"）必须有EvidenceRecord或明确的输入/状态；没有证据就不能用确定性语言；`UNKNOWN`不能自动变0。
- **evaluator独立性**：EvaluationRecord需evaluator.type+id+independence；设计者为唯一评价者→不得作为独立验证。
- **gate**：`DecisionRecord` 专业/商业/预算影响需`approverRefs`/roles/conditions；provisional不得被当成批准。
- **数值/单位**：unit必填，unit conversions有来源；面积/长度/金额与来源精度/容差记录。
- **未知**：`UNKNOWN`不等于`NOT_APPLICABLE`；不确定结果可正常是NOT_VERIFIED/ASSUMPTION_BASED；缺数据时禁止填默认（缺失与不适用分开）。
- **GDPR/PII/商业数据边界**：隐私/敏感数据标记、最小必要、访问角色，并随项目数据在证据处记录（Alpha design-level）。
- **回滚**：只能通过MBP补偿revision，不删除旧记录；回滚后所有后续refs指明新id/supersedes链。
- **不允许**：LLM直接写Evidence/EvaluationRecord并自证；tools直接写current state；旧A3-1S/T2布局/参数作为benchmark答案或golden。

## 5. 关键对象细节（Alpha required）

- **DesignIntent.requirementItem** fields: id,text,metric?,threshold?,unit?,status,sourceRefs,owner,priority,rationale?; `status∈requirementStatus`。每个requirement应有owner；未确认=PROPOSED/UNKNOWN而非默认。
- **DesignEvaluation.dimensionItem**: dimensionId,name,metric,methodRef,unit,threshold,hardGate,evidenceRequirement,evaluatorTypes,weight?; 在首次候选前 pre-register；不得后改权重。
- **EvidenceRecord.source**: type,title,publisher,urlOrRef,versionOrDate,accessedAt,locator?; gradeA/B/C/D; `validUntil` optional; conflict explicit.
- **EvaluationRecord.evaluator**: type,id,independent,qualification?,conflictOfInterest?; must not self-evaluate only.
- **DesignExecution** includes `plan`,`selectedMethodRefs`,`rejectedMethodReasons`,`runStatus`,`steps`,`toolCallRefs`,`outputCandidateRefs`,`budgetUsed`,`modelRefs`,`startedAt`,`finishedAt?`,`errorRefs?`; execution may not modify canonical state.
- **DecisionRecord** includes `decisionType` (provisional|approved|deferred|rejected|withdrawn), `chosenCandidateRef?`, `rationale`, `criteriaRefs`, `rejectedReasons`, `residualRisks`, `unknownRefs`, `owner`, `approverRefs`, `conditions`, `resultRevisionRef?`。
- **VersionRevision** includes id,parentRevisionRef?,stateHash,changeSetRef,createdAt,createdBy,status,linkedRecords,commitMessage,approvalRefs?,revertOf?; content-bound revision, acyclic parent.

## 6. 引用/一致性检查（Alpha定义）

1. 未定义 type/枚举/enum值：拒绝。
2. 所有ID引用base object/version存在；links require type/id/version.
3. 每个EvaluationRecord有 >0 evidenceRefs except auto deterministic where inputsHash+method+validation output refs足够；notes解释。
4. 每个PASS有methodRef+input hash+validator + non-self evaluator (auto okay for deterministic).
5. 每个Decision候选ref在intent+execution；selected/rejected均有条目。
6. VersionRevision.linkRecords必须包含已commit的决策/评估/evidence id；hash一致。
7. 未解决UNKNOWN不能出现在PASS的required gate中（scope之外可NOT_APPLICABLE）。
8. `provisional` decision不可作为purchase/construction authorization。
9. T2/A3-1S old outputs/revision cannot be included as benchmark golden (isolation).
10. schema DRAFT/contract; no claim implemented.

## 7. 与 G3/G6/G7 接口一致性

- G3 method schema links to 9 objects by `sourceRefs`, `toolCapabilities`, `validationRules`, `reviewRequirement`; method execution writes DesignExecution/EvaluationRecord/EvidenceRecord, never `DesignKnowledge`/Decision without review.
- G6 Benchmark records point to `taskId`, fixture hash+rubric version; result `EvaluationRecord` references candidate+revision; reviewer blindness metadata kept.
- G7 AC-01/AR-01 use only these 9 objects; no separate domain core schema; domain-specific fields live inside typed `domainPack` attributes under `DesignIntent`/derived candidates, not top-level divergence.
- 07 runtime APIs shape inputs/outputs exactly these contracts; no tool can mutate records bypassing version/policy.

## 8. 待落实（不是本轮实现）

JSON Schema full for each object/validation script/DB indexes/events not implemented; Alpha implementation should generate via migrations; `core-contracts.json` is the authoritative design subset, not a substitute for full JSON Schema validation.
