# 06. Original Findings Register (A3-4 独立审查，原文保留)

> Source: Human-provided independent review, 2026-12-21; base content `b63e33b264a252ebc4949b158994461397cc96f0` / round04. 以下 finding 原文保留；JSON: evidence/findings-register.json。**resolution submitted for review, not closed/accepted.**

## A34-FR-F-01 — DesignMethod lifecycle consistency

**Original finding（未改）**

> 解决 05 DesignMethod Execution Contract 与 06 Core Data Contracts 的状态定义不一致。要求：统一 lifecycle 与 implementationState 的职责；明确唯一权威状态字段；补齐状态枚举及转换规则；定义 DRAFT、REVIEWED、IMPLEMENTED、TESTED、VALIDATED、ACTIVE、DEPRECATED 的准确含义；明确审核、测试、验证和启用之间的依赖关系；定义非法状态转换及兼容性处理；更新相关 Schema、Registry、Runner、Validator 契约。不得将 SPEC_ONLY 方法误判为可执行方法。

- resolutionStatus: `HARNESS_RESOLUTION_SUBMITTED_PENDING_INDEPENDENT_REVIEW`
- closed: `false` · acceptanceRecorded: `false`
- resolution: `../A3-4-FR_2026-12-21/`对应文档与机器模型；待独立复审。

## A34-FR-F-02 — No-solution execution status

**Original finding（未改）**

> 明确区分执行过程是否成功与设计方案是否可行。至少定义：求解器正常完成并找到可行解；求解器正常完成并证明无解；求解器达到时间限制未能证明有解或无解；输入数据不完整或违反前置条件；工具异常、崩溃或外部依赖不可用；需要专业人员判断，自动化无法完成结论。统一 executionStatus/evaluationStatus/resultStatus/errorCode/evidenceStatus，明确每种情形的状态组合、输出结构和处理方式。特别要求：求解器正常运行并证明无解，应视为执行成功，但设计评价为 FAIL。求解器异常或证据不足，不得误报为设计 FAIL。

- resolutionStatus: `HARNESS_RESOLUTION_SUBMITTED_PENDING_INDEPENDENT_REVIEW`
- closed: `false` · acceptanceRecorded: `false`
- resolution: `../A3-4-FR_2026-12-21/`对应文档与机器模型；待独立复审。

## A34-FR-F-03 — AC-01 area accounting

**Original finding（未改）**

> 明确 AC-01 的完整面积模型。至少定义：建筑面积、可用面积、净使用面积的区别；墙体、柱、服务井、设备空间的扣除或计入规则；交通空间和功能空间的归属；功能空间之间是否允许重叠；面积边界和计算精度；总面积与各功能面积之间的约束关系；缺失几何信息时的 UNKNOWN/NOT_VERIFIED 处理；面积约束冲突和无解的报告机制。明确 252m² 场地与六类功能面积区间的计算关系。不能简单要求六类功能面积同时达到最大值，也不能允许功能面积之和超过有效可用面积而仍然 PASS。

- resolutionStatus: `HARNESS_RESOLUTION_SUBMITTED_PENDING_INDEPENDENT_REVIEW`
- closed: `false` · acceptanceRecorded: `false`
- resolution: `../A3-4-FR_2026-12-21/`对应文档与机器模型；待独立复审。

