# MAIBuild · AI-Native 产品架构与下一代技术路线（2026-12-20）
> **2026-12-20 A3-1S 后续**：B1 1F 概念设计垂直切片已实现；报告 `../A3-1S_2026-12-20/A3_1S_IMPLEMENTATION_REPORT.md`（仅 B1 1F；无 MCP/几何内核）。

> **2026-12-20 A3 Assessment 后续**：首个端到端场景评估与工具/路线结论见 [`../A3_assessment_2026-12-20/README.md`](../A3_assessment_2026-12-20/README.md)。本轮仅评估（CONDITIONAL GO to A3-1S），不改产品代码。

> **本轮性质：Planning / Assessment / Architecture Research。**
> **无实施授权**：本目录全部是评估、设计与规划，不是已经实现的功能；本轮未改业务代码、数据、基线。
> 基准：`main @ 4fc0819`（= 上一轮 3DBUILD-20261220-01 的后续文档提交）；旧 Workbench 阶段记录保持可查（git / state）。
> 目标读者：ChatGPT 独立审查 → Human 战略决策 → 后续 Harness 按 A1 验收点执行。

> **2026-12-20 晚 · A1 试点已执行**（Human 批准，只授权 A1-1…A1-5）：实现和证据见
> [`../../../mbp/docs/A1_IMPLEMENTATION_REPORT.md`](../../../mbp/docs/A1_IMPLEMENTATION_REPORT.md)。A2 未授权。
> F-02 的统一 A1 任务定义见 [08_ROADMAP.md](08_ROADMAP.md) H3。

## 这份包回答什么

| 编号 | 问题 | 文件 |
|---|---|---|
| A | 产品战略与架构结论：最终是什么产品、与 Blender/Revit/AutoCAD 的本质区别、核心竞争力、自研 vs 外调 | [01_STRATEGY.md](01_STRATEGY.md) |
| B | 现状审计：真实资产、能力、缺口、债务；A–E 资产分类 | [02_ASSET_AUDIT.md](02_ASSET_AUDIT.md) |
| C | 下一代总体架构：分层、数据流、控制流、模块职责 | [03_TARGET_ARCHITECTURE.md](03_TARGET_ARCHITECTURE.md) |
| D | 新项目文件协议 MBP：目录、数据模型、对象/关系、几何资产、索引、缓存、版本、增量、兼容 | [04_MBP_PROJECT_FORMAT.md](04_MBP_PROJECT_FORMAT.md) |
| E | AI Agent API：核心分类、调用机制、示例、事务与验证、高低级工具关系 | [05_AGENT_API.md](05_AGENT_API.md) |
| F | 性能设计与基准测试：文件体积、启动、局部读取、修改、计算、AI 执行效率 | [06_PERFORMANCE.md](06_PERFORMANCE.md) |
| G | 技术选型报告：内核/几何/格式/索引/缓存/AI 接口/专业工具的比较与推荐组合 | [07_TECH_SELECTION.md](07_TECH_SELECTION.md) |
| H | 完整技术路线：A0–A5、与旧 P1–P4 的阶段映射、验收与风险 | [08_ROADMAP.md](08_ROADMAP.md) |
| I | Human 决策清单（只留真正需要 Human 的战略问题） | [09_HUMAN_DECISIONS.md](09_HUMAN_DECISIONS.md) |
| J | 证据、研究来源、测量方法与待验证假设 | [10_EVIDENCE_AND_RESEARCH.md](10_EVIDENCE_AND_RESEARCH.md) |

## 证据等级（本轮统一）

| 标签 | 含义 |
|---|---|
| **VERIFIED** | 本轮实际读过/跑过/量过（命令或文件为证） |
| **HISTORICALLY_CONFIRMED** | 有历史用户原话或已确认交付决定支持 |
| **HARNESS_REPORTED** | 过去 Agent 报告、尚未独立验证（非本轮证据） |
| **RESEARCH** | 外部官方文档/公开仓库的调研结论（有链接；2026-12-20 访问） |
| **PROPOSED** | 本轮的新设计/建议 —— **不是已批准** |
| **ASSUMPTION** | 待验证假设（写明验证方法） |
| **UNKNOWN** | 信息不足 |

## 十句话结论（先看这里）

1. **产品应该重定义为「AI-Native 建筑设计与工程执行平台」**，而不是“更好用的 3D 渲染器/陈设工具”。核心交付不是画面，而是**可执行、可验证、可追溯的设计变更**。
2. 本质区别：Blender 是“给艺术家建模的几何工具”，Revit 是“给建筑师/工程师做 BIM 文档的数据库前端”，AutoCAD 是“绘图板”；MAIBuild 是**供 AI Agent 直接调用、能把资料→方案→分析→工程量→交付闭环的数据+操作+验证系统**。
3. 必自研：项目数据协议（MBP）、对象/关系模型、**操作协议与事务/验证**、规则与设计知识、评测与基准。
   不该自研：CAD/几何求解器（用 Manifold/OCCT/Blender）、LLM、视频/图像模型、渲染器。
4. 长期数据架构：**不是“一个 giant JSON”，也不是“把 Blender/GLB 当唯一真值”**。
   采用 **模块化项目包 MBP**：语义对象+关系+约束+证据是权威事实；参数化定义是权威；网格/渲染/分析是**可重建缓存**；外部原始素材按内容哈希不可变保存。
5. 现有 JSON 的巨大冗余被本届实测坐实：`维纳乐园_园区规格.json` 3,695,082 B 中 **83.5% 是 2 条 base64 GLB 摆件（3,085,688 B）**；
   把 base64 剥离后正文只有 543,008 B（gzip 125,039 B）。**数据模型升级的第一收益不是“更先进”，而是立刻约 1/7 体积**。
6. 性能架构要把“**任务相关读取**”作为第一等约束：`manifest/index` 约 5–20 KB；对象查询返回投影字段+分页；L2/L3（精确几何/渲染/分析）只在需要时取，**不进提示词**。
7. AI 接口不是“让模型看截图点鼠标”。设计 **MAIBuild Operations Protocol（MOP / Agent API）**：原子工具→组合工具→任务工具三层；
   每个改变 = **proposal → dry-run → validate → commit**；带 `baseRevision` 乐观锁、变更预览、依赖检查、幂等键、回滚、审计。
8. 协议外衣可用 **MCP**（2026-07-28 官方规范：JSON-RPC 2.0、`tools/list`/`tools/call`、JSON Schema inputSchema/outputSchema、structuredContent、isError）——
   但**内部 API 不依赖 MCP 或某一家模型**；CLI + 库 + MCP 适配器共享同一套 typed operations。
9. 选型建议（PROPOSED）：**three.js 保留为交互渲染层**；**Manifold 做首个精确网格布尔内核**（Apache-2.0，npm 4.0.0 约 0.84 MB）；
   **Blender headless 做离线复杂几何/渲染 worker**（GPL，外置进程）；**OCCT/IfcOpenShell 只在需要精确 B-Rep/IFC 时接**；**不自己写 B-Rep 内核**。
10. 路线：**A0 本轮（架构决策）→ A1 数据内核+契约种子 → A2 Agent 原生几何/操作 → A3 专业设计闭环 → A4 多模态+自动设计 → A5 生态互操作**；
    旧 P1–P4 不删除，见 `08_ROADMAP.md` 的逐条映射。**先补工程基座与一个端到端样板，不做大爆炸式重写**。
    下一轮最合理动作：批准 **A1 的 2–4 周限时试点**（只读双跑+协议+基准，不动旧数据）。

## 本轮交付相关

- 本包仅是文档。**没有**修改 `viewer/viewer.js`、`furnish_engine.mjs`、`维纳乐园_园区规格.json`、基线、镜像或任何业务数据。
- 本轮 Workbench：Round **`3DBUILD-20261220-02`**（assessment 模式）→ 发布到 `handoff` 分支。详见 `../` 的 Workbench 状态与 `state/rounds/`。
- 旧恢复包（2026-12-20 上午）：[`../项目恢复_2026-12-20/README.md`](../项目恢复_2026-12-20/README.md)
- 旧规划（同一个 2026-12-20，前一轮）：[`../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md`](../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md)
