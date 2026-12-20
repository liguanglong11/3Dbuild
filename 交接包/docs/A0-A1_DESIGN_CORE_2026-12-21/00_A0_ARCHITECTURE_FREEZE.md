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
