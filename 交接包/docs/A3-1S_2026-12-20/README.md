# A3-1S · B1 1F 概念设计垂直切片（2026-12-20）

> **round08 后续**：四项审查问题的修正/分类/新证据见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md`。原文档中 op 数/circulation/假设来源/39 陈设说明有轮次更新；以 round08 报告和 `state` 为准。

> Round `3DBUILD-20261220-07`（round07 初始交付；round08 findings-resolution 见上）· implementation · **HARNESS_REPORTED**，等待 ChatGPT/Human。
> 仅 B1 栋一层 146.01 m²；**不是** MCP/几何内核/施工/合规/生产迁移。

## 先读

1. **[A3_1S_IMPLEMENTATION_REPORT.md](A3_1S_IMPLEMENTATION_REPORT.md)** — 结果、八个必答问题、AC 状态、未做。
2. [A3_1S_PREFLIGHT.md](A3_1S_PREFLIGHT.md) — Gate 0 数据/空间/入口/门位 preflight。
   · **最新：`../A3-1S-FINDINGS-RESOLUTION_2026-12-20/README.md`**
3. [A3_1S_DOMAIN_MODEL.md](A3_1S_DOMAIN_MODEL.md) — ProgramRequirement/Zone/Constraint/Metric 最小语义。
4. [A3_1S_OPERATIONS.md](A3_1S_OPERATIONS.md) — 结构化域操作 + MBP propose/preview/commit/revert。
5. [A3_1S_VALIDATION_RULES.md](A3_1S_VALIDATION_RULES.md) — 确定性检查/状态/阈值/动线。
6. [A3_1S_DESIGN_A.md](A3_1S_DESIGN_A.md) · [A3_1S_DESIGN_B.md](A3_1S_DESIGN_B.md) · [A3_1S_COST_AND_QUANTITY.md](A3_1S_COST_AND_QUANTITY.md)
7. [A3_1S_E2E_TEST_REPORT.md](A3_1S_E2E_TEST_REPORT.md) — 86 tests（round07原）、AC-01..12 表、viewer smoke；round08 91 tests 见新报告。
8. [A3_1S_OPEN_FINDINGS.md](A3_1S_OPEN_FINDINGS.md) — 未决/需 Human 决定。

## 一句话结果

**实现完成、测试 86/86 通过；验收 7 PASS / 5 NOT_VERIFIED / 0 FAIL**。两套真实不同方案（A 体验优先/B 复合经营）
同 base 独立提交并被 revert 回 base。未验证集中在：0.9m 内部门 vs 1.2m 净宽、门位/门摆向假设、未确认的容量/面积目标。

## 证据

- `evidence/build-result.json` — revisions/ids/rollback/cost/comparison
- `evidence/option-{a,b}/` — validation.json, summary.json, plan.json, changeset.json, preview.json, approval.json, dispositions.json
- `evidence/preview/` — option-a.html / option-b.html / compare.html / index.html + screenshot-*.png
- `evidence/a31s-tests-2026-12-20.tap` — 原始测试 TAP
- `evidence/a3_1s_preflight.json` — preflight 事实

## 预览

打开 `evidence/preview/index.html`（本地文件）。A/B 页面是现有 three.js viewer 构建产物 + 原创 HUD/zone overlay；不改 viewer.js。
Safari 手工截图见 preview/screenshot-*.png — 仅视觉 smoke，不是像素回归或工程正确性证明。
