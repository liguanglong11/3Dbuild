> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# A3-4 Executive Summary — Product Definition & Design Core Alpha Architecture

> 2026-12-21 · research/architecture only · statuses: **SELF_REVIEW_PASS**（自审）/ **BLOCKED_BY_HUMAN_DECISION**（开发/产品方向）/ **BLOCKED_BY_EXTERNAL_DEPENDENCY**（真实数据/专业）/ **NOT AUTHORIZED**（产品开发/部署）

## 1. 产品是什么

**MAIBuild 是 AI-native 的商业空间与住宅设计「决策 + 证据」平台，而不是更会点建模软件的按钮机器人，也不是渲染器/AutoCAD 复制品。**

第一域商业空间：将商业定位/客群/业态/经营假设 → 空间程序/关系/旅程/三线/体验 → 概念方案 → 专业检查 → 比较/迭代 → 成本与经营假设 → 可审阅的设计决策包。
第二域住宅：只用于证明 Design Core 的跨领域复用（同一数据对象/方法运行时/评价/证据/版本），不是现在的第二产品。

**Alpha（本蓝图）交付的是**：以一个新商业合成任务 `AC-01` 为核心的端到端决策包（≥2 方案、评估、证据、决策、版本、迭代），并跑一个住宅泛化探针 `AR-01`。**不交付**完整几何内核、BIM/IFC、逼真渲染、施工图、完整规范库、自动营业预测。

## 2. 八个必须回答

1. **MAIBuild最终应该是什么？** 一个 AI 总监/专业团队可审计的「设计决策与证据平台」：Agent 主导研究/构思/计算/比较/迭代，专业人员和业主在明确 gate 上审阅/签字；输出决策依据与受限说明，而非只有模型/效果图。
2. **Design Core哪些必须自己拥有？** 设计语义/需求与意图、DesignKnowledge/DesignMethod、执行计划与 Agent-native 接口、DesignEvaluation/EvidenceRecord/EvaluationRecord、DecisionRecord、版本/变更/权限与数据治理。**可外调**：通用几何内核/精确实体建模、IFC/BIM 生态系统、结构/环境/声学等专业求解/仿真、高保真渲染、商业/运营数据、外围 assets。**协同**：布局求解、几何测量、专业预检与专业签认。
3. **如何让 AI 真正有专业能力？** 不是让 LLM 背规范；是让能力成为可执行 `DesignMethod`：绑定 typed inputs、工具步骤、验证器、失败/降级、执行权限、证据等级与人工复核；DesignIntent/Execution/Evaluation/Decision 产生可追溯记录，经验/大师理论只有条件性启发，不能当强制规则。
4. **商业空间如何从需求到工程闭环？** `商业定位/假设 → offer/业态 → 程序与adjacency → 顾客旅程/三线/展示触点 → 方案/空间 → 自动指标+专业预检 → 评估/比较 → Evidence/Decision → 版本 → 反馈/POE → 更新假设`。可算指标（面积/容量/visibility等）与必须真实数据的指标（客流/POS/转化/收入/回本）分开；后者不能由几何推断。
5. **如何证明不是单案例定制？** 用新的 AC-01（不沿用 A3-1S/A3-2-T1/T2 的旧 B1 布局/参数/答案）+ 独立住宅 AR-01 + 隐藏新场景 holdout；同一对象/运行时/方法协议；评分冻结/盲法/专业评审/未知项诚实/失败恢复；测量跨域复用比例和重复任务效果；T2 89 自评不能作为证明。
6. **Alpha 最小完整产品切片？** 一个商业任务从输入到决策包 + 一个住宅跨域探针。含：需求/未知清单、≥2 方案、6–10 个方法契约（实际可执行的子集）、25± 自动 checks/指标、成本参考+exclusions、evidence/eval/decision/version、一次局部改变+回滚、HTML/JSON/2D（可选 existing 3D）。**不含**：B-Rep、IFC/BIM、逼真渲染、自动规范符合/施工/收益预测。
7. **下一阶段最值得投入？** `Design Knowledge/Method + Evaluation/Evidence schema核心` 和 `AC-01 端到端垂直切片`；同时做 `CP-SAT vs 枚举` 对比与少量 2D geometry 工具对照；真实数据/专业评审的预算。不要先建全自研几何内陷、完整 BIM、高保真渲染或巨型知识库。
8. **哪些仍需Human？** 见 12：包括是否批准 Alpha 开发/范围/预算、首个试点客户/数据与合规、区域标准与可接受门槛、专业签认/责任、供应商/许可/数据驻留、是否接受住宅探针的非产品化定位。**证据-ready 的默认建议已在J给出**，不是把全部问题推回去。

## 3. 推荐决策（先给结论）

- **做**：`Design Core Alpha` 作为**modular monolith + plugin-like domain packs**；保留 MBP 的 revision/commit/revert 作为版本基础；设计评价/证据/决策对象做一等到。
- **不做**：完整自研 B-Rep/CFD/FEM、提早 IFC/BIM 全平台、高保真渲染引擎、全领域自动规范库；**不用** T2 自评或 B1 设计答案作验收金标准。
- **工具策略**：Alpha 使用最少依赖的内部确定性2D检查/枚举/几何测量；CP-SAT、Shapely、IfcOpenShell、Blender 等是**待实测候选**，要按 09 的受控实验决定；Computer Use 只作 fallback。
- **Alpha gate**：AC-01 完成度、≥2 实质不同方案、核心未知项不被填造、评价/证据/决策可追溯、局部修改+rollback、住宅探针同core，**且由独立reviewer按预先冻结的rubric评审**；自评仅诊断。

## 4. 三条战略要点（A3-3 之后进一步收束）

1. **以设计决策为产品单位**：不要以“生成模型/图谱数量/知识条目”KPI衡量，以可审阅的设计决策包与证据链衡量。
2. **用一条垂直闭环去驱动知识/方法建设**：A3-3 F-04 所警示的纯知识管理被纠正：所有知识条目/方法必须先服务 AC-01/AR-01；未被调用的知识不进入 Alpha。
3. **诚实的不确定性就是能力**：`NOT_VERIFIED`/`ASSUMPTION_BASED`/`UNKNOWN` 是系统核心输出，不允许被友好的UI/自评分/渲染图淹没。

## 5. 交付与状态

A–J（12项）在本目录；机器证据在 `evidence/`；F-01..F-05 与一致性自审见 13。
**SELF_REVIEW_PASS只指研究/架构文档、契约与自审通过。不得解读为产品能力已实现、Alpha 通过、获得主线授权或具备专业签章。**
