# A3-2-T2 — Core Agent Toolchain Integration & E2E Validation

> Round **3DBUILD-20261221-02** · experimental branch `a3-2-t2-exp` only · **Round self-review: SELF_REVIEW_PASS**
> Design capability **Harness self-score 89.0/100** (fixed T1 rubric; pending independent ChatGPT/Human review), from T1 after 84.5.
> Mainline merge recommendation: **do not merge automatically; BLOCKED_BY_HUMAN_DECISION**. Real field data remains **BLOCKED_BY_EXTERNAL_DEPENDENCY**. Unauthorized production work **NOT AUTHORIZED**.

## Start here
1. **[A3_2_T2_FINAL_REPORT.md](A3_2_T2_FINAL_REPORT.md)** — 15 deliverables, results, performance, boundaries, mainline suggestions.
2. [AGENT_API_CONTRACT.md](AGENT_API_CONTRACT.md) — unified API methods, error/hints, permissions/transaction.
3. `evidence/goals-status.json`, `evidence/t2-scorecard.json`, `evidence/e2e-summary.json`.
4. `inputs/design-request.json` (structured from T1 frozen brief) and source hashes.

## Results in one glance
- G1–G7 implemented in one chain; 110/110 tests pass (97 preserved + T1 bridge4 + T2 new9).
- Solver: 14 assignments → 3 feasible → candidates A/B (experience-led / lightfood-led), 34 props each, all proposed areas in range.
- Validation: 25 checks (20 base +5 capacity explicit), statuses PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE; no hidden soft failures.
- Real MBP transactions: 169 ops initial (needs approval) → 7-op NL delta → exact rollback; CAS/stale safe.
- Real existing three.js viewer 3D for A/B/A-v2 + 2D HTML; 6.72MB each.
- Cost: A/B 23,000–58,000 CNY, A-v2 23,600–59,600 (furniture/soft reference only; budget UNKNOWN).
- Performance: 5-run median initial 768ms vs delta 432ms (1.78×), 169→7 ops; in-memory compiler delta still 75.9ms vs full43.9ms (reported regression).
- All work in temp MBP projects; no production data/A-B/main merge.

## Files
- Code (experiment branch only): `mbp/examples/a3-2-t2/*.mjs`, `mbp/test/21_a32t2_toolchain.test.mjs`
- Evidence: `evidence/` (validation, costs, previews, histories, bench, tests)
- Frozen inputs/reference: `inputs/`
- `DELIVERY_SCOPE.md` — main-only delivery subset vs full branch artifacts
