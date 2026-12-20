# A3-2-T1 baseline v1.1 — 首次独立盲测（工具升级前）

**冻结时点**：2026-12-21，在任何实验性工具升级之前。之后不得修改本题 baseline 的 blind_design / evaluated 状态。
- 来源：独立子 agent `blind-designer`，只读 `inputs/blind_brief.md`、`inputs/building-facts.json`；初始盲测未读 A3-1S/A3-2 设计答案。输出 `blind_design.json`（sha256 52161dfc…）。
- 输入哈希：见 `inputs/SHA256SUMS.txt` 与 `../baseline_manifest.json`。
- 流程：独立输出→本 Harness `harness.mjs` 编译为当前 MBP design schema（不读 A3-1S 布局）→`evaluateDesign` 独立验证→2D SVG 可视化。
- **测试任务缺陷更正（升级前）**：初始盲测漏给已有原始静态价表；在同一子 agent 未改设计几何/数量/位置的前提下，用原始 `交接包/asset_registry.json` 的单价表补作 `baseline v1.1` cost-only addendum。原 v1.0 `blind_design.json` 保留；新成本文件为 `blind_cost_addendum.json`。预算 B 仍 UNKNOWN。
- 评价：`baseline_scorecard.json` ＝ **75/100，设计能力 gate NOT PASS**（iteration_trace 7/15 <12；总分<85）。可视化 baseline 仅是 evaluator 事后生成的 2D 图（6/10）。
- 唯一已执行的安全/版本实验边界：不写生产 JSON，不修改 A/B，不清理 469 dirty；此阶段未改产品代码；本子目录未包含 A3-1S 的设计答案数据。

**评估结果概览**

| 项目 | A | B | A-v2 |
|---|---|---|---|
| candidate revision | `rev_af22ddb1…` | `rev_fa750463…` | `rev_b29a7a9a…` |
| ops（从base从头compile） | 175 | 203 | 181 |
| 20 checks: PASS / FAIL / NV / ASSUMPTION | 11/0/2/7 | 11/0/2/7 | 11/0/2/7 |
| area m² | exp58.719 / lf25.53 / ret20.35 / wel12.839 / circ28.566 | exp27.38 (+nook21.719) / lf37 / ret18.5 / wel12.839 / circ28.566 | 同A |
| capacity | 8工位/12座/8.2m/4座 | 8/16/8.2/4 | 10/12/8.2/4 |
| props | 36 | 44 | 38 |
| 家具软装成本（asset_registry） | 26,900–66,900元 | 26,200–66,800元 | 27,500–68,500元 |
| 路线 experience | NV (2×0.9门) | PASS | NV |
| 路线 lightfood | PASS | NV (2×0.9门) | PASS |
| 路线 retail | PASS | PASS | PASS |

`evaluated/evaluation-*.json` 为完整结果；`evaluated/state-*.json`, `ops-*.json` 为可复算状态/操作。不要把 candidate revision 当成产品生产 revision；它是实验态 candidate state。
