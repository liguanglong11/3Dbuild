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
