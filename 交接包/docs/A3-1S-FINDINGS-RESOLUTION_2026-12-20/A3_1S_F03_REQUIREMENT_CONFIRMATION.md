# A3_1S_F03 — Program 面积/容量假设与来源核对（状态/来源已修正；待 Human 确认）

> 对应审查问题 F-03（workbench **A3-1S-F-02**）。
> 源审查：`交接包/docs/A3_assessment_2026-12-20/A3_SCENARIO.md` AC-07 与 `evidence/a3_...`。
> 代码：`mbp/examples/a3-1s/scenario.mjs`、`mbp/src/design.mjs`；机器清单：
> `evidence/requirement-confirmation-checklist.json`；测试：`18_findings_resolution.test.mjs` 第4项。

## 1. 核对结果：有来源混淆，已修正

**A3 Assessment AC-07 实际只写了 4 个容量下限**（并标“假设值，待确认”）：
体验工位≥8、轻餐座位≥12、文创展示面≥8m、入口等候≥4 人。

A3 AC-07 **没有**写面积范围/面积目标；A3_SCENARIO 在区域层面只要求“面积配比/容量”，未给具体 34–60、45 等数。
**原 A3-1S 的 34–60/25–40/12–30/10–25/28–29 m² 与 target 值是 A3-1S 自己写入 plan 的 PROPOSED 假设；原 `source` 写成 “A3 Assessment AC-07 / A3-1S provisional plan targets” 是错误的来源归因。** 本轮已纠正，不删这些假设值，但明确来源、未确认状态与“不是正式需求”。

| 字段 | 原 A3-1S 方案值（保留） | 真实来源 | HumanConfirmed |
|---|---|---|---:|
| experience area | 34–60 (target45) m² | **A3-1S 自拟假设；不在 AC-07** | false |
| lightfood area | 25–40 (31) | A3-1S 自拟 | false |
| retail area | 12–30 (20) | A3-1S 自拟 | false |
| welcome area | 10–25 (15) | A3-1S 自拟 | false |
| circulation area | 28–29 (28.57) | A3-1S 自拟（按原走廊面积） | false |
| experience_capacity | workstations min8 | **A3 AC-07**，计数规则是 A3-1S 假设 | false |
| lightfood_capacity | seats min12 | A3 AC-07；seat weights 假设 | false |
| retail_capacity | display_frontage min8 | A3 AC-07；展示宽口径假设 | false |
| welcome_capacity | waiting seats min4 | A3 AC-07；seat weights 假设 | false |
| circulation_capacity | 无阈值 | A3-1S（null） | false |

- `requiredProgramKeys` 含5个：`experience/lightfood/retail` 来自 A3 brief；`welcome/circulation` 是 A3-1S 辅助规划假设（meta 新增 `programSetBasis`），也不是 Human 确认的正式 requirement。
- `must` 里的数值文本（8 workstation 等）是 A3-1S 从上述假设转写，`mustIsProposed:true`；不是正式需求。

## 2. 实际字段与校验（修改后的行为）

- `design_meta.attrs.humanConfirmed=false`、`requirementStatus:'PROPOSED_ASSUMPTION'`、`programSetBasis`。
- 每个 `program_requirement`：
  - `humanConfirmed:false`、`requirementStatus:'PROPOSED_ASSUMPTION'`、`assumptionStatus:'ASSUMPTION_BASED'`、`confidence:'low'`；
  - `areaRequirement.basis/capacityRequirement.basis='ASSUMPTION_BASED'`、`confirmationRequired:true`；
  - `areaRequirement.source` 明确是 **A3-1S-authored, NOT in AC-07**；`capacityRequirement.source` 仅在有下限时引用 AC-07。
  - `requirementAuthority` 写明 capacity 来自AC-07、area自拟、均未确认。
- `validateDesignStructure` 新增：缺 `humanConfirmed`/`requirementStatus` 报错；当 `humanConfirmed:false` 时 assumption/basis 必须是 ASSUMPTION_BASED（不能冒充确认需求）。
- `program_area_target.*` / `program_area_targets`：当 `humanConfirmed:false` 时**一律 `ASSUMPTION_BASED`**，即使面积在自拟范围内也不 PASS。
  负向用例：把 experience range 改为60–70（实际45.14不在内）→ 仍然 `ASSUMPTION_BASED`，`comparison:'outside_proposed_range'`，不是正式 FAIL。
- `capacity_indicators_provisional` 状态仍 `ASSUMPTION_BASED`，不是经营容量/验收。
- `program_coverage` 是硬的设计完整性 check（“这份方案有没有给它自己定义的5个 program 安排 zone”），不宣称“正式经营需求已被满足”。

## 3. 有没有“从假设值推导出确定性 PASS”的问题？

- 修复前：5个 `program_area_target.*` checks 在区间内为 `ASSUMPTION_BASED`（不是 PASS），容量无 check；**没有**直接写 PASS；
  但 `program_area_targets` 在部分范围 miss 时会给 `FAIL`（soft），容易误读为正式需求失败；且来源归因错误。
- 修复后：所有 unconfirmed area targets 无论 in/out 都 `ASSUMPTION_BASED`；无状态可转 PASS（除非显式人工确认状态——目前毫无 Human 确认记录）。
  `confirmedTargets` 变量仅当 all `humanConfirmed:true` + area in-range 才会给 PASS；当前 state 全部 false。不存在当前验收 PASS 来自假设。
- summary 的 `verified_pass_rate=1` 仅 PASS/(PASS+FAIL)，排除 NOT_VERIFIED + ASSUMPTION_BASED；不是全部通过。仍需 Human 把业务目标/预算作为新输入录入，不能由我们代定。

## 4. 确认清单（请 Human）

完整16项 JSON：`evidence/requirement-confirmation-checklist.json`（每项 `humanConfirmed:false`）。概览：

| ID | 参数 | 当前 PROPOSED（仅供确认，不是决定） | 来源 | 需要谁 |
|---|---|---|---|---|
| RC-00 | 面积来源更正 | 面积区间不在AC-07；仅容量下限在AC-07 | 本轮审计 | Human/运营 |
| RC-01 | experience area min/target/max | 34/45/60 m² | **A3-1S自拟** | Human/运营 |
| RC-02 | experience capacity | workstations min8 seat；计数:each 椅子 in an experience zone = 1 workstation | **A3 AC-07** | Human/运营 |
| RC-03 | lightfood area min/target/max | 25/31/40 m² | **A3-1S自拟** | Human/运营 |
| RC-04 | lightfood capacity | seats min12 seat；计数:seat-equivalent: 椅子/吧椅/扶手椅/凳子=1; 长椅/沙发=2 | **A3 AC-07** | Human/运营 |
| RC-05 | retail area min/target/max | 12/20/30 m² | **A3-1S自拟** | Human/运营 |
| RC-06 | retail capacity | display_frontage_m min8 m；计数:sum 宽 of 展示柜 and 书架 in retail zones | **A3 AC-07** | Human/运营 |
| RC-07 | welcome area min/target/max | 10/15/25 m² | **A3-1S自拟** | Human/运营 |
| RC-08 | welcome capacity | waiting_seats min4 seat；计数:same seat weights, welcome zone only | **A3 AC-07** | Human/运营 |
| RC-09 | circulation area min/target/max | 28/28.57/29 m² | **A3-1S自拟** | Human/运营 |
| RC-10 | circulation capacity | 无阈值 (n/a) | A3-1S | Human/运营 |
| RC-20 | 5个必选 program | requiredProgramKeys=experience/lightfood/retail/welcome/circulation；welcome/circulation为A3-1S假设 | A3 brief + A3-1S | Human/运营 |
| RC-21 | 预算 B | null（未提供） | — | Human/运营 |
| RC-22 | 成本口径 | 仅家具/软装；A 31,400–78,000；B 28,000–70,000；旧39参考非总价 | asset_registry / A3-F-04 | Human/运营 |
| RC-23 | 1.2m内部门处置 | 跨门主要路线仍 NOT_VERIFIED；0.9<1.2 | 本轮 | Human/运营 |
| RC-24 | 39件旧陈设全替换/复用 | 23 REUSABLE候选/0 NOT_REUSABLE/16 INSUFFICIENT_DATA；未改方案 | 本轮 | Human/运营 |

**不要**把上表当前数字当作 Human 已批准的正式需求；本轮没有替 Human 选择这些数。
