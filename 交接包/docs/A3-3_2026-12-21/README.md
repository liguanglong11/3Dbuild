# A3-3 — Design Intelligence & AI-Native Capability Research（2026-12-21）

> **Research only** · Round **`3DBUILD-20261221-03`**（待发布） · base main `5fb04fa6…`
> **Round 状态：`SELF_REVIEW_PASS`（研究完成/自审）；开发及主线集成：`BLOCKED_BY_HUMAN_DECISION`；真实现场/运营数据：`BLOCKED_BY_EXTERNAL_DEPENDENCY`；未授权开发：`NOT AUTHORIZED`。**
> 本轮未改正式代码、未合main、未生产部署、未访问/修改生产 Vena 数据、未清理469 dirty。

## A–J 交付索引

- [00_EXECUTIVE_SUMMARY.md](00_EXECUTIVE_SUMMARY.md) — A：目标、发现、方向、10问回答
- [01_DESIGN_KNOWLEDGE_TAXONOMY.md](01_DESIGN_KNOWLEDGE_TAXONOMY.md) — B：8类知识/可信度/范围/设计理论
- [02_EXECUTABLE_DESIGN_METHODS.md](02_EXECUTABLE_DESIGN_METHODS.md) — C：DesignMethod schema、10个方法摘要
- [03_COMMERCIAL_SPACE_INTELLIGENCE.md](03_COMMERCIAL_SPACE_INTELLIGENCE.md) — D：商业空间专业模型/顾客旅程/运营经济边界
- [04_COMPETITOR_AND_TOOL_CAPABILITY.md](04_COMPETITOR_AND_TOOL_CAPABILITY.md) — E：竞品/API/许可/AI-native最短路径
- [05_CAPABILITY_GAP_MATRIX.md](05_CAPABILITY_GAP_MATRIX.md) — F：33项能力差距（部分8/实验7/缺失18）
- [06_TARGET_ARCHITECTURE.md](06_TARGET_ARCHITECTURE.md) — G：Design Core + Runtime + Tool Mesh（不照搬11层）
- [07_EVALUATION_BENCHMARK_FRAMEWORK.md](07_EVALUATION_BENCHMARK_FRAMEWORK.md) — H：12类任务、16维度、4层、防泄漏
- [08_PRODUCT_ROADMAP.md](08_PRODUCT_ROADMAP.md) — I：分阶段路线、依赖/资源/风险
- [09_DECISION_REGISTER.md](09_DECISION_REGISTER.md) — J：20项决策（7项证据-ready建议/5 Human选择/3真实数据/3专业确认/2未知）
- [10_RESEARCH_METHOD_LIMITS_AND_SOURCES.md](10_RESEARCH_METHOD_LIMITS_AND_SOURCES.md) — 研究法、26来源、限制

## 机器可读证据

- `evidence/capability-matrix.json` — 33行，含 evidence/gap/impact/priority/ownership/nextAction/dependency/risk/alsoNeeds
- `evidence/design-methods.json` — 10个可执行方法全字段
- `evidence/benchmark-tasks.json` — 12任务+16维度+分级/防泄漏
- `evidence/decision-register.json` — 20决策+分类
- `evidence/research-sources.json` — 26条来源（URL/日期/版本/证据级/limits）

## 核心结论（短）

**应自建**：设计语义/意图、方法-知识体系、Agent-native operation、评价-证据、数据/事务治理；**应外调**：几何内核、BIM/IFC、高保真渲染、结构/环境/声学仿真、运营数据；**应协同**：布局求解、几何/仿真适配、预检与专业签字。不要先自研B-Rep或重做Viewer。T2自评89只作为B1受限实验回归，不是通用能力证明。下一最高ROI：DesignMethod/Evaluation/Evidence Core → CP-SAT vs enumeration评测 → 真实现场/专业/运营数据。

## 限制

研究以公开文档/标准摘要 + 本地T2证据为主；**没有安装/实测外部软件，没有真实用户/运营实验**；五个研究subagent因配额失败，由lead独立完成；来源/版本/地区/许可需专业复核。研究完成不是开发授权。
