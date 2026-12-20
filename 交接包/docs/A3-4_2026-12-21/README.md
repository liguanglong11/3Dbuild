> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# A3-4 — Product Definition & Design Core Alpha Architecture

> 2026-12-21 · **产品定义 / 架构 / 契约设计 only** · Round **`3DBUILD-20261221-04`**（待发布）
> Base main: **`ed90debdf7b2e13478e65c33986a06738bde028b`**（A3-3 交付后）
> **状态：`SELF_REVIEW_PASS`（本次研究/架构交付完成自审）；Alpha 开发/主线集成 `BLOCKED_BY_HUMAN_DECISION`；真实项目数据/专业确认 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；产品开发与部署 `NOT AUTHORIZED`。**
> 本轮不改产品代码、不合实验分支、不开始 Design Core Alpha 产品开发、不改生产 Vina JSON/469 dirty/结构/方案、不启动 A4/A2-1/A2-2/Viewer 重构。

## 读法

- **先读** [00_EXECUTIVE_SUMMARY.md](00_EXECUTIVE_SUMMARY.md)（八个必答问题 + 推荐 Alpha 范围/关键决策）。
- 技术主链：[04_DESIGN_CORE_ARCHITECTURE.md](04_DESIGN_CORE_ARCHITECTURE.md) → [05_DESIGN_METHOD_EXECUTION_CONTRACT.md](05_DESIGN_METHOD_EXECUTION_CONTRACT.md) → [07_AGENT_RUNTIME_AND_TOOL_INTERFACE.md](07_AGENT_RUNTIME_AND_TOOL_INTERFACE.md) → [06_CORE_DATA_CONTRACTS.md](06_CORE_DATA_CONTRACTS.md)
- 领域：[02_COMMERCIAL_SPACE_CAPABILITY_MODEL.md](02_COMMERCIAL_SPACE_CAPABILITY_MODEL.md) + [03_RESIDENTIAL_GENERALIZATION_MODEL.md](03_RESIDENTIAL_GENERALIZATION_MODEL.md)
- 验证/路线：[08_EVALUATION_AND_BENCHMARK.md](08_EVALUATION_AND_BENCHMARK.md) + [10_ALPHA_E2E_VALIDATION_TASKS.md](10_ALPHA_E2E_VALIDATION_TASKS.md) + [11_ALPHA_ROADMAP_AND_RESOURCES.md](11_ALPHA_ROADMAP_AND_RESOURCES.md)
- 选型/决策/自审：[09_TOOL_STRATEGY_F01_VALIDATION.md](09_TOOL_STRATEGY_F01_VALIDATION.md) + [12_DECISION_REGISTER.md](12_DECISION_REGISTER.md) + [13_FINDINGS_AND_SELF_REVIEW.md](13_FINDINGS_AND_SELF_REVIEW.md)
- 所有机器可读证据：`evidence/`（core-contracts、design-method schema/example、capability-map、benchmark-plan、alpha-e2e-tasks、tool-validation-plan、roadmap、decision-register、consistency-checks、environment-probe、research-index）。
- 单文件合并版：`A3_4_ALPHA_BLUEPRINT.md`。

## 全局已固定（来自 Human，不可在本轮重开）

1. **第一专业领域 = 商业空间设计**（定位/客群/业态/经营 + 空间规划/顾客旅程/展示转化/三线/运营/成本/工程验证），不是室内装修/摆家具/效果图。
2. **第二专业领域 = 住宅空间设计**，作为**跨领域泛化验证**，不是立即做第二独立产品。
3. **初期市场 = 中国大陆**；规范/标准/地区/版本/适用条件必须**可配置**，不得把中国大陆规则写死为唯一规则。
4. 强制规范/科学原理/行业经验/美学方法/未验证假设必须分级，不能混为事实。
5. A3-4 only：不做实现、不改 main 代码、不合并 T2 branch、不启动 A4/A2-1/A2-2/Viewer 重构。


## 12 项交付要求 → 文件

| # | 交付 | 文件 |
|---|---|---|
|1|产品定义与能力地图|01|
|2|商业空间专业能力模型|02|
|3|住宅泛化验证模型|03|
|4|Design Core Alpha总体架构|04|
|5|核心数据模型和契约|06 + core-contracts.json|
|6|DesignMethod 执行机制|05 + design-method.schema/example/registry|
|7|Agent Runtime 与工具接口|07|
|8|专业评估与证据系统|08 +04/06|
|9|端到端验证任务与 Benchmark|10 +08 +alpha-e2e-tasks/benchmark-plan|
|10|技术选型和实证验证计划|09 +tool-validation-plan/environment-probe|
|11|Alpha 实施路线及成本风险|11 +roadmap|
|12|关键产品决策登记|12 +decision-register|

## 本轮的硬结论

- **Alpha 生命周期的最小完整切片** = 一个新合成商业任务 **AC-01** 的完整决策包（输入/策略假设/空间策略/方法/≥2方案/评估/证据/决策/版本/迭代）；加一个住宅探针 **AR-01** 检验 Design Core 跨领域复用。**不是**知识库平台，**不是**完整 3D/BIM，**不是**自动商业预测。
- **Design Core** 自持：DesignKnowledge/DesignMethod/DesignIntent/DesignExecution/DesignEvaluation/EvidenceRecord/EvaluationRecord/DecisionRecord/VersionRevision + 证据/版本/权限门。外部可换：几何内核、几何测量、IFC/BIM、渲染、结构/环境仿真、运营数据。
- **方法可执行是硬门槛**：`DesignMethod` = typed inputs + bound tool capabilities + checkable steps + validators + failure/degradation + executionClass + lifecycleState。`DRAFT`/自然语言 steps 不能被调用；未实现或未验证的状态不能标“可自动执行”。
- **Alpha 不把 T2 当答案**：旧 A3-1S/T1/T2 的设计布局、B1 参数或旧状态不进入新任务答案；保留为工程/回归证据时也冻结不复用为设计答案。
- **F-01 暂无外部工具实测**：本轮只有环境探测（Blender/Rhino/Revit/Archicad 无命令；Python 无 ortools/shapely/ifcopenshell/trimesh/ezdxf/numpy；Node 无 manifold-3d/three；有 playwright 包）。因此关键选型是**待实测的候选**，09 给出对照实验设计；不能凭文档宣布 Blender/CP-SAT 等已验证优劣。
