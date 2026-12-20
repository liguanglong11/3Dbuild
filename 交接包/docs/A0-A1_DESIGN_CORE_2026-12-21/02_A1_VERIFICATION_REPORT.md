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
