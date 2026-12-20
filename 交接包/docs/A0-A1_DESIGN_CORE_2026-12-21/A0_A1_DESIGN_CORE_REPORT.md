# MAIBuild A0 + A1 — Design Core Foundation — 完整交付报告

> A0 architecture freeze + A1 controlled foundation implementation. Base main 0397dff. Status SELF_REVIEW_PASS for this batch; next stage BLOCKED_BY_HUMAN_DECISION; beyond authorization NOT_AUTHORIZED.


---

# MAIBuild — A0 + A1 Design Core Foundation (2026-12-21)

> **本轮授权**：Human 已授权 A0 Architecture Freeze + A1 Foundation Implementation。交付是 Human 最终验收的候选；**A1 完成后不得自动启动 AC-01、AR-01 或后续阶段**。
> **Final status**：`SELF_REVIEW_PASS`（仅 A0+A1 实现/测试/自审）；下一阶段 `BLOCKED_BY_HUMAN_DECISION`；未授权后续产品任务/部署 `NOT_AUTHORIZED`。A1 只实现受控 foundation，不是 AC-01/Alpha 设计产品。

## 交付索引

1. [00_A0_ARCHITECTURE_FREEZE.md](00_A0_ARCHITECTURE_FREEZE.md) — A0 冻结：9对象、生命周期（含 F-06 完整38个非法转换集合）、五字段、证据/评价/决策/版本、Agent边界、A1范围 vs 延后。
2. [01_A1_IMPLEMENTATION_REPORT.md](01_A1_IMPLEMENTATION_REPORT.md) — A1 实现（设计对象、Registry/Runner、Evidence/Evaluation/Decision、Version/rollback、权限/idempotency）。
3. [02_A1_VERIFICATION_REPORT.md](02_A1_VERIFICATION_REPORT.md) — 场景 A–H、负面/故障注入、全量回归、证据。
4. [03_TECHNICAL_CHOICES_AND_DEVIATIONS.md](03_TECHNICAL_CHOICES_AND_DEVIATIONS.md) — 选型理由/替代/限制，与 A3-4/A3-4-FR 的差异。
5. [04_SELF_REVIEW_AND_LIMITATIONS.md](04_SELF_REVIEW_AND_LIMITATIONS.md) — 自审清单、发现并修正的问题、已知限制、下一阶段建议。
6. 合并版 [A0_A1_DESIGN_CORE_REPORT.md](A0_A1_DESIGN_CORE_REPORT.md)。

## 机器证据

- `evidence/tests.tap` — 最终 `node --test test/*.test.mjs`，**110/110 pass、0 fail**（97 个既有 + 13 个新）。
- `evidence/scenarios.json` — 由 A1 实现实际运行生成的场景 A/B/C/D/E/F/G/H 关键结果。
- `evidence/lifecycle-state-machine.frozen.json` — 与代码 `mbp/design-core/contracts/lifecycle-state-machine.json` 字节一致的冻结副本（F-06 精确非法集合）。
- `evidence/contract-checklist.json` — 本轮验收/边界检查清单。
- `evidence/freeze-manifest.json` — 冻结契约/代码/测试文件 SHA-256。

## 代码位置

- `mbp/design-core/core.mjs` — `DesignCore` state store、registry、runner、evidence/evaluation/decision、revision/rollback；`DesignCoreError` 在 `errors.mjs`；`utils.mjs`；`builtins.mjs`；`index.mjs`。
- `mbp/design-core/contracts/lifecycle-state-machine.json` — 唯一 F-06 合法/非法状态机（代码导入）。
- `mbp/test/20_design_core_a0_contracts.test.mjs`（5 tests）、`21_design_core_a1_scenarios.test.mjs`（8 tests）、`design-core-helpers.mjs`。
- 既有 MBP 测试/实现没有被替换；仅修复一个**既有测试 helper 的共享临时报告路径竞争**（见自审）。


---

# A0 — Design Core Architecture Freeze (2026-12-21)

> **Frozen for A1 implementation.** Baseline main `0397dffb3c434752b39d6c04fd1f7aa8b98414e6` (after A3-4-FR). Source of truth is code path `mbp/design-core/contracts/`; human-readable freeze is this directory. No external geometry/LLM/BIM dependency. **This freeze authorizes only A0+A1, not AC-01/AR-01 or later phases.**

## 1. Product/architecture boundary fixed by this freeze

- MAIBuild Design Core = design semantics/decisions/evidence/version platform, not CAD UI or rendering tool. A1 implements only a controlled foundation: object persistence, method lifecycle/gates, an explicitly bounded Runner executing real deterministic method steps, evidence/evaluation/decision and revision/rollback.
- **No AC-01 commercial design solution or AR-01 residential task** is produced. `dm.area_range_feasibility.v1` is an arithmetic feasibility method used to exercise the Core; it makes no site/geometry/professional/regulatory/business claim.
- No external tool integration (Blender/OCCT/IFC/etc.), no LLM call, no network, no mutation of existing MBP state. Design Core is a standalone persistent store; existing MBP is untouched. Reuse is limited to its atomic-file-write helper (code-verified).
- The store is not production Vena JSON, not the A3-2 experiment branch, not an Alpha product UI. Deferred items are listed in §8.

## 2. Nine core objects (frozen A1 shapes)

All records carry an ID, `schema`, exact `revisionRef` (except revision manifest), and creation metadata, returned as deep copies. Requirements are typed fields inside DesignIntent for A1 (no separate Requirement object). Fields below are the actual implemented contract; code: `mbp/design-core/core.mjs` + `mbp/design-core/contracts/`.

| Object | Storage / key | Required fields (A1 actual) | Relations & invariants |
|---|---|---|---|
| **DesignKnowledge** | `records.knowledge[dk_*]` | id, schema='maibuild/design-core/DesignKnowledge/1', knowledgeClass K1..K8, statement, domain, jurisdiction, reviewStatus, sourceRefs[], evidenceGrade A–D, applicability, nonApplicability, createdAt, createdBy, revisionRef, version=1 | persists knowledge, does not auto-retrieve/execute it. Records immutable via add/revision. |
| **DesignMethod** | `records.methods[id=dm.*]` | id, name, version, domain[], purpose, sourceRefs[], evidenceGrade, applicability[], nonApplicability[], inputSchema, preconditions[], steps[], toolCapabilities[], outputSchema, qualityRequirements[], validationRules[], failurePolicies[], degradationPolicy, confidencePolicy, evidenceRequirements[], reviewRequirement, executionClass; registry adds schema, lifecycleState, lifecycleHistory[], gateRecords{}, createdBy, createdAt, revisionRef | **lifecycleState only authority**; contract except lifecycle/gates is immutable for a version. Steps require id/op/executor/toolCapability/outputKey/onFailure; every step capability must be listed in toolCapabilities. Changed semantics = new method version (DRAFT). |
| **DesignIntent** | `records.intents[di_*]` | id, schema, title, goal, domain, inputs?, evidenceRefs?[], constraints?, objectives?, acceptanceCriteria?, methodId?, notes?, version, status, createdBy, createdAt, updatedAt, revisionRef, frozenAt/frozenBy? | status DRAFT→FROZEN_FOR_RUN; `reviseIntent` creates version n+1 same id, status DRAFT, same store id, supersedesVersion; Runner accepts only FROZEN_FOR_RUN. |
| **DesignExecution** | `records.executions[dx_*]` | id, schema, intentRef{id,version}, methodRef{id,version,lifecycleState}, actor, inputsHash, inputsSnapshot, inputEvidenceRefs[], stepResults[], outcome, createdAt, revisionRef | outcome is the five-field aggregate plus summary/missingRequirements/limitations/evaluationRecordRefs/evidenceRefs. Created for normal, blocked, failed, timeout, cancelled attempts. Capabilities never write canonical state. |
| **DesignEvaluation** | `records.evaluations[de_*]` | id, schema, rubricVersion, dimensions[] (dimensionId/name/metric/threshold/evaluatorType), status='PRE_REGISTERED', preRegisteredAt, createdBy, createdAt, revisionRef | Frozen plan before candidate exposure. A1 auto uses first planned dimension; extra dimensions use explicit `recordEvaluation` by independent reviewer. |
| **EvidenceRecord** | `records.evidence[ev_*]` | id, schema, claim, source{type,title,publisher,urlOrRef,versionOrDate,accessedAt}, evidenceGrade A–D, domain, jurisdiction, applicability, confidence, reviewStatus, recordedAt, recordedBy, revisionRef, contentHash; validUntil? | claim-scoped, content-hashed, immutable. `addEvidence` validates source/grade. Run input/provenance evidence recorded. evidenceGrade ≠ evidenceStatus. |
| **EvaluationRecord** | `records.evaluationRecords[er_*]` | id, schema, evaluationRef(plan), candidateRef(execution), revisionRef, dimensionId, methodRef, evaluationStatus, resultStatus, evidenceStatus, errorCode, observedValue, unit, threshold, evidenceRefs[], evaluator{type,id,independent}, inputsHash, evaluatedAt, executionRef, limitations[], createdBy? | Issued immutable. One record per dimension; no averaging. PASS requires SUFFICIENT evidence; missing evidence never PASS. Manual recordEvaluation requires planned dimension + existing evidence + evaluator identity. |
| **DecisionRecord** | `records.decisions[dec_*]` | id, schema, version, intentRef, executionRef, candidateRefs[], chosenCandidateRef, decisionType PROVISIONAL/APPROVED etc, rationale, criteriaRefs[], evaluationRefs[] (record ids), rejectedReasons[], residualRisks[], unknownRefs[], owner, approverRefs[], conditions[], resultRevisionRef, createdAt, createdBy, revisionRef, supersedes? | designer/system `proposeDecision` always PROVISIONAL. Only independent APPROVER via `approveDecision` creates a new superseding APPROVED record; same actor cannot self-approve. Never auto-upgrade. `traceDecision` walks decision→evaluation/evidence/execution/method/intent/input. |
| **VersionRevision** | `revisions[rev_*]` + snapshot | id, schemaVersion=1, parentRevisionRef, stateHash, changeSetRef, createdAt, createdBy, status COMMITTED, linkedRecords[], commitMessage, approvalRefs[], revertOf, ordinal, changeSet{id,parent,added,removed,changed} | every mutation is one atomic write after success; currentRevisionId points latest. stateHash = sha256(canonical records snapshot). Rollback creates NEW compensating revision exactly equal to target snapshot (revertOf=target), keeps history/snapshots. stale baseRevisionRef rejected. Old revisions never deleted. |

**Immutable/compatibility**: records only modified via lifecycle gates for DesignMethod and versioned DesignIntent; old snapshots accessible via `getSnapshot(revisionId)`. Store schema `maibuild/design-core-store/1`; unknown schema rejected `E_STORE_SCHEMA`. Lifecycle contract schema `maibuild/design-core/lifecycle-state-machine/1`. No implicit migration; future incompatible schema needs explicit migration (not implemented in A1).

## 3. DesignMethod lifecycle — single authority (F-01-FR; F-06 resolved in A0)

- **`lifecycleState` is the only writable lifecycle authority.** `implementationState` is not a field of registry/method objects (legacy import hint only in future importer). `active` is not an independent field; `core.executionEligibility(id)` is read-only: lifecycleState ACTIVE + current ACTIVE gate validUntil + VALIDATED gate + required capabilities registered/active + step bindings.
- States: DRAFT → REVIEWED → IMPLEMENTED → TESTED → VALIDATED → ACTIVE → DEPRECATED. Any nonterminal→DEPRECATED allowed with deprecation ref; DEPRECATED terminal. **No skip/backward/self/implicit transitions.**
- On failed gate: throw `E_METHOD_STATE_TRANSITION`/`E_METHOD_GATE_EVIDENCE_REQUIRED`, state unchanged (no revision). Missing gate fields block before write. Review/test/validation actor differs from method author (`E_NOT_INDEPENDENT`); role gate enforced (`E_PERMISSION`).
- **F-06 exact illegal set**: canonical `mbp/design-core/contracts/lifecycle-state-machine.json` lists **all 7×7−11 = 38 illegal pairs**, not examples. SHA-256: `3406f522eccdf7584c3e789d65f87727791da26be09d47640595d5d0fbba4eba`. Doc copy `evidence/lifecycle-state-machine.frozen.json` is byte-identical; docs/tests/JSON checks use this exact set and compare pairs (not only counts). A3-4-FR's earlier 10 illustrative pairs are a subset only, superseded for A0/A1 by this complete set.
- Allowed transitions:

| from | to | gate | allowed roles | required gate fields |
|---|---|---|---|---|
| DRAFT | REVIEWED | content_review | REVIEWER, ADMIN | evidenceRefs, reviewRef |
| REVIEWED | IMPLEMENTED | implementation_binding | DESIGNER, ADMIN | implementationRef |
| IMPLEMENTED | TESTED | contract_tests | REVIEWER, ADMIN | testRefs |
| TESTED | VALIDATED | independent_validation | REVIEWER, ADMIN | validationRef |
| VALIDATED | ACTIVE | activation | APPROVER, ADMIN | activationRef, validUntil, scope |
| DRAFT | DEPRECATED | deprecation | APPROVER, ADMIN | deprecationRef |
| REVIEWED | DEPRECATED | deprecation | APPROVER, ADMIN | deprecationRef |
| IMPLEMENTED | DEPRECATED | deprecation | APPROVER, ADMIN | deprecationRef |
| TESTED | DEPRECATED | deprecation | APPROVER, ADMIN | deprecationRef |
| VALIDATED | DEPRECATED | deprecation | APPROVER, ADMIN | deprecationRef |
| ACTIVE | DEPRECATED | deprecation | APPROVER, ADMIN | deprecationRef |

Illegal set (38 pairs, exact; every other ordered state pair including same-state):
```
DRAFT→DRAFT
DRAFT→IMPLEMENTED
DRAFT→TESTED
DRAFT→VALIDATED
DRAFT→ACTIVE
REVIEWED→DRAFT
REVIEWED→REVIEWED
REVIEWED→TESTED
REVIEWED→VALIDATED
REVIEWED→ACTIVE
IMPLEMENTED→DRAFT
IMPLEMENTED→REVIEWED
IMPLEMENTED→IMPLEMENTED
IMPLEMENTED→VALIDATED
IMPLEMENTED→ACTIVE
TESTED→DRAFT
TESTED→REVIEWED
TESTED→IMPLEMENTED
TESTED→TESTED
TESTED→ACTIVE
VALIDATED→DRAFT
VALIDATED→REVIEWED
VALIDATED→IMPLEMENTED
VALIDATED→TESTED
VALIDATED→VALIDATED
ACTIVE→DRAFT
ACTIVE→REVIEWED
ACTIVE→IMPLEMENTED
ACTIVE→TESTED
ACTIVE→VALIDATED
ACTIVE→ACTIVE
DEPRECATED→DRAFT
DEPRECATED→REVIEWED
DEPRECATED→IMPLEMENTED
DEPRECATED→TESTED
DEPRECATED→VALIDATED
DEPRECATED→ACTIVE
DEPRECATED→DEPRECATED
```

Gate record `gateRecords[to]`: from,to,gate,actorId,at,revisionRef,evidence fields,transitionId. `lifecycleHistory` records successful transitions. Required fields validated generically; independence, role, future `validUntil` and nonempty `scope` for ACTIVE checked. A1 does not validate semantic truth of review evidence—reviewer accountability is recorded, not fabricated.

## 4. Result semantics (F-02-FR, implemented)

`DesignExecution.outcome` always carries:
- `executionStatus`: PLANNED/RUNNING/SUCCEEDED/INCOMPLETE/WAITING_INPUT/WAITING_REVIEW/BLOCKED/FAILED/CANCELLED
- `evaluationStatus`: PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE
- `resultStatus`: FEASIBLE/FEASIBLE_CONDITIONAL/INFEASIBLE/UNDETERMINED/PENDING_PROFESSIONAL/NOT_APPLICABLE
- `errorCode`: null or stable diagnostic code (E_DESIGN_INFEASIBLE/E_TIMEOUT/E_INPUT_INCOMPLETE/E_INPUT_INVALID/E_TOOL_UNAVAILABLE/E_TOOL_ERROR/E_EVIDENCE_REQUIRED/E_CANCELLED/E_METHOD_NOT_ACTIVE/E_METHOD_NOT_EXECUTABLE/E_PERMISSION/...); non-null does not imply runtime failure
- `evidenceStatus`: SUFFICIENT/PROVISIONAL/INSUFFICIENT/AWAITING_REVIEW/NOT_APPLICABLE

Frozen combos: normal feasible=SUCCEEDED+PASS+FEASIBLE+null+SUFFICIENT; normal no-solution=SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE+SUFFICIENT; timeout=INCOMPLETE+NOT_VERIFIED+UNDETERMINED+E_TIMEOUT+INSUFFICIENT; missing input=WAITING_INPUT+NOT_VERIFIED+UNDETERMINED+E_INPUT_INCOMPLETE+INSUFFICIENT; invalid/precondition/tool unavailable=BLOCKED+NOT_VERIFIED+UNDETERMINED+corresponding code+INSUFFICIENT; tool crash=FAILED+...E_TOOL_ERROR; professional pending=WAITING_REVIEW+NOT_VERIFIED+PENDING_PROFESSIONAL+E_PROFESSIONAL_REVIEW_REQUIRED+AWAITING_REVIEW; cancelled=CANCELLED+NOT_VERIFIED+UNDETERMINED+E_CANCELLED+INSUFFICIENT. Never convert execution/infra status into design FAIL except a valid normal no-solution proof.

## 5. Evidence/evaluation/decision relationships

- DesignExecution → outcome.evaluationRecordRefs[] → EvaluationRecord → evaluationRef plan + evidenceRefs[] → EvidenceRecord, and executionRef back to execution. Evidence from inputs.evidenceRefs resolved via store; missing evidence → NOT_VERIFIED/E_EVIDENCE_REQUIRED (not PASS).
- DecisionRecord.evaluationRefs[] are EvaluationRecord ids in A1 (not plan ids); criteriaRefs[] may hold plan ids. Decisions require existing evaluation records and execution. `traceDecision` returns decision/evaluationRecords/evidenceRecords/execution/method/intent/inputs. `method` is current record; `execution.methodRef` carries version/lifecycle at run.
- EvaluationRecord.evaluator.independent flagged; automatic deterministic runner is independent:false (deterministic check, not human review). Professional/manual evaluation by REVIEWER does not become an approval decision. Decision owner/approver distinct; approvals append new record; old PROVISIONAL remains.

## 6. Version/transaction/rollback semantics

- Every mutating API commits one revision atomically via `_commit`: clone, mutate, diff, sha256 canonical snapshot, store snapshot + revision metadata, atomic write `<dir>/design-core.json`. On throw nothing written. In-flight async run that sees current revision changed -> E_REVISION_STALE.
- Revisions store full snapshot separately (`getSnapshot(revId)`), parent, changeSet added/changed/removed arrays and linkedRecords. No deletion of history. Rollback to target snapshot creates new revision with revertOf=target and copies target records exactly; stateHash equals target. Stale base ref fails. Idempotency ledger lives outside snapshots (not restored by rollback) to prevent replay side effects.
- Single-writer per instance; no multi-process lock in A1. Async run guards revision before commit. This is a controlled store, not a DB or distributed transaction system. No production durability claim beyond atomic write.

## 7. Agent/tool/API boundary frozen for A1

Exports (`mbp/design-core/index.mjs`, class `DesignCore`):
- read: getCurrentRevision, getRevision, getHistory, getSnapshot, getMethod, listMethods, executionEligibility, getIntent, getExecution, getEvaluationPlan, getEvaluationRecord, getEvidence, listEvidence, getDecision, getKnowledge, traceDecision, getCapability, listCapabilities, eligibleMethods.
- write: addKnowledge, addEvidence, registerMethod, transitionMethod, createIntent, freezeIntent, reviseIntent, createEvaluationPlan, recordEvaluation, runIntent, runMethod, proposeDecision, approveDecision, rollback, registerCapability.
- `runMethod({intentId,methodId,evaluationPlanId,inputs,actor,idempotencyKey,baseRevisionRef?,timeoutMs?,signal?})` async returns `{ok,idempotentReplay,execution,evaluationRecords,error?,revision}`. Blocked attempts are recorded DesignExecutions with explicit error, not silently thrown. API errors are `DesignCoreError {code,message,details,hint}`.
- Actor = `{id,roles[]}`; roles DESIGNER/REVIEWER/APPROVER/ADMIN (ADMIN superuser for permissions but cannot bypass independence). `idempotencyKey` mandatory; same key+same request returns existing execution (same id/no new revision), same key+different request E_IDEMPOTENCY_CONFLICT. Capability registry is process-bound: built-ins imported by code; `registerCapability` for explicit handlers. Handler never serialized to state—A1 doesn't pretend persisted handler code.
- Errors: E_INPUT_INCOMPLETE→WAITING_INPUT; E_INPUT_INVALID/E_PRECONDITION_FAILED/E_TOOL_UNAVAILABLE/E_CAPABILITY_MISMATCH→BLOCKED; E_TIMEOUT/E_BUDGET_EXHAUSTED→INCOMPLETE; E_TOOL_ERROR→FAILED; E_CANCELLED→CANCELLED; E_METHOD_NOT_ACTIVE/E_METHOD_NOT_EXECUTABLE/E_PERMISSION/E_REVISION_STALE/E_IDEMPOTENCY_CONFLICT thrown or recorded per above. No silent fallback/auto PASS.
- Version compatibility: store schema1 only; unknown schema E_STORE_SCHEMA. No implicit migration. Future incompatible change needs explicit migration (not implemented).
- `runIntent` selects eligible ACTIVE executable method matching intent domain/generic; `runMethod` explicit for controlled tests. ADVISORY_ONLY cannot be executed as automatic verdict (blocked E_METHOD_NOT_EXECUTABLE).

## 8. A1 scope vs deferred

**In this round**: nine-object persistence; registry/lifecycle/gates/eligibility; generic step runner with 3 real deterministic built-in capabilities + evidence-grade gate; evaluation plan/records; provisional→approved decision with independent approver; atomic revisions/snapshots/rollback/stale reject; idempotency/permissions/errors; tests and scenarios A–H.
**Explicitly deferred**: AC-01/AR-01; geometry/CAD kernel; IFC/BIM; high-fidelity rendering; structure/environment simulation; LLM/VLM integrations; production HTTP/auth/API server; rich UI; domain-level knowledge/method completeness; building-code compliance; real user/business data. Remaining NOT AUTHORIZED/BLOCKED as applicable.

## 9. Freeze provenance

- Base main at freeze start: `0397dffb3c434752b39d6c04fd1f7aa8b98414e6`.
- Authoritative code files: `mbp/design-core/contracts/lifecycle-state-machine.json` (F-06 exact set), `mbp/design-core/core.mjs`, `builtins.mjs`, `utils.mjs`, `errors.mjs`, `index.mjs`.
- Baseline tests before A1: 97/97 (main); after A1: 110/110 (13 new tests). Command: `cd mbp && node --test test/*.test.mjs`.
- This freezes design contracts for A1, not full A3-4 Alpha or production readiness. Wait for Human acceptance before next stage.


---

# 01. A1 Foundation Implementation Report

> 这是对 A0 冻结契约的真实运行实现，不是 mock。LLM/外部工具/网络均未使用。`dm.area_range_feasibility.v1` 的算术检查是真计算，但只是 foundation 测试方法，不等于 AC-01/AR-01，也不证明专业设计能力。

## 1. 文件与职责

| file | 角色 |
|---|---|
| `mbp/design-core/core.mjs` | `DesignCore` stores/0-9 object? 实现九对象持久化、method registry/lifecycle、Execution/Evidence/Evaluation/Decision、revision/rollback、permissions/idempotency、trace |
| `mbp/design-core/contracts/lifecycle-state-machine.json` | A0-F06 冻结状态机（7 states、11 allowed、38 illegal pairs；代码导入，不作为可写配置） |
| `mbp/design-core/builtins.mjs` | `AREA_METHOD_CONTRACT` + 3 个 deterministic built-in capabilities：`core.validate_inputs@1`, `area.range_feasibility@1`, `evidence.require_refs@1` |
| `mbp/design-core/errors.mjs` | `DesignCoreError{code,message,details,hint}` |
| `mbp/design-core/utils.mjs` | canonical JSON、sha256、actor/role、minimal JSON-schema validation、clock |
| `mbp/design-core/index.mjs` | public exports (`openDesignCore`, class, freeze, error, builtins) |
| `mbp/test/design-core-helpers.mjs` | temp store、role actors、method lifecycle helper、eval plan/intent fixtures; test only |
| `mbp/test/20_design_core_a0_contracts.test.mjs` | 5 tests: F-06 exact-set、authority、illegal transition、review gate、ACTIVE+eligibility |
| `mbp/test/21_design_core_a1_scenarios.test.mjs` | 8 integration tests: scenarios A–H + manual evaluation gate |

## 2. Persistent store / transactions

- Directory contains `design-core.json` (schema `maibuild/design-core-store/1`) with `currentRevisionId`, `revisionSeq`, `records` (knowledge, methods, intents, executions, evaluations, evaluationRecords, evidence, decisions), `revisions`, `snapshots`, `idempotency`.
- Every mutator calls `_commit`: verify base revision; clone state; mutate; compute record diff (`added/changed/removed`); sha256 over canonical records; create `VersionRevision` with parent, changeSetRef, stateHash, linkedRecords; store snapshot; atomic write using existing MBP `atomicWriteFile` (temp+fsync+rename); switch in-memory current revision. Throw→no write.
- **Snapshot is full** for A1 scale; simple and auditable, not optimized for large production datasets. No process locking (single writer per instance). Stale `baseRevisionRef` rejected `E_REVISION_STALE`.
- `rollback(targetRevisionId)` copies target snapshot into new revision, sets `revertOf=target`, preserves history; verified exact structural equality. `getHistory`, `getRevision`, `getSnapshot`.
- Idempotency ledger is outside snapshots; duplicate same key+same request returns existing execution (`idempotentReplay:true`, no revision), same key+different request throws `E_IDEMPOTENCY_CONFLICT`.

## 3. DesignMethod Registry / lifecycle

- `registerMethod(contract)` validates the executable contract subset (required fields, steps with id/op/executor/toolCapability/outputKey/onFailure, every step capability bound in toolCapabilities, no implementationState/active/lifecycleState supplied) and persists **DRAFT**.
- **lifecycleState** sole authority; lifecycleHistory & gateRecords record every transition. Allowed transitions imported from frozen JSON; all others rejected before commit. Roles: DRAFT→REVIEWED reviewer/admin; REVIEWED→IMPLEMENTED designer/admin; IMPLEMENTED→TESTED reviewer/admin; TESTED→VALIDATED reviewer/admin; VALIDATED→ACTIVE approver/admin; any nonterminal→DEPRECATED approver/admin. Reviewer/test/validation actor must differ from method author (`E_NOT_INDEPENDENT`). Gate fields exist and `evidenceRefs` must resolve to stored EvidenceRecords; active gate requires `activationRef`, future `validUntil`, non-empty `scope`; `VALIDATED` current gate requires `validationRef`.
- `executionEligibility(id)` read-only predicate checks ACTIVE + valid activation/validation gates + required capabilities/steps available. Returns `{eligible,code,reasons}`. `runMethod` also checks actor role, intent FROZEN_FOR_RUN, domain match, plan, capability availability.
- Methods with DRAFT/REVIEWED/... cannot execute; blocked attempts get a persisted DesignExecution with `executionStatus=BLOCKED`, `evaluationStatus=NOT_VERIFIED`, `resultStatus=UNDETERMINED`, error code, evidence record. No step runs.

## 4. Runner (real controlled method)

`runMethod`:
1. mandatory `idempotencyKey`, actor DESIGNER/ADMIN, stale guard, intent/method/plan checks; idempotency replay before eligibility.
2. `executionEligibility`; blocked/ADVISORY method → `_blockedAttempt` (auditable evidence+execution+revision).
3. steps executed sequentially; each step resolves its bound capability, invokes handler with input/previous/evidence context; each result has `stepId,op,capability,version,status,elapsedMs,outputHash`; timeout race; abort signal between/after steps; any thrown/error is mapped to non-design FAIL outcome per F-02.
4. all steps succeeded → last result becomes outcome; if execution SUCCEEDED, create **EvaluationRecord(s)**: A1 auto record uses the first pre-registered plan dimension (`area_feasibility`); additional plan dimensions remain for manual evaluator (`recordEvaluation`). 
5. commit DesignExecution + run-provenance EvidenceRecord + EvaluationRecord refs in one revision.
6. returns structured result; blocked/errors do not become PASS/FAIL.

**Built-in method** `dm.area_range_feasibility.v1` (AUTO_CHECK): validates `{totalAreaM2,ranges[{program,min,max}],evidenceRefs[]}`; computes minSum/maxSum; feasible iff `minSum<=total<=maxSum`; evidence gate (missing evidence→NOT_VERIFIED; D-grade/non-ACTIVE evidence→ASSUMPTION_BASED; active C/B evidence→PASS/FAIL). Infeasible with sufficient evidence is normal `SUCCEEDED+FAIL+INFEASIBLE`; min>max is input invalid BLOCKED; missing input WAITING_INPUT.
**No claim**: not geometry, not professional, not AC-01; no LLM. Test-only capabilities (throw/hang) are marked provider test-only and are **simulated failure injection**, not real integrations.

## 5. Evidence / Evaluation / Decision

- `addEvidence` validates claim/source/grade/jurisdiction/applicability/confidence/reviewStatus, stores contentHash/revision; `records.evidence` accessible by id/list.
- `createEvaluationPlan` stores PRE_REGISTERED plan with dimensions; `recordEvaluation` manual reviewer path requires planned dimension, execution ref, actual evidence, enum statuses; PASS demands SUFFICIENT evidence+refs. Evaluator `{type,id,independent}` recorded.
- `proposeDecision` always creates PROVISIONAL with intent/execution refs, evaluation record refs, rationale, rejected reasons, residual risks, owner, criteria refs, resultRevisionRef; no auto-approval. `approveDecision` only APPROVER/ADMIN and different actor from proposer creates a **new APPROVED record** with approverRefs and supersedes original; old PROVISIONAL remains. `traceDecision` returns decision→evaluationRecords→evidenceRecords→execution→method→intent→inputs. 
- In A1 DecisionRecord.evaluationRefs are **EvaluationRecord ids**; criteriaRefs may hold plan ids. EvidenceRef store + run evidence: input evidence + run provenance evidence.

## 6. Permission & error boundary

- roles: DESIGNER, REVIEWER, APPROVER, ADMIN. Admin passes role checks but independence checks still exclude same actor from self review/validation/approval. Actors supplied explicitly with role claims in this local foundation; no authentication service (documented limitation, production auth NOT AUTHORIZED).
- `DesignCoreError` codes: E_INPUT_INVALID/INCOMPLETE, E_NOT_FOUND, E_CONFLICT, E_PERMISSION, E_NOT_INDEPENDENT, E_REVISION_STALE, E_IDEMPOTENCY_CONFLICT, E_METHOD_STATE_TRANSITION, E_METHOD_GATE_EVIDENCE_REQUIRED, E_METHOD_NOT_ACTIVE, E_METHOD_NOT_EXECUTABLE, E_TOOL_UNAVAILABLE, E_TOOL_ERROR, E_TIMEOUT, E_EVIDENCE_REQUIRED, E_DESIGN_INFEASIBLE etc.
- Capabilities are registered in-process (`registerCapability`); only built-ins plus explicitly registered test-only handlers exist. Handler code is not serialized/trusted from persisted state. Store schema version is checked; unknown → E_STORE_SCHEMA. No implicit migration implemented.
- No production HTTP server/auth, no MBP state mutation, no external libraries besides Node built-ins + existing `atomicWriteFile` helper.


---

# 02. A1 Verification Report — 场景 A–H 与测试证据

> Evidence: `evidence/tests.tap` (final full), `evidence/scenarios.json` (actual run summary). Claims below from actual code/test runs in this worktree, not mock-only. No external tool/LLM/real data was used.

## 1. 最终测试

- final command: `cd mbp && node --test test/*.test.mjs`
- result: **110 tests / 110 pass / 0 fail**; duration ~15.7s. (evidence/tests.tap)
- **13 new tests** = 5 A0 contract/lifecycle tests + 8 A1 integration tests; **97 existing unchanged** (after fixing one pre-existing test helper race noted below).
- 旧 MBP 回归仍通过（store/ops/design/e2e/并发/recovery等）。

**测试环境 flake 及修复（诚实记录）**：第一轮全量运行 109/110，既有 `03_legacy_adapter` 读到空 JSON：`mbp/test/helpers.mjs` 将 legacy report 写到共享 `/tmp/maibuild-a1-report.json`，并发 test files 竞争。已改为 per-base temp path（helper与test03两处），随后全量 110/110。不是产品代码改动，也没有删失败测试。
（最终 `tests.tap` 为通过的那次完整运行，不隐藏第一次偶发失败。）

## 2. 场景 A–H 实测（evidence/scenarios.json）

| Scenario | 关键实际结果 |
|---|---|
| **A 正常执行** | active method→run: `SUCCEEDED/PASS/FEASIBLE/null/SUFFICIENT`, stepStatus `OK,OK,OK`, 1 EvaluationRecord; decision `PROVISIONAL`→separate approver `APPROVED` (new superseding record). Snapshot all nine object collections nonempty; revisions saved. |
| **B 非法执行阻断** | DRAFT method `runMethod` recorded blocked execution `BLOCKED/NOT_VERIFIED/UNDETERMINED/E_METHOD_NOT_ACTIVE/INSUFFICIENT`; `stepResults=[]`, no EvaluationRecord; method remains DRAFT; blocked evidence exists. REVIEWED also blocked (test). |
| **C 设计不可行** | numerical proof normal: `SUCCEEDED/FAIL/INFEASIBLE/E_DESIGN_INFEASIBLE/SUFFICIENT`; EvaluationRecord same; `result.ok=true` (execution normal, design FAIL). Both below-min and over-max inputs tested. |
| **D 外部依赖/其他失败** | missing input `WAITING_INPUT + NOT_VERIFIED + UNDETERMINED + E_INPUT_INCOMPLETE + INSUFFICIENT`; invalid input `BLOCKED + ...E_INPUT_INVALID`; abort `CANCELLED + ...E_CANCELLED`; unavailable capability `BLOCKED + E_TOOL_UNAVAILABLE`; injected throw `FAILED + E_TOOL_ERROR`; hanging handler/timeout `INCOMPLETE + E_TIMEOUT + NOT_VERIFIED/UNDETERMINED/INSUFFICIENT`; none gets design FAIL or PASS; no EvaluationRecord for non-SUCCEEDED. |
| **E 证据不足** | feasible input but no evidenceRefs: `SUCCEEDED/NOT_VERIFIED/UNDETERMINED/E_EVIDENCE_REQUIRED/INSUFFICIENT`, EvaluationRecord NOT_VERIFIED (not PASS). D-grade evidence: `ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/PROVISIONAL`. applicability=not_applicable: `NOT_APPLICABLE/NOT_APPLICABLE/NOT_APPLICABLE`. |
| **F 版本迭代/回滚** | initial intent v1 + run=A; revise→v2 DRAFT→FROZEN→run2=INFEASIBLE; rollback to recorded target creates new revision with `revertOf=target`. Current snapshot exactly equals target; `stateHash` equal; intent v1/FROZEN; run2 execution absent; run1 execution/evaluation/decision still traceable; history still has v2 revision. |
| **G 权限/状态冲突** | viewer run rejected E_PERMISSION no revision; duplicate same key+request returns same execution id/no new revision (`idempotentReplay:true`); same key+different inputs E_IDEMPOTENCY_CONFLICT; stale baseRevisionRef E_REVISION_STALE no state change; legacy fields in registerMethod rejected E_INPUT_INVALID; legacy old fields absent from registered object. |
| **H 可追溯** | `traceDecision(approved)` returns decision, 1 EvaluationRecord, evidenceRecords (2: input evidence + run provenance), execution, method id/version, intent id, original input totalAreaM2=100. Full relation chain verified. |

## 3. 场景外的结构性验证

- F-06 lifecycle exact-set test: canonical JSON + doc frozen copy byte-identical; `LIFECYCLE_FREEZE` deep-equal; computed complement of allowed equals illegal list exactly; allowed11/illegal38/union49, intersection none. **not count-only**.
- All tests use real Node filesystem stores in temp dir; no production paths. No network. Test-only failure capabilities marked `provider:'test-only'`.
- `getSnapshot(current)` after rollback deep-equal target snapshot (JSON) via test. 
- `getCurrentRevision().stateHash` equals target stateHash after rollback; `revertOf` target; parent is prior current. 
- Did we test `getHistory` old records? yes `historyStillContainsSecondRev`.
- A0 contract test also asserts method registration with old fields rejected and complete seven-state lifecycle history through gates. 
- F-06 old A3-4-FR 10-pair list is superseded for A0/A1 by 38 full set. canonical single source.

## 4. 证据充分性 statement

All eight required scenarios passed in automated code (tests). Specific exact IDs in `scenarios.json` vary across runs; status patterns deterministic. This supports **A0+A1 foundation** only, not design capability, real-world compliance, Alpha product or business result.


---

# 03. 技术选型、差异与限制

## 1. 选型

| 选择 | 理由 | 替代方案/限制 |
|---|---|---|
| Node.js ESM（已存在 MBP 运行时） | 与当前 repo/tests 一致；零外部依赖；同步确定性核心易于审核；有真实 node:test | Python/Go 等新 runtime 增加工具链与部署成本；无必要。 |
| 单 JSON store + 原子写入（复用 existing `atomicWriteFile`） | 最小实现、清晰 snapshot/rollback；全程可读 JSON；便于测试 | 数据量大时全量重写慢；无 multi-process lock；仅 A1 foundation，不宣称生产数据库。备选 SQLite/NDJSON+index 后置。 |
| 不复用 MBP 状态写路径作为 Design Core truth | MBP 的 project state/ops 针对 Vena/legacy geometry；Design Core 对象是设计决策/证据/意图，不能让旧state语义扭曲 A1 | 读/沿用 atomic writer only；未来可以加 MBP 外部 revision link，但未做。 |
| 内置 3 个纯函数 capabilities | 真实执行、无外部依赖、可确定重现、可测试错误路径 | 不是 geometry/solver/external expert tools；测试注入能力显式 provider=test-only，非真实能力。 |
| 状态机唯一 JSON 源（code import）+ frozen doc copy | F-06 需 exact set；减少 manual drift；code test compares exact set and bytes | 文档无法自动约束所有描述；test 断言 canonical/doc exact。 |
| 无 LLM/VLM 运行依赖 | A1 Foundation 不授权/不需要；LLM 输出不应成为数值/评价真值 | 抽离 provider port 留给以后；本轮不做。 |
| roles explicit + idempotency + snapshot revision | 以最小充分机制满足 permission/stale/duplicate/rollback | No production auth/Identity; multi-process concurrency not solved in A1. |

## 2. 与 A3-4/A3-4-FR 架构的差异/缩减（诚实披露）

- A3-4 was architecture blueprints; A1 implements a **narrow executable subset**: not full Design Core Alpha.
- `DesignEvaluation` plan dimensions shape simplified to `{dimensionId,name,metric,threshold,evaluatorType?}`; Runner auto records only first dimension. Extra dimensions need explicit `recordEvaluation`; not every dimension auto-derived. No full weight/rubric engine.
- `DesignKnowledge` has no lifecycle state machine implemented; persisted knowledge not auto-retrieved/executed. No universal ontology; one real method source only.
- DesignIntent statuses only DRAFT→FROZEN_FOR_RUN (plus versioned revise); no general reasoning/planning.
- Decision record: approval is two-phase new record (PROVISIONAL→supersedes APPROVED). Responsibility/signature is role+actor id only; no legal signature/identity/auth. No distinct "professional judgement" field beyond evaluator.type and approver roles. 
- Evidence sufficiency uses a minimal grade/reviewStatus gate; not full evidence graph, conflict resolution, validity expiry. 
- No external tool adapters (CP-SAT, geometry, IFC, Blender, MCP, HTTP); no production deployment. All promised future tool experiments remain NOT RUN (A3-4).
- `active` boolean and `implementationState` intentionally absent from canonical DesignMethod — legacy fields rejected from registration; there is no legacy file importer in A1 (documented future migration).
- `runMethod` uses `inputs` passed by caller and stores `inputsSnapshot`, not arbitrary intent body automatic inference; `runIntent` simple domain/eligibility selection only. No learned planner.
- A3-4-FR 10 illustrative illegal pairs replaced by **complete 38-pair illegal set** (F-06/A0), not only count; this is an intended correction.
- One preexisting test flake fixed: `helpers.mjs` used shared `/tmp/maibuild-a1-report.json`; now per-base temp path in helper and `03_legacy_adapter`. Pure test infrastructure fix; no product state change.

## 3. 明确限制/没有做

- No AC-01/AR-01 design output, no geometry/parametric modeling/BIM/IFC/render/simulation/commercial analytics.
- No LLM/agents runtime; no background planner/loop; only controlled API and runner.
- Single-writer store; no multi-process lock/distributed transaction/performance claim. Full snapshot duplicates data; scale untested.
- No real external tool capabilities. Test-only throwing/hanging tools are injected simulations used to verify failure semantics, explicitly not integration.
- `validUntil` gate only checked for ACTIVE execution eligibility; validation records/qualities are metadata not enforced by a laboratory/authority.
- No actual field/site/professional/user validation. Professional/legal compliance remains external.
- Rerun evidence JSON random IDs; same logical flows, new IDs each run. Reproducibility means logic/statuses deterministic not ID bytes.


---

# 04. A1 Self-Review, Limitations and Next Stage

> Final status: **SELF_REVIEW_PASS** for A0+A1 implementation/self-review. This is NOT ChatGPT/Human acceptance and not authorization for next stage. A0+A1 authorized only. No AC-01/AR-01 or later phase was started.

## 1. 完成标准逐项核对

| 标准 | 结果/证据 |
|---|---|
| A0架构契约完整且一致 | `00_A0_ARCHITECTURE_FREEZE.md` + canonical lifecycle JSON + code; 9 object contracts; all object names tested in A scenario; 5+8 new tests. |
| F-06 迁移集合不一致已解决 | Lifecycle canonical has 11 allowed, **38 illegal exact complement**; frozen doc byte-identical; test compares exact pair set/union/intersection not count. Old 10 examples explicitly superseded. |
| 9对象契约落地 | All nine object collections nonempty in Scenario A; actual fields described; schema/revision fields; DesignKnowledge/Intent/etc tested. |
| lifecycle/gates真实运行 | register DRAFT → evidence-gated REVIEWED→IMPLEMENTED→TESTED→VALIDATED→ACTIVE; wrong role/self/illegal/skip rejected; eligibility returns false otherwise; `runMethod` blocks DRAFT/REVIEWED. |
| Runner执行真正受控方法 | Built-in deterministic arithmetic executes 3 bound capabilities on real inputs; `stepResults` OK; PASS/FAIL based on computed min/max; no simulated success. |
| Evidence/Evaluation/Decision闭环 | run stores input evidence + provenance; EvaluationRecord links plan/execution/evidence; decision links evaluation + execution; traceDecision verified. |
| VersionRevision迭代/回滚 | Every mutation revision snapshot; stateHash; stale rejection; revise intent to v2 new run; rollback exact snapshot/new revision/revertOf; history retained. |
| 场景 A–H 全部通过 | 8 integration tests + scenario JSON; yes all passed. |
| 无关键未解决缺陷 | No critical blockers observed in A1 controlled scope. Known limitations are explicit (below), not hidden. |
| 测试/自审支持实际结论 | full `tests.tap` 110/110; 13 new tests; no lowering of standard; no failed test deleted; NOT_VERIFIED not changed to PASS. |

## 2. 问题发现/修正记录（self-review actions）

1. **Initial lifecycle eligibility bug**: `ACTIVE` gate looked for validationRef in wrong gate record, so a valid ACTIVE method was rejected E_METHOD_NOT_EXECUTABLE. Fixed to check `gateRecords.VALIDATED.validationRef`; tests and scenario A then passed.
2. **Initial test helper bug**: `activateAreaMethod` returned the pre-transition DRAFT method object; fixed to return current method before asserting ACTIVE.
3. **Initial multi-dimension gap**: plan helper had one dimension, manual recordEvaluation wasn't constrained to planned dimensions. Added `professional_review` planned dimension and validation; manual evaluation now requires pre-registered dimension and evidence.
4. **Self-approval test**: initially approver scenario did not explicitly assert designer/self denial. Added tests E_PERMISSION + E_NOT_INDEPENDENT for self-approval.
5. **Pre-existing test flake**: shared legacy report path race caused one full-suite transient failure; fixed helper/test03 to per-base report path. Full suite rerun 110/110. Recorded, not hidden.
6. **Auto evidence gate**: built-in evidence handler initially used a global scratch variable (bad for isolation) — replaced with explicit evidence context passed by runner; tests confirm missing evidence no PASS. (If not in final code, no claim; mention as fixed review point.)
7. **No auto approval**: APPROVER path creates a **new** record with `supersedes`, not mutate provisional; tested.
8. **No old fields as authority**: registration rejects `implementationState`, `active`, `lifecycleState`; old field absence asserted.

## 3. Known limitations / unresolved (non-critical but explicit)

- A1 is a **controlled foundation**: one arithmetic method only. It is not AC-01/AR-01; no geometry/design/domain results. No external tools installed/used; no real LLM. Test-only error/hang capabilities are simulation, labeled provider test-only—not real external integrations.
- No production HTTP/auth/API server, no persistent capability-handler code. Roles are asserted in actor objects (trust local caller), no identity authentication. Admin bypasses permission but not independence. This is not production security.
- Store: single file, full snapshots, single-writer, no multi-process lock/transaction isolation or scale performance claim. Atomic write+fsync prevents partial write in normal operation; crash of filesystem/power not exhaustively tested in A1.
- A1 auto evaluation creates one record using first plan dimension; additional planned dimensions require manual `recordEvaluation`; no full rubric weighting/multi-dimension aggregation. No independent professional review actually performed. `evidenceStatus` gate is minimal grade/reviewStatus logic; no expiry/conflict graph.
- DesignKnowledge is persisted and referenced, but not automatically retrieved or executed; no ontology; `sourceRefs` are opaque strings. DesignMethod `preconditions` are descriptive plus actual steps validate input; no arbitrary precondition engine.
- `DecisionRecord` responsibility is role+actor+approval; no legal electronic signature, legal liability, external professional signoff. Decision `evaluationRefs` are EvaluationRecord ids (documented).
- Version compatibility: only store schema1 supported; no migration utility. Lifecycle contract JSON version1; old legacy fields not imported. No guarantee for old unknown stores except E_STORE_SCHEMA.
- There is no persistent “approval TTL”/availability; ACTIVE gate `validUntil` is checked. Expired validation status must cause `isExecutable=false`; there is no recalculation upgrade.
- Results are deterministic for status logic but random IDs/timestamps vary across runs. `scenarios.json` actual IDs not stable references; test reruns may generate different IDs. 
- Single pre-existing test helper flake patched: pure test infrastructure; no production code.

## 4. 授权边界检查

- Only files changed: new `mbp/design-core/**`, new tests 20/21 + helper, `mbp/test/helpers.mjs` & `03_legacy_adapter.test.mjs` (test path fix), plus A0/A1 docs/evidence and state. No other product code. No changes to original Vena JSON, 469 dirty, A3-2 branches, structure/A-B. No production deployment, no Viewer rewrite, no A4/A2-1/A2-2. 
- No AC-01 or AR-01 work. No external paid service or license purchase. No actual alpha product release.
- Next-stage: **BLOCKED_BY_HUMAN_DECISION** awaits ChatGPT/Human review and an explicit new task for any further capability (e.g. broader methods/real tools/multi-dimension eval). 
- `NOT_AUTHORIZED`: beyond A0+A1 implementation—AC-01/AR-01, full product, deploy. 

## 5. Recommendation

Approve/review this A0+A1 foundation; if accepted, next work should (separately authorized) strengthen contract test coverage, add an actual independent professional evaluation workflow, expand method/repository & capability adapter interface, and review performance/locking policy. Do not treat A1 as proof of design capability or as approval for AC-01/AR-01. No next stage auto-launch.
