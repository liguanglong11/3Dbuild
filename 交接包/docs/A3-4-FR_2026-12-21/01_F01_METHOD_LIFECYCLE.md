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
