# 00. A3-4-FR Findings Resolution Summary

> 基于 A3-4 fixed **`b63e33b264a252ebc4949b158994461397cc96f0`** / round04；本轮只修 findings/文档/契约/测试设计。原始finding保留在 `evidence/findings-register.json`，状态 **`HARNESS_RESOLUTION_SUBMITTED_PENDING_INDEPENDENT_REVIEW`**，**未关闭、未Human accepted**。

## 1. Findings 与修正结论

| Finding | 根因（A3-4） | 本轮修正 | 证据状态 |
|---|---|---|---|
| **A34-FR-F-01 生命周期不一致** | 05 规定 DRAFT→REVIEWED→IMPLEMENTED→**TESTED**→VALIDATED→ACTIVE→DEPRECATED；06 `methodLifecycle` 漏 TESTED；同时有独立 `implementationState`（SPEC_ONLY/PROTOTYPE/TESTED/VALIDATED）和 `active`，可能互相冲突。 | **lifecycleState 唯一可写权威**、七态完整；`implementationState`/`active` 退役（只 legacy import/derived view）；只有 ACTIVE + `isExecutable`通过才可执行；转换须带审核/实现/测试/独立验证/启用 gate；旧字段冲突隔离；10 seed 均 DRAFT。更新 schema/example/registry/docs。 | `01_F01...`, `method-lifecycle-model.json`, `state-transition-test-cases.json`；设计级自审通过，等待独立复审 |
| **A34-FR-F-02 无解/异常混淆** | 05 对无解写 `SUCCEEDED/FAILED?`，缺 resultStatus/evidenceStatus 字段，`runStatus`/`PARTIAL`含义模糊；超时/工具崩溃/缺输入可能被误读为设计FAIL。 | 五字段分工与11情形矩阵：正常既有可行解也有**正常证明无解**都SUCCEEDED；无解=SUCCEEDED+FAIL+INFEASIBLE；超时/输入/工具/权限/取消=NOT_VERIFIED+UNDETERMINED；专业待判=PENDING_PROFESSIONAL+AWAITING_REVIEW；只有SUCCEEDED可有设计PASS/FAIL。更新core-contracts/05/06/07/08/10/benchmark等。 | `02_F02...`, `status-model.json`；设计级自审通过，等待复审 |
| **A34-FR-F-03 AC-01面积** | 旧文将252称gross fixture并说六类合计min198/max300；252作为可分配total时实际超出net，墙/柱/井/设备、overlap、all-max边界未完整定义，可能重复计入/漏计/超配仍PASS。 | 定义 gross 264.96（外墙0.20假设）→usable252→net249.48（扣柱0.36/井2.16）；六类(含circulation一次)sum=249.48±0.01；各自[min,max]；不重叠/无遗漏/union覆盖；all-max300不是目标；缺几何UNKNOWN/NOT_VERIFIED；无解/invalid区分。更新AC-01 fixture/10/08/contracts。 | `03_F03...`, `area-model-ac01.json`, `area test cases`；设计级自审通过，等待复审 |

## 2. 关键 before/after（只看差异）

| 项 | A3-4 fixed b63e33b | A3-4-FR |
|---|---|---|
| 方法生命周期权威 | `lifecycleState` + `implementationState` + `active` 三处可能冲突；06枚举漏TESTED | **`lifecycleState` 唯一权威**（含TESTED）; 旧 `implementationState`/`active` 退役（legacy/derived）；10 seed DRAFT/executable=false |
| 方法可执行条件 | "active且TESTED/VALIDATED" 等混用 | `lifecycleState=ACTIVE` **且** `isExecutable(method,now)`（validation/activation有效、能力/权限有）；任何非ACTIVE不执行 |
| 正常无解 | "SUCCEEDED/FAILED?（明确）" | `SUCCEEDED + FAIL + INFEASIBLE + E_DESIGN_INFEASIBLE + SUFFICIENT`；不是运行FAIL |
| 超时/异常/缺输入 | 缺五字段；可能被判FAIL/BLOCKED_EXTERNAL | 五字段矩阵；evaluation=NOT_VERIFIED/result=UNDETERMINED；不会误报设计FAIL |
| AC-01 area basis | 252称gross fixture；min198/max300；deduct未明 | gross264.96（外轮廓含墙）；usable252；**net249.48**；六program sum=249.48±0.01；all-max不要求；overlap/coverage/unknown规则完整 |
| 结果对象 | `DesignExecution.runStatus` 独立旧field；EvaluationRecord only `status` | `DesignExecution.outcome`五字段聚合；EvaluationRecord新增`evaluationStatus/resultStatus/evidenceStatus/errorCode/executionRef`；旧runStatus/PARTIAL退役 |

## 3. 本轮实际改了哪些文件

见 `05_IMPACT_AND_CONSISTENCY.md` 与 `evidence/impact-analysis.json`。高层：A3-4 04/05/06/07/08/10/11/12/13/00/01/README + evidence/core-contracts, design-method.schema/example/registry, alpha-e2e-tasks, capability-map, roadmap, decision-register, tool-validation-plan; combined blueprint regenerated。新增 A3-4-FR docs + machine models + test case designs + self-check。
**没改**：产品源代码/正式 main 代码、A3-2 实验分支、Vena JSON、469 dirty、真实墙体/门洞/结构/A-B、A4/A2-1/A2-2/Viewer。**AC-01任务方向、A3-4产品方向与架构原则不变**；只澄清状态/面积契约。

## 4. 自审结果与边界

- 结构/交叉引用一致性：`evidence/consistency-checks-fr.json`（本次生成并检查，见05）。
- 原 findings 仍保留：`findings-register.json` 中 `closed:false`, `acceptanceRecorded:false`。审查结论未由我方改写。
- **SELF_REVIEW_PASS只指本轮 findings 修正文档/契约自审；不代表 ChatGPT 复审、Human acceptance、Design Core Alpha 实现、A0/A1获批或真实项目验证。**
- 下一状态：等待 Human 对 A0/A1 是否立项决策（A3-4 D-11 等）与 ChatGPT 复审该修正。没有自动授权开发。
