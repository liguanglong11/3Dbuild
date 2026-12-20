# A3 Assessment · 首个端到端建筑设计场景评估（2026-12-20）

> Round `3DBUILD-20261220-05` · **Assessment only** · 状态：HARNESS_REPORTED
> 结论：**CONDITIONAL GO** —— 只建议有界的 A3-1S B1 1F 垂直切片，不建议现在启动 MCP/几何内核。
> 本轮没有修改 MAIBuild 产品代码、维纳 JSON 或 469 dirty。

## 先读

1. **[A3_ASSESSMENT_REPORT.md](A3_ASSESSMENT_REPORT.md)** — 结论、八个问题、风险、建议。
2. [A3_SCENARIO.md](A3_SCENARIO.md) — B1 一层 146.01 m² 雨林主题概念设计 + 验收标准 + 失败边界。
3. [A3_CAPABILITY_MAP.md](A3_CAPABILITY_MAP.md) — AI / MBP / 操作 / 建模 / 设计 / 工程依赖图与缺口。
4. [A3_TOOL_EVALUATION.md](A3_TOOL_EVALUATION.md) — 自研 vs 外部；Blender/Manifold/OCCT/IfcOpenShell/three.js 等；许可。
5. [A3_ROADMAP.md](A3_ROADMAP.md) — 下一轮建议、P0/P1/P2、前置条件与 exit gate。
6. [A3_EVIDENCE.md](A3_EVIDENCE.md) — 实查命令、来源链接和证据索引。

## 事实速览

- 已接受基线：A2-0 `4ee5ff9…`，publication `7e7e47e…`；main 起点 `6ead8b8…`。
- B1 1F：房间1 **58.72 m²** + 走廊 **28.57 m²** + 房间2 **58.72 m²** = **146.01 m²**；
  39 件引擎陈设；南立面 1 个 1.8×2.2m 玻璃双扇门。
- **`__corr.面积` 是走廊矩形，不是房间面积**；验收只能用 `宽_m×深_m`。
- Vena 无 wall/slab/column/beam 实体；`结构` 字段不存在；旧文件明确 `不作为施工或下料依据`。
- 本轮实际只读跑：59/59 A2 tests pass；旧 schedule/audit（B1 1F 5 条低）→ `/tmp` 输出。
- 官方网页/仓库阅读时间：2026-12-20；**第三方工具未安装、未实测**。

## 证据文件

- [evidence/b1_baseline_facts.json](evidence/b1_baseline_facts.json) — B1 1F 宽/深/面积/摆件/门窗/数据 caveat。
- [evidence/b1_audit_cost.json](evidence/b1_audit_cost.json) — B1 1F 的 5 条旧 audit low 与旧陈设估算。
- [evidence/a3_baseline_tests.tap](evidence/a3_baseline_tests.tap) — A2 59-test 原生 TAP。
- A2-0 报告：`mbp/docs/A2-0_IMPLEMENTATION_REPORT.md`；A1/A2 规范仍在 `mbp/docs/`。
