# A3-2-T1 — AI 自主设计、工具发现与产品进化实验（2026-12-21）

> Round **`3DBUILD-20261221-01`** · 实验分支 `a3-2-t1-exp`（**未合 main**）
> **Round 状态：SELF_REVIEW_PASS**（实验闭环/自审完成）；**设计能力自评 84.5/100，未达85 gate**；真实项目下一步 `BLOCKED_BY_HUMAN_DECISION` / 现场资料 `BLOCKED_BY_EXTERNAL_DEPENDENCY`。
> 未改 Vena JSON、469 dirty、A/B、门墙结构；未生产部署；未启动 A4/A2-1/A2-2/Viewer重构；等待 ChatGPT 独立审查 + Human 决策。

## 先读

1. **[A3_2_T1_AI_DESIGN_AND_TOOL_EVOLUTION_REPORT.md](A3_2_T1_AI_DESIGN_AND_TOOL_EVOLUTION_REPORT.md)** — 完整报告（12项要求、三问六答、前后对比）
2. [GAP_ANALYSIS.md](GAP_ANALYSIS.md) — 10项工具/数据/测试缺口、根因分类、影响与建议
3. [EXTERNAL_TOOL_RESEARCH.md](EXTERNAL_TOOL_RESEARCH.md) — Blender/OR-Tools/Shapely/IfcOpenShell/Manifold研究
4. [blind_protocol.md](blind_protocol.md) — 隔离输入/禁止答案/局限
5. 证据见 `evidence/` 与报告 §13；基线冻结 manifest `evidence/baseline_manifest.json`。

## 关键结果

- 盲测基线 v1.1（tag `a3-2-t1-baseline` = `8d1820bb…`）：设计能力自评 **75/100，NOT PASS**（iteration 7<12）。
- 升级后同题复测：**84.5/100，NOT PASS**（<85，差0.5）；全部门槛除总分外满足。+9.5 改善。
- 实验性升级（隔离分支）：`bridge.mjs` 增量修订/回滚：**A→A-v2 7 ops vs 全重建181**，0 errors，capacity 10/12/8.2/6，rollback exact；4/4 bridge tests。
- 成本：v1.1 补正后 baseline A26,900–66,900 / B26,200–66,800 / A-v2 27,500–68,500；retest A27,200–69,100 / B28,900–73,200 / A-v2 27,800–70,700（未定价+预算UNKNOWN）。
- 局限/回归：增量原型 wall-clock 96.92ms > 全重建54.58ms；容量阈值无独立check；软目标汇总易漏；retest B 3条 NV 路线；未定价；无3D。
- 未采用外部工具；下项建议 CP-SAT 隔离实验，不先接几何/IFC/Blender。

## 目录

- `inputs/`：干净盲测输入（brief, raw building facts, unit price table, hashes）
- `evidence/baseline/`：升级前固定基线（blind_design v1.0、v1.1 cost addendum、evaluated、preview、scorecard、rubric）
- `evidence/after/`：增量 bridge、quantity/cost、benchmark、retest evaluation/preview/scorecard
- 报告和协议/缺口/研究 md。
