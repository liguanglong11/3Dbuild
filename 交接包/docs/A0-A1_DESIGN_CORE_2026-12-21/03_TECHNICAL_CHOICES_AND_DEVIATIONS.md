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
