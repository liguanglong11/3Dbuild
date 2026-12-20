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
