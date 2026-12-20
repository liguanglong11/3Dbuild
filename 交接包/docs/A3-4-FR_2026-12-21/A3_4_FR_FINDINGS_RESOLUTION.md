# A3-4-FR · Findings Resolution — 完整修正报告

> Round 3DBUILD-20261221-05 (pending); base content b63e33b264a252ebc4949b158994461397cc96f0 / round04. Findings correction submission pending independent review; original findings preserved NOT closed/accepted. Research/contracts only; no product code, no A0/A1 authorization.


---

# A3-4-FR — Findings Resolution(2026-12-21)

> **范围：**仅 findings 修正、架构契约澄清、研究文档/测试设计更新。**没有产品代码/Design Core Alpha 实现，没有合并 A3-2 分支，没有生产部署、Vena数据编辑、469 dirty清除、真实项目设计修改，也没有启动 A0/A1 开发。**
> **基础：** A3-4 固定内容 commit **`b63e33b264a252ebc4949b158994461397cc96f0`** / round **`3DBUILD-20261221-04`**；本轮从当前 main `97a8b825…`（含 A3-4 发布记录，内容与 b63 相同）建 FR 分支。
> **本轮 FIXED DELIVERY round：** `3DBUILD-20261221-05`（待发布；基于 round04/b63e33b 的 findings 修正）。
> **状态：** A3-4-FR 文档与契约自审 **`SELF_REVIEW_PASS`**（仅代表修正提交）；**原始 findings 未被标 closed/accepted**，修正状态均为 **`HARNESS_RESOLUTION_SUBMITTED_PENDING_INDEPENDENT_REVIEW`**。A0/A1立项 **`BLOCKED_BY_HUMAN_DECISION`**；真实数据/专业确认 **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**；产品开发/部署 **`NOT_AUTHORIZED`**。

## 读什么

1. [00_FINDINGS_RESOLUTION_SUMMARY.md](00_FINDINGS_RESOLUTION_SUMMARY.md) — 修改清单、根因、前后对比、影响文件和结果；先看这个。
2. [01_F01_METHOD_LIFECYCLE.md](01_F01_METHOD_LIFECYCLE.md) — F-01：唯一 lifecycleState、七态、转换、审核/实现/测试/验证/启用门、兼容性。
3. [02_F02_OUTCOME_STATUS_MODEL.md](02_F02_OUTCOME_STATUS_MODEL.md) — F-02：executionStatus / evaluationStatus / resultStatus / errorCode / evidenceStatus 六类情形全表。
4. [03_F03_AC01_AREA_MODEL.md](03_F03_AC01_AREA_MODEL.md) — F-03：gross/ usable/ net、墙柱井设备、circulation、overlap、精度、全部约束、252→249.48。
5. [04_TEST_CASES.md](04_TEST_CASES.md) — 状态转换/状态组合/面积边界和冲突测试设计（设计，不是实现测试）。
6. [05_IMPACT_AND_CONSISTENCY.md](05_IMPACT_AND_CONSISTENCY.md) — 影响范围、交叉引用、自审。
7. [06_ORIGINAL_FINDINGS_REGISTER.md](06_ORIGINAL_FINDINGS_REGISTER.md) — 原始审查 finding 原文与未关闭标记（JSON：evidence/findings-register.json）。
8. 机器模型：`evidence/method-lifecycle-model.json`, `status-model.json`, `area-model-ac01.json`, `state-transition-test-cases.json`, `impact-analysis.json`, `consistency-checks-fr.json`等；合并版 `A3_4_FR_FINDINGS_RESOLUTION.md`。

## 修改了什么（一句话）

- **F-01**：`DesignMethod.lifecycleState` 是**唯一**可写权威状态，七态含 TESTED；旧 `implementationState`/`active` 退役为 legacy/派生视图。只有 ACTIVE 且 `isExecutable(method,now)` 可执行；十个 seed 统一为 **DRAFT/executable=false**，绝不因旧 SPEC_ONLY 被当作可执行。
- **F-02**：将“运行正常完成”与“设计可行/结论”彻底分开。正常证明无解 = **SUCCEEDED + FAIL + INFEASIBLE + E_DESIGN_INFEASIBLE + SUFFICIENT**；超时/缺输入/工具异常/权限 = **NOT_VERIFIED + UNDETERMINED**，不得误报设计 FAIL；专业待判 = **WAITING_REVIEW + NOT_VERIFIED + PENDING_PROFESSIONAL + AWAITING_REVIEW**。
- **F-03**：AC-01 不再把 252 当 gross，也绝不把 252/264.96当可分配总数：**gross(外轮廓含假定0.20外墙)=264.96；usable(外墙内侧)=252.00；net usable=252−0.36柱−2.16井=249.48**。六类program（circulation为独立第六类，只一次）总和=249.48±0.01；各自min–max；不重叠、不漏计；**不要求全部max300**。区间198–300保持原样。

## 状态边界

- 本轮修正**不修改** A3-4 产品方向（商业第一域/住宅泛化）、架构原则、AC-01任务目标、评估任务方向；
- A3-4 原有 A3-3 finding 回应（旧 F-01..F-05）保留在 `../A3-4_2026-12-21/13_FINDINGS_AND_SELF_REVIEW.md`；**别与 A3-4-FR 的 F-01/F-02/F-03 混淆**，新审查 label 在本目录为 `A34-FR-F-01`等。
- 不把 “ChatGPT review 提出” 的 finding 改写成已关闭；需要 ChatGPT/Human 复审后才可能 `accepted/closed`。
- 不把自审、设计测试案例当实现测试/产品通过。


---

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


---

# 01. F-01 — DesignMethod 生命周期单一权威与转换

> 修复 A3-4 05/06 的状态定义不一致。机器权威：`evidence/method-lifecycle-model.json`；schema=`../A3-4_2026-12-21/evidence/design-method.schema.json`（已更新）；registry/example已更新。**只设计，不实现。**

## 1. 旧问题（根因）

A3-4 fixed b63e33b 同时有：
- `lifecycleState`：05 写成 `DRAFT→REVIEWED→IMPLEMENTED→VALIDATED→ACTIVE→DEPRECATED`（无TESTED）；06 enum `methodLifecycle` 也漏TESTED；
- `implementationState`：`SPEC_ONLY/PROTOTYPE/TESTED/VALIDATED`；
- `active`：独立 boolean。
三个字段含义重叠且可矛盾（例如 lifecycle VALIDATED 同时实现状态 PROTOTYPE/active false；VALIDATED但从未激活、active却未显式解除）。读者无法确认哪个加“可执行”。**修正不是多补值，而是删掉双权威。**

## 2. 唯一权威与退役字段

- **唯一可写权威：`DesignMethod.lifecycleState`（七态）**。其他任何字段/UI/最新记录/旧flag都不能改变或替代它。
- **`implementationState` 退役**：不写入新 DesignMethod / registry；仅在 legacy import 作 hint，不具权威。不得与 lifecycleState 同时存储为双重状态。
- **`active` 退役**：只能作为只读视图 `lifecycleState==ACTIVE AND isExecutable(method,now)` 的派生；不得作为独立可写字段/“有code就算可执行”；旧 active=true 不得跳过gate。
- **`isExecutable`**：只读 predicate = `lifecycleState==ACTIVE` ∧ activation有效(now) ∧ validation accepted & 未过期 ∧ required capabilities available ∧ no blocking gate. 若validation过期/工具缺失，lifecycle仍是ACTIVE但不可执行，需要补证据或deprecate。
- **`executionClass`** 不是 lifecycle；它是执行权限类型（AUTO_CHECK / AUTO_WITH_GATE / PROFESSIONAL_CONFIRMATION / ADVISORY_ONLY / HUMAN_APPROVAL_REQUIRED）。

## 3. 七态准确定义

| state | 含义 | 进入证据 | 可执行？ |
|---|---|---|---|
| DRAFT | 初始契约草案，可未完整、未审核 | 创建 | 否 |
| REVIEWED | 内容/适用/不适用/来源/证据/review要求完成且**独立content review通过** | reviewRecord=approved、reviewer≠author、scope覆盖 | 否 |
| IMPLEMENTED | 每个步骤绑定到具体实现/工具capability版本，schema绑定验证完成 | implementationRef、all toolCapabilities resolve | 否 |
| TESTED | 该版本所有contract/negative/reproducibility tests通过 | 测试记录/hash/inputs；失败则留IMPLEMENTED | 否 |
| VALIDATED | **独立validation report**接受；声明scope/fixtures/limits；验证者非实现者 | validation report accepted、scope、evidence refs | 否（尚未启用） |
| ACTIVE | 有具名activation/allow-list gate、owner/scope/region/validUntil；前面门仍有效；可对新运行启用的声明scope | activationRecord、validation valid、无blocking | **仅isExecutable=true** |
| DEPRECATED | 退役；不再新执行；历史可读；版本终态 | deprecationRecord/reason | 否 |

## 4. 允许转换与依赖（唯一图）

```
DRAFT → REVIEWED → IMPLEMENTED → TESTED → VALIDATED → ACTIVE
             (任一非终态 → DEPRECATED)
```
- **仅向前，不跳级、不逆序、不重复。** 状态只在下列 gate 全满足时改变；否则状态留在原处并记录拒绝/失败事件，不能“自动改善”。
- 任一语义/contract/tool binding改变→新版本从 DRAFT 开始，旧版本状态不能继承（可把旧版 deprecate，但新版本不继承验证）。
- DEPRECATED 是终态，不能回ACTIVE；要新版本从DRAFT。
- 转换的 required evidence 表及 `noBackwardTransitions:true` 在JSON。`allowedTransitions`仅11条（6条forward + 5条任意非终态→DEPRECATED；DRAFT→DEPRECATED also included via loop -> total? 6 forward plus 6 deprecations? Let's count: states=7, nonterminal6 → deprecations6, plus 5 forward? DRAFT→REVIEWED,...VALIDATED→ACTIVE =5. So 11 total. okay.)
- 非法例：DRAFT→ACTIVE、REVIEWED→VALIDATED、IMPLEMENTED→ACTIVE、TESTED→ACTIVE、VALIDATED→TESTED、DEPRECATED→ACTIVE、DRAFT→IMPLEMENTED、REVIEWED→TESTED、IMPLEMENTED→VALIDATED、ACTIVE→DRAFT、REVIEWED→REVIEWED；全部 E_METHOD_STATE_TRANSITION（列表+测试 cases）。
- `review_fail`→state stays DRAFT（无transition）；`test_fail`→IMPL state remains; `validation_fail`→TESTED; `activation_denied`→VALIDATED。记录失败原因/证据，不通过。

## 5. 审核/测试/验证/启用依赖

- REVIEWED 只需审核完成，不要求 code/test。
- IMPLEMENTED 只代表有完整绑定，不代表test或验证。
- TESTED 只代表contract tests通过，**不能解锁自动调用**。
- VALIDATED 是该scope独立验证接受，**仍不可执行**。
- ACTIVE 需要 activation记录+有效validation+scope/region/validUntil+能力可用；不是“自动从VALIDATED来”。
- **运行时每次**还需required capability可解析、权限、input evidence、未过期；这由isExecutable检查，不改lifecycleState本身（如过期须新validation或DEPRECATE；不允许默默bypass）。

## 6. 旧字段兼容

- Import：忽略旧active权威；`implementationState`只作hint，不直接决定状态；以证据门（review/impl binding/test/validation report/activation record）计算已实达最高level。缺证据→更低状态（可能DRAFT）；不得跳级到ACTIVE。
- 旧字段与证据冲突：`E_STATE_CONFLICT` quarantine for review；不得取更高。
- 典型旧组合：旧lifecycleState DRAFT + implementationState SPEC_ONLY + active=false → DRAFT（正常）。
- 旧 `VALIDATED` + `active=true`（无validation report/activation record）→不能 auto ACTIVE/VALIDATED；必须回落到有证据的状态（无证据=DRAFT）并留审计。
- A3-4 seed registry十项：已全部规范化 **lifecycleState=DRAFT, executable=false**（旧SPEC_ONLY/active字段从canonical对象移除）；没有review/implementation/test/validation/activation门证据；T2原型不自动升级。

## 7. Schema/Registry/Runner/Validator行为

- Schema：required移除 implementationState/active；lifecycleState enum七态；required/min constraint by state: transitionRefs + gateRecords门。旧字段不再 accepted properties（legacy导入另由迁移工具读取，不是新contract）。
- Registry：每method `lifecycleState:DRAFT`, `executable:false` (read-only computation), no legacy fields; `authorityField:lifecycleState`.
- Runner：start前检查 `isExecutable`；失败→E_METHOD_NOT_ACTIVE/E_METHOD_NOT_VALIDATED/E_VALIDATION_EXPIRED/E_TOOL_UNAVAILABLE，绝不运行DRAFT/未验证。步骤调用记录；任何state attempt记录audit。
- Validator：验证枚举、转换历史（from/to单调，证据存在）、无过期、无冲突别名；非法→quarantine，不得 guessed promotion；state-specific gate tests。
- Test cases：`state-transition-test-cases.json`（valid11/illegal10/gate+legacy12，全部设计未运行）。这与真实Alpha实现测试区分。

## 8. 未关闭/限制

本轮是契约修正；没有Runtime实现/没有实际unit test执行。等待独立复审；原finding状态保持 submitted待审。没有代码、没有开发授权。


---

# 02. F-02 — 执行/评价/结果/错误/证据状态分离

> 机器权威：`evidence/status-model.json`。修正 A3-4 无解写成 `SUCCEEDED/FAILED?`、`runStatus`/`PARTIAL`含混、没有resultStatus/evidenceStatus的问题。**设计模型，未实现。**

## 1. 为什么必须五字段分离

- `executionStatus`：**过程**是否正常完成（包括正常完成证明无解）。
- `evaluationStatus`：**设计结论**（通过/不通过/未验证/假设基础/不适用）。
- `resultStatus`：**可行性/求解结果**（可行/条件可行/不可行/未确定/待专业/不适用）。
- `errorCode`：诊断码；**non-null不等于执行失败**（正常无解是`SUCCEEDED`但`E_DESIGN_INFEASIBLE`）。
- `evidenceStatus`：证据充分性/审查状态（充分/暂定/不足/待审/不适用）。
五者不是单一有序等级，不得合成“runStatus”或平均分。`runStatus`和`PARTIAL`分别退化为executionStatus别名/INCOMPLETE。

## 2. 规范枚举

- **executionStatus**: PLANNED, RUNNING, WAITING_INPUT, WAITING_REVIEW, SUCCEEDED, INCOMPLETE, BLOCKED, FAILED, CANCELLED。
- **evaluationStatus**: PASS, FAIL, NOT_VERIFIED, ASSUMPTION_BASED, NOT_APPLICABLE（沿用）。
- **resultStatus**: FEASIBLE, FEASIBLE_CONDITIONAL, INFEASIBLE, UNDETERMINED, PENDING_PROFESSIONAL, NOT_APPLICABLE。
- **evidenceStatus**: SUFFICIENT, PROVISIONAL, INSUFFICIENT, AWAITING_REVIEW, NOT_APPLICABLE。
- **errorCode**: null; E_DESIGN_INFEASIBLE; E_TIMEOUT; E_BUDGET_EXHAUSTED; E_INPUT_INCOMPLETE; E_INPUT_INVALID; E_PRECONDITION_FAILED; E_TOOL_UNAVAILABLE; E_TOOL_ERROR; E_PERMISSION; E_PROFESSIONAL_REVIEW_REQUIRED; E_CANCELLED。
（`E_AREA_*`等method级detail code可以进一步细分，不改变这五点含义。）

## 3. 六类要求情形 → 状态组合（完整11行见JSON）

| 情形 | executionStatus | evaluationStatus | resultStatus | errorCode | evidenceStatus |
|---|---|---|---|---|---|
| 1a 求解器正常完成，且所有必需输入验证/可行解 | SUCCEEDED | PASS | FEASIBLE | null | SUFFICIENT |
| 1b 正常完成，可行但依赖假设（AC-01典型） | SUCCEEDED | ASSUMPTION_BASED | FEASIBLE_CONDITIONAL | null | PROVISIONAL |
| 2 正常完成并证明无解 | **SUCCEEDED** | **FAIL** | **INFEASIBLE** | E_DESIGN_INFEASIBLE | SUFFICIENT |
| 3 时间/资源限制，未证明有/无解 | INCOMPLETE | NOT_VERIFIED | UNDETERMINED | E_TIMEOUT/E_BUDGET_EXHAUSTED | INSUFFICIENT |
| 4a 输入数据不完整 | WAITING_INPUT | NOT_VERIFIED | UNDETERMINED | E_INPUT_INCOMPLETE | INSUFFICIENT |
| 4b 输入非法/前置条件违背 | BLOCKED | NOT_VERIFIED | UNDETERMINED | E_INPUT_INVALID/E_PRECONDITION_FAILED | INSUFFICIENT |
| 5a 工具外部依赖不可用/权限 | BLOCKED | NOT_VERIFIED | UNDETERMINED | E_TOOL_UNAVAILABLE/E_PERMISSION | INSUFFICIENT |
| 5b 工具崩溃/异常/坏返回 | FAILED | NOT_VERIFIED | UNDETERMINED | E_TOOL_ERROR | INSUFFICIENT |
| 6 需要专业人员判断 | WAITING_REVIEW | NOT_VERIFIED | PENDING_PROFESSIONAL | E_PROFESSIONAL_REVIEW_REQUIRED | AWAITING_REVIEW |
| 7 用户/策略取消失败/未继续 | CANCELLED | NOT_VERIFIED | UNDETERMINED | E_CANCELLED | INSUFFICIENT |
| 8 不适用 | SUCCEEDED | NOT_APPLICABLE | NOT_APPLICABLE | null | NOT_APPLICABLE |

**硬规则**：只有 executionStatus=SUCCEEDED 才可产生 PASS/FAIL/ASSUMPTION_BASED/NOT_APPLICABLE；WAITING_REVIEW 须由专业reviewer另发 EvaluationRecord 后才可形成 verdict。超时/缺输入/工具不可用/崩溃/取消/权限问题不得是设计FAIL。无解仅当有unsat proof/无可行候选 + solver正常完成；不能把“还没找到”当证明。PASS requires SUFFICIENT；ASSUMPTION_BASED→PROVISIONAL；NOT_VERIFIED→INSUFFICIENT或AWAITING_REVIEW。若多个维度/候选，保留分项，不平均；aggregate outcome只对完整的评价scope给结论，否则NOT_VERIFIED/UNDETERMINED并列出未决。

## 4. 输出结构（DesignExecution.outcome）

```
DesignExecution.outcome = {
  executionStatus, resultStatus, evaluationStatus, errorCode, evidenceStatus,
  summary, missingRequirements[], limitations[], conflictRefs[]?, proofRefs[]?,
  evaluationRecordRefs[]
}
```
- `DesignExecution.outcome`是**唯一五字段聚合视图**；`EvaluationRecord`按维度仍有自己的 `evaluationStatus/resultStatus/evidenceStatus/errorCode/executionRef`（coherence校验：不得与聚合矛盾）。
- `proofRefs`: 无解时 unsat proof/conflict reasons；`missingRequirements`: 缺输入/owner/required evidence。
- `evidenceRefs`统一来源；错误/限制不可藏在message。

## 5. F-03 联动（面积无解与异常）

- AC-01 面积输入完整、solver正常证明 Σmin>249.48 或 Σmax<249.48 → `SUCCEEDED + FAIL + INFEASIBLE + E_DESIGN_INFEASIBLE (+ detail E_AREA_MIN_EXCEEDS_NET/E_AREA_MAX_BELOW_NET) + SUFFICIENT`。
- 缺墙/柱/井几何 → `WAITING_INPUT + NOT_VERIFIED + UNDETERMINED + E_INPUT_INCOMPLETE + INSUFFICIENT`；min>max/非法polygon/单位 → `BLOCKED + NOT_VERIFIED + UNDETERMINED`，不是design FAIL。
- 面积合规但全部基于fixture假设 → `SUCCEEDED + ASSUMPTION_BASED + FEASIBLE_CONDITIONAL + PROVISIONAL`；不能作正式PASS/施工依据。
- 面积重叠/多计 → validator判`FAIL`（SUCCEEDED前提是输入合法且计算正常运行）；out-of-tolerance→FAIL；不能以纯数值sum掩盖union/overlap。

## 6. 写入/消费字段（已同步）

- `DesignExecution` 移除`runStatus`/`PARTIAL`，用 `outcome`（五字段）+ `evaluationRecordRefs`。
- `EvaluationRecord` 原来的`status`统一为`evaluationStatus`，增加`resultStatus/evidenceStatus/errorCode/executionRef`。
- `EvidenceRecord.evidenceGrade`仍是证据来源等级（A–D）；`evidenceStatus`是本次评价的证据充分性/权威状态，**两者不同**。
- Runtime错误示例：`E_METHOD_NOT_ACTIVE`、`E_METHOD_STATE_CONFLICT`、`E_TOOL_ERROR`、`E_TIMEOUT`；不得以`BLOCKED_EXTERNAL`代替 tool error。
- Benchmark：假阴性? 超时/坏工具不得计 “design fail”；应计可靠性/未验证；正常unsat算设计未通过但有证明。

## 7. 状态转换（executionStatus）

`PLANNED→RUNNING→{SUCCEEDED,INCOMPLETE,WAITING_INPUT,WAITING_REVIEW,BLOCKED,FAILED,CANCELLED}`；`WAITING_INPUT/WAITING_REVIEW→RUNNING or CANCELLED`；上述terminal状态不再转。没有PARTIAL。更细的 `errorCode`区分原因。此转换与F-01的DesignMethod生命周期无关系。


---

# 03. F-03 — AC-01 面积模型（gross → usable → net → six programs）

> 机器权威：`evidence/area-model-ac01.json`；已同步 `../A3-4_2026-12-21/evidence/alpha-e2e-tasks.json` 与10。**AC-01是合成fixture；此口径不是法定建筑面积/测绘规范。** 原六类面积 ranges 和目标均未改变。AC-01依旧不是真实项目、不作为设计答案。

## 1. 三个面积的概念（本fixture局部定义）

|术语|定义|AC-01值|计入/扣除|
|---|---|---:|---|
|**gross building area（外轮廓估计）** | 外墙外边界包围的单层面积（fixture假定外墙0.20m） = (18+0.4)×(14+0.4) | **264.96m²** | 只用于说明gross与usable差；**不含**可分配总量用途 |
|**usable area（内边界可用面积）** | 外墙内侧包围的建筑面积，含功能区和circulation，未扣固定结构 =18×14 | **252.00m²** | 再扣柱0.36、服务井2.16、已知固定设备（fixture无其他） |
|**net usable area（净可分配面积）** | usable−柱−服务井−已知固定设备；**所有program（含circulation）的总和上限** | **249.48m²** | 等于六个program的应分配总和 |
|functional area / program area | 6个program之一：welcome/retail/cafe/studio/back-of-house/circulation | 见§2 | 六者互斥、合计=net，不能重复计 |

**旧问题**：A3-4把252称“gross fixture（gross interior）”，同时说六类面积range sum min198/max300“gross252可行”；但建筑外墙、柱、井没有入账则252→有效分配面积不是252；`sum max=300>net`不能“都要求到max”，也不允许`sum>net still PASS`。F-03以本模型更正。252仍是“外墙内侧参考面积/场地总面积”，**不是可分配总量**；没有改252基准场地，只是更正其会计分类。

## 2. 六类program（原值不变，PROPOSED_TEST_ASSUMPTION）

| program | min m² | max m² | 归属/说明 |
|---|---:|---:|---|
| entry/welcome |12|24|功能|
| healthy retail display |68|94|功能|
| light cafe |42|62|功能|
| mind-body studio |32|50|功能|
| back-of-house/service |22|36|功能/后场|
| **circulation** |22|34|**独立第六类；合计内只计1次；不能另加到总外**|
| Σ | **198** | **300** | 范围仅算术筛选：198≤249.48≤300 → 有区间解（不是几何可行性证明）|

**不要求六个同时max**：Σmax=300只是上界和；不满足“每个都到max”不是失败；不得把all-max当目标。真实的area分配必须找到每个`area∈[min,max]`且`Σarea=249.48`（±0.01）。

**正确示例（仅算术，不是设计答案）**：welcome18 + retail80 + cafe50 + studio40 + BOH30 + circulation31.48 =249.48；全部在范围，非all-max。用于验证公式，不是AC-01方案。

## 3. 墙体/柱/服务井/设备/交通规则

1. **外墙**：计入gross building estimate，**不计入usable**。从264.96→252的12.96是外墙footprint；不能把gross264.96用于program sum。
2. **柱**：0.60×0.60=0.36，在usable内部、非可分配，**从usable扣→net**；program zone不得覆盖柱（若覆盖，面积不计/需扣回）。
3. **服务井**：1.8×1.2=2.16，非可分配、**扣**；不能用于circulation或后场count。
4. **设备空间**：若有已知固定设备footprint须扣；未给规格/位置→UNKNOWN，不默认为0用于真实施工。**AC-01 fixture只声明柱+井**；其他仅为fixture假设，现实未知。
5. **内墙**：Alpha fixture以零厚分隔边界为约定（不用于施工净面积）；若设计提供内墙尺寸/厚度，应视为非可分配并扣除；不能悄悄忽略。该限制必须在结果中声明。
6. **交通空间**：`circulation` 是独立的第六类program，含在net sum中一次；其他功能区的“内部走道”不能重复算到circulation。不允许另加“额外circulation走廊”而不占六类额度。

## 4. 重叠、边界、覆盖、精度

- 程序zones必须在interior内；**内部两两不重叠**（共享边界零面积允许）；各自面积用实际polygon union/面积计算，不用简要数相加代替。
- 六个zone的union应覆盖net可分配区（扣除柱/井后的区域），误差≤0.01m²；**未分配residual=net−Σarea**（>0.01→E_AREA_UNALLOCATED）。**重叠overlap**>0.01m²→E_AREA_OVERLAP；sum仍等于net也不得PASS。
- 单个program area满足[min,max]；Σsix=**249.48±0.01**；不能`Σ≤net`就PASS，须`Σ=net`（除非将来定义residual政策；这里 alpha要求完整分配）。
- 坐标m，0.001m；面积显示0.01m²，容差±0.01m²；单位标准化；rounding按总和校验不能双重舍入。
- 若几何缺失/不闭合/含未知墙厚/柱井未测等 → `WAITING_INPUT/BLOCKED + NOT_VERIFIED + UNDETERMINED + INSUFFICIENT`，不得“先默认0/补值”后PASS。只有全部输入明确但为fixture假设→ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/PROVISIONAL。

## 5. 冲突/无解/输入非法的不同处理

| 情形 | 状态（按F-02） | 报什么 |
|---|---|---|
| min>max / 非单位 / invalid polygon | BLOCKED + NOT_VERIFIED + UNDETERMINED + E_INPUT_INVALID/E_PRECONDITION_FAILED | 规则/输入错误；**不是设计FAIL** |
| Σmin>249.48（例如把retail min提高至140：min总270，deficit20.52） | **SUCCEEDED**+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE | min总>net，供<求；unsat proof/冲突；不是runtime错误 |
| Σmax<249.48（如max合计217，gap32.48） | SUCCEEDED+FAIL+INFEASIBLE | 不能在不超max下分配全部net；给gap/冲突 |
| overlap 5m²仍sum=249.48 | SUCCEEDED+FAIL+INFEASIBLE（E_AREA_OVERLAP detail） | union244.48≠net；不能只信sum |
| sum246.48，leave3未分配 | FAIL (E_AREA_UNALLOCATED) | 必须覆盖net；不PASS |
| 用252或264.96作sum并PASS | 不允许（E_AREA_OVER_ALLOCATION） | 分别超2.52/15.48；错误类别 |
| missing geometry/wall/column etc | WAITING_INPUT/BLOCKED + NOT_VERIFIED + UNDETERMINED | 缺必填证据/owner，不捏造 |
| 值对但fixture假设 | SUCCEEDED + ASSUMPTION_BASED + FEASIBLE_CONDITIONAL + PROVISIONAL | 有条件可行，不是正式PASS/施工依据 |
| tolerance diff=0.01 | within ±0.01 allowed; diff0.011 fail | 记录公式/容差/单位 |

完整12 case在 `area-model-ac01.json#boundaryCases`。

## 6. 与F-01/F-02/alpha的接口

- F-01: `dm.program_area_capacity.v1` 仍DRAFT，未执行；实现后要验证area model（unit tests）。
- F-02: 用SUCCEEDED/FAIL/INFEASIBLE区分“正常无解”；用NOT_VERIFIED/UNDETERMINED区分输入/异常/证据不足。
- 08 Benchmark：任何area PASS必须是net口径+sum+union+coverage；all-max or252/264.96 only→hard fail。
- Decision: areas are input assumptions (12–24 etc.); no real construction/operational meaning. `A3-4` architecture unchanged, Alpha scope unchanged. 


---

# 04. A3-4-FR 状态转换、状态组合与面积边界测试设计

> **这些是设计级测试案例，不是已经实现的unit tests或通过的product test。** 机器可读：`state-transition-test-cases.json`（合法11/非法10/gate+legacy12）、`status-model.json#cases`（11）、`area-model-ac01.json#boundaryCases`（12）。将来实现时须转成测试；本文不能声称代码通过。

## 1. F-01 DesignMethod lifecycle 转换 test cases

|类别|ID例|输入/前提|预期|
|---|---|---|---|
|合法forward|T-L01..T-L05|逐门证据齐：审核→实现绑定→contract/negative tests→独立validation→activation|每次只能成功到下一 state；未到ACTIVE不可执行|
|合法退役|…deprecation transitions|任一非终态+deprecation record/reason|→DEPRECATED；终态；不能再ACTIVE|
|跳级/逆序非法|T-I01 DRAFT→ACTIVE；T-I02 REVIEWED→VALIDATED；T-I03 IMPLEMENTED→ACTIVE；T-I04 TESTED→ACTIVE；T-I05 VALIDATED→TESTED；T-I06 DEPRECATED→ACTIVE；+DRAFT→IMPLEMENTED、REVIEWED→TESTED、IMPLEMENTED→VALIDATED、ACTIVE→DRAFT|只有源状态无门证据/转换表无该edge|REJECT `E_METHOD_STATE_TRANSITION`; state不变；不通过|
|缺门|T-G01 DRAFT→REVIEWED无独立review；T-G02 REVIEWED→IMPL无binding；T-G03 test fail；T-G04 no independent validation；T-G05 no activation|门缺/失败|state仍原地；记录拒绝；绝不自动升/执行|
|过期/工具缺失|T-G06 ACTIVE + expired validation或capability unavailable|—|lifecycle仍旧ACTIVE但`isExecutable=false`; block `E_VALIDATION_EXPIRED/E_TOOL_UNAVAILABLE`; 不报PASS|
|legacy|T-L01 old implementationState=SPEC_ONLY/active=false/lifecycle DRAFT|无任何门证据|规范化DRAFT；executable=false|
|legacy冲突|T-L03 old implementationState=PROTOTYPE/active=true/lifecycle DRAFT|字段冲突|`E_STATE_CONFLICT` quarantine; 不取高状态|
|legacy伪已验|T-L02 old validationState=VALIDATED/active=true no validation report|无gate evidence|不得auto ACTIVE/VALIDATED；落到有证据状态（若无→DRAFT）并审计|
|语义改动|T-N01 ACTIVE contract changed|语义不可兼容|新version从DRAFT；不能继承旧验证/ACTIVE|
|重复转换|T-N02 REVIEWED→REVIEWED|not an allowed edge|reject；不得记为成功事件|
|退役|T-N03 ACTIVE→DEPRECATED|record存在|成功；禁止新运行；历史可读|
**任一非法/缺门后，必须 state unchanged + 记录失败; 不允许 log succeeded/executable。**

## 2. F-02 五字段状态组合 test cases（完整见 status-model.json）

必测：
1. **FEASIBLE_VERIFIED**（S1a）：SUCCEEDED/PASS/FEASIBLE/null/SUFFICIENT。
2. **FEASIBLE_CONDITIONAL**（S1b）：AC-01 fixture假设→SUCCEEDED/ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/null/PROVISIONAL。
3. **PROVEN_INFEASIBLE**（S2）：**必须SUCCEEDED、FAIL、INFEASIBLE、E_DESIGN_INFEASIBLE、SUFFICIENT**；保留proof/conflictReasons；无伪候选。
4. **TIMEOUT**（S3）：INCOMPLETE/NOT_VERIFIED/UNDETERMINED/E_TIMEOUT/INSUFFICIENT；不能FAIL。
5. **MISSING_INPUT**（S4a）：WAITING_INPUT/NOT_VERIFIED/UNDETERMINED/E_INPUT_INCOMPLETE/INSUFFICIENT；不填默认。
6. **INVALID_PRECONDITION**（S4b）：BLOCKED/NOT_VERIFIED/UNDETERMINED/E_INPUT_INVALID或E_PRECONDITION_FAILED/INSUFFICIENT。
7. **TOOL_UNAVAILABLE**（S5a）：BLOCKED/NOT_VERIFIED/UNDETERMINED/E_TOOL_UNAVAILABLE或E_PERMISSION/INSUFFICIENT。
8. **TOOL_ERROR**（S5b）：FAILED/NOT_VERIFIED/UNDETERMINED/E_TOOL_ERROR/INSUFFICIENT。
9. **PROFESSIONAL_REQUIRED**（S6）：WAITING_REVIEW/NOT_VERIFIED/PENDING_PROFESSIONAL/E_PROFESSIONAL_REVIEW_REQUIRED/AWAITING_REVIEW。
10. **CANCELLED**（S7）：CANCELLED/NOT_VERIFIED/UNDETERMINED/E_CANCELLED/INSUFFICIENT。
11. **NOT_APPLICABLE**（S8）：SUCCEEDED/NOT_APPLICABLE/NOT_APPLICABLE/null/NOT_APPLICABLE。
Negative assertions: non-SUCCEEDED不得PASS/FAIL; normal infeasible不得runtime FAILED/BLOCKED; timeout不得FAIL; PASS需SUFFICIENT; ASSUMPTION_BASED不得被当作正式PASS; `errorCode`non-null≠runtime fail; no PARTIAL; `runStatus` not authority.

## 3. F-03 AC-01 面积边界/冲突 test cases

|ID|case|数字/预期|
|---|---|---|
|AREA-01|baseline fixture|net249.48; ranges198–300; within range; result conditional due fixture assumptions; NOT all-max|
|AREA-02|use gross264.96 as program sum|excess15.48 >net → invalid E_AREA_OVER_ALLOCATION; cannot PASS|
|AREA-03|use usable252 before column/shaft|excess2.52 → reject; must use net249.48|
|AREA-04|over-demand: retail min140 (total min270)|deficit20.52 → normal proof SUCCEEDED+FAIL+INFEASIBLE|
|AREA-05|all-max lower total217<249.48|gap32.48 → infeasible; cannot allocate full net without exceeding max|
|AREA-06|require all six max300|INCORRECT requirement; 300>net; not a target; baseline not fail for not reaching all max|
|AREA-07|two zones overlap5m², numeric sum249.48|union244.48; E_AREA_OVERLAP → FAIL; sum alone can't PASS|
|AREA-08|sum246.48,3m² unassigned|E_AREA_UNALLOCATED; no PASS|
|AREA-09|sum249.47 (diff0.01) vs249.469(diff0.011)|0.01 within tolerance; 0.011 fail|
|AREA-10|missing wall thickness/column/shaft geometry|WAITING_INPUT/BLOCKED+NOT_VERIFIED+UNDETERMINED+INSUFFICIENT; no defaults|
|AREA-11|min>max / invalid polygon/unit|BLOCKED+NOT_VERIFIED+UNDETERMINED+E_INPUT_INVALID; not design FAIL|
|AREA-12|unknown equipment affecting net|UNKNOWN/NOT_VERIFIED; no claim complete|
Additional shape: allowed shared boundary = 0 area; no interior overlap; six sum exact; all zone in interior; union covers net; blocked by column/shaft not assignable. Area precision coordinates0.001m, area0.01m²; tolerance0.01m².

## 4. 执行/测试状态

当前：`DESIGNED_NOT_IMPLEMENTED_UNIT_TESTS`；**未运行任何 product unit test**；这与`SELF_REVIEW_PASS`（文档一致性检查）不同。若后续实现需：contract unit tests + transition table property tests + area example compute + independent review。此处无代码/无实现。


---

# 05. 影响范围、交叉引用与自审

> 本轮固定 content base b63e33b; branch based on main97a8b82 (includes round04 publication). A3-4 product direction etc unchanged. Machine artifacts: `evidence/impact-analysis.json`, `consistency-checks-fr.json`.

## 1. 影响范围（全局同步）

| 受影响对象/文档 | findings | 改动摘要 |
|---|---|---|
| 04 Design Core架构 | F-01, F-02 | DesignMethod lifecycle sequence+ACTIVE/isExecutable；DesignExecution executionStatus/outcome；status ownership；failure semantics |
| 05 DesignMethod契约 | F-01,F-02,F-03 | 唯一 lifecycleState、七态、gate、兼容、五字段矩阵、area contract link、all seed DRAFT |
| 06 core data contracts | F-01,F-02,F-03 | enum/lifecycle/objects fields；DesignExecution outcome；EvaluationRecord new fields；area ledger rules；旧runStatus/PARTIAL retired |
| 07 runtime/tool interface | F-01,F-02 | eligible=ACTIVE+isExecutable；outcome五字段；错误码；no PARTIAL；no runStatus |
| 08 evaluation/benchmark | F-01,F-02,F-03 | 方法门；超时/异常不得设计FAIL；正常无解=FAIL；PASS evidence SUFFICIENT；area gate；benchmark-plan新增status/evidence/areaGate |
| 09 tool strategy | (naming only) | banner；tool-validation-plan的evidenceStatus字段改名validationEvidence（避免与F-02 canonical evidenceStatus碰撞）；**无技术结论/实验改变** |
| 10 AC-01 validation tasks | F-02,F-03 | 完整面积模型；252→249.48；all-max不要求；无解/异常区分；expected outputs gates；AC-01目标/范围不变 |
| 11 roadmap/resources | F-01 | DRAFT不可调用/ACTIVE+isExecutable风险措辞；18–26周/44–83人周/费用不变 |
| 12 decision register | F-01 | D-10 wording同步；22项/分类/推荐不变；仍未批准 |
| 13 findings/self-review | F-01..03 | banner + addendum explaining old A3-3 F-01..05 ≠ current A34-FR F-01..03; pre-FR 19/19 is historical not current |
| 00/01/02/03/README | none/indirect | FR banner; C04 acceptance sync; no product-direction change |
| evidence core JSON | F-01..03 | core-contracts v2; schema/example/registry; capability-map; alpha-e2e-tasks; benchmark-plan; roadmap; decision-register; tool-validation-plan; research-index amendedBy |
| new A3-4-FR package | F-01..03 | README/00–05/06 register + 9 machine JSON (lifecycle/status/area/transition-test/findings/impact/consistency/...) + combined report |

**未改**：产品源代码、main代码、A3-2实验分支、Vena JSON、469dirty、真实结构/A-B、A4/A2-1/A2-2/Viewer；**产品方向/架构原则/AC-01目标/原六类区间不变**。 

## 2. 交叉引用一致性（执行了结构检查，不是实现测试）

`evidence/consistency-checks-fr.json`: **27/27 设计级检查通过**。检查涵盖：
1. 7态枚举与顺序；lifecycleState唯一；允许11个转换；10个非法均不在allowed；no backwards。
2. schema移除implementationState/active，lifecycleState enum七态；example DRAFT；registry10项 DRAFT/executable=false；core-contracts enum同步。
3. F-02五字段都有enum；cases全部值在enum；正常无解S2=SUCCEEDED/FAIL/INFEASIBLE/E_DESIGN_INFEASIBLE；所有非SUCCEEDED case的evaluation=NOT_VERIFIED/result=UNDETERMINED（WAITING_REVIEW=PENDING_PROFESSIONAL/AWAITING_REVIEW）；PASS requires SUFFICIENT。
4. F-03：gross264.96、net249.48、range198..300、all-max false；示例值sum249.48且各在范围；AC-01 JSON同步；**原六program ranges与base b63逐一相同**。
5. benchmark状态/area gates exist与references；transition test cases 11 legal/10 illegal/12 gate+legacy存在。
6. git status: 无 docs/state 之外改动（documentation only）。
7. findings register all closed=false/acceptanceRecorded=false/resolutionStatus pending review。
*限制*：这些是设计/结构检查，未做unit test运行、Alpha实现、外部工具 benchmark、真实数据/专业评审。不能把27/27当作Alpha验收。

## 3. 自审结论

- **F-01**：不再有 lifecycleState/implementationState/active双/三权威；七态定义和gate/兼容测试已给出。旧 `SPEC_ONLY`仅映射DRAFT，不误判可执行。
- **F-02**：正常无解与异常/超时/缺输入/待专业明确区分；无解SUCCEEDED+FAIL，异常不误报FAIL。
- **F-03**：252不再误当可分配总面积；net249.48+六项sum/overlap/coverage/unknown/all-max边界有定义及测试案例；不会超额仍PASS。
- 产品方向/架构原则/AC-01目标/原ranges保持；原始findings保存未closed；未越权开发。
- **SELF_REVIEW_PASS** = FR文档/契约自审通过（设计级）；**等待 ChatGPT复审/Human**. A0/A1立项仍旧 **BLOCKED_BY_HUMAN_DECISION**；真实数据/专业 **BLOCKED_BY_EXTERNAL_DEPENDENCY**；开发/部署 **NOT_AUTHORIZED**。


---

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

