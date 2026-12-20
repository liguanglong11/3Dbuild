# A3_1S_DOMAIN_MODEL — 最小领域语义（B1 1F）

> **round08 更新**：新增 `humanConfirmed:false`, `requirementStatus:'PROPOSED_ASSUMPTION'`, `programSetBasis` 等；面积区间为 A3-1S 自拟（AC-07只有容量下限）；逐主要路线 circulation 字段/状态见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/`。以下旧字段说明已修正。
>
> 实施：`mbp/src/design.mjs`、`mbp/src/design-ops.mjs`；计划：`mbp/examples/a3-1s/scenario.mjs`；
> 规则快照：`mbp/design/a3-1s-rules.json`；证据：`evidence/option-{a,b}/plan.json`。
> 所有金额/面积/容量结果是 `ASSUMPTION_BASED` 或 calculated，并不是现场测量或 Human 确认的运营事实。

## 1. 为什么是一个"场景级"模型

A3 评估的最大缺口是：MBP 只有 building / level / space / opening / prop 等既有语义，**没有"设计要做什么"的表示**。
本轮没有改 MBP 已接受的核心（revision/canonical/transaction/cache），只在其上增加一个**可选的** design 层：

- `design_meta`（设计上下文；每仓一个）
- `program_requirement`（功能需求）
- `zone`（功能分区）
- MBP 既有 `constraint` records（设计约束定义）
- 派生 `metric`（计算结果，写在验证报告里；不存 canonical 实体，避免 stale fact）

这些对象是普通 MBP entities/constraints，因此受 revision、proposal、preview、approval、commit、revert 和
`loadState/loadStateFromDisk` 校验管理；**不引入第二种项目格式**。
没有 design_meta 的 A1/A2 项目（例如纯 Vena import）完全不适用，原 59 测试继续通过。

## 2. 实体/字段（实际数据）

### 2.1 `design_meta`

ID：`a3.1s.meta.A` / `a3.1s.meta.B`；`type:"design_meta"`。字段位于 `attrs`：

| 字段 | 含义 |
|---|---|
| `schema` | `a3-1s/1`（与 `A31S_SCHEMA` 对齐） |
| `scenarioId` | `B1-1F-rainforest` |
| `optionId` | `A` 或 `B` |
| `title` | 方案标题 |
| `floorId` | `vena.level.B1.0` |
| `entranceOpeningId` | `vena.opening.0067`（南门 1.8×2.2） |
| `sourceProjectId` / `baseRevision` | 同一 base Vena revision `rev_5bf…` |
| `author` / `status` | `agent:deepseek-harness-a3-1s` / `concept-proposal` |
| `requiredProgramKeys` | 5 个必需 program（experience/lightfood/retail/welcome/circulation） |
| `accessProgramKeys` | 要从入口检视可达/净宽的 3 个主要功能：experience/lightfood/retail |
| `assumptions` | 5 条 AS-01…05；含 ASSUMPTION_BASED/NOT_VERIFIED；见下 |
| `humanConfirmed` / `requirementStatus` | **false** / `PROPOSED_ASSUMPTION`（未获 Human 确认） |
| `programSetBasis` | 3个来自A3 brief；welcome/circulation 是A3-1S辅助规划假设 |

`provenance`（通用 entity.provenance）记录来源：`A3-1S structured design plan, 2026-12-20`。

### 2.2 `program_requirement`

ID 例：`a3.1s.program.experience.A`；`type:"program_requirement"`。
每条 requirements 的 `attrs`：

| 字段 | 值/语义 |
|---|---|
| `programKey` | `experience / lightfood / retail / welcome / circulation` |
| `label` / `category` | 中文名；classification |
| **`areaRequirement`** | `{min_m2, target_m2, max_m2, basis:'ASSUMPTION_BASED', source:'A3-1S-authored… NOT in A3 Assessment AC-07', confirmationRequired:true}` |
| **`capacityRequirement`** | `{metric, min, unit, counting, basis, source:'A3 Assessment AC-07 PROPOSED (capacity minimum only)' 或 无阈值; confirmationRequired:true}` |
| `humanConfirmed` / `requirementStatus` | false / `PROPOSED_ASSUMPTION` |
| `must` / `mustNot` | 条件数组；`mustIsProposed:true`（不是正式要求） |
| `source` / `confidence` | A3-1S provisional plan；capacity minima 来自 A3 AC-07；all PROPOSED；`low`（未确认） |
| `assumptionStatus` | `ASSUMPTION_BASED` |

**数值是暂定假设，不是既定面积/容量。** A3 Assessment AC-07 **只**给体验 8 工位、轻食 12 座、零售 8m 展示面、入口 4 座容量下限（PROPOSED）。**面积区间 34–60 等不在 AC-07，是 A3-1S 自拟的 PROPOSED 假设**（round08 纠正原来源）。所有值未 Human 确认；Human 未确认前，任何“满足目标”的结论都不能作为实际经营/验收事实。

| program | area min/target/max (m²) | capacity (ASSUMPTION_BASED) |
|---|---:|---|
| experience | 34 / 45 / 60 | workstations ≥ 8（每把 `椅子` 计 1） |
| lightfood | 25 / 31 / 40 | seats ≥ 12（seat weights） |
| retail | 12 / 20 / 30 | display frontage ≥ 8m（展示柜/书架宽度） |
| welcome | 10 / 15 / 25 | waiting seats ≥ 4 |
| circulation | 28 / 28.57 / 29 | 不适用 |

### 2.3 `zone`

ID 例：`a3.1s.zone.experience.A`；`type:"zone"`；`geometry:{kind:'rect',x_m,y_m,width_m,depth_m}`。
**面积永远从 geometry 重算，不存 attrs 面积**；`__corr` 不进入 MBP，也不被读。

关系用 relations，不在 attrs 复制 id：
- `zone --located_in--> space`（1 个；必须是 B1 1F 的 space）
- `zone --implements--> program_requirement`（1 个）
- `zone --zone_contains_prop--> prop`（对该 zone 相关的陈设；与 `space --contains--> prop` 分开）
- `zone.attrs` 只有 `zoneKey/label/note` 等人读说明；**没有 `attrs.spaceId` 或 `attrs.programId` 的第二事实**。

### 2.4 Constraint definitions

使用 MBP 既有 `constraints` canonical part；本轮 7 种 kind，全部 `hard:true`，`attrs:{source,severity:'hard',description}`：

| kind | expr | 检查 |
|---|---|---|
| `program_coverage` | requiredProgramKeys | 每个必需 program 有 >0 m² zone |
| `zone_within_space` | tolerance_m .001 | zone 在所属空间 boundary 内 |
| `zone_non_overlap` | allowed_overlap_m2 0 | zone 间不重叠 |
| `prop_within_space` | tolerance 0 | 陈设 AABB 在空间内 |
| `prop_non_overlap` | threshold .02 m² + allowedAdjacentPairs | 不允许的陈设 overlap |
| `entrance_clearance` | depth 1m, openingId vena.opening.0067 | 入口内 1m 净空 |
| `circulation_min_width` | min 1.2m, per primary route from entrance to each accessProgramKeys | 1.2m适用于入口→每个主要功能区的路线及路线经过的内部门洞；不自动所有门。通道净宽与门洞宽分开 |

这些是**产品设计 gate，不是建筑规范合规**（文档与 attrs.description 都写明）。
违反 hard 的 check 会由 `validateDesignProject` 产生 `design.<checkId>` 错误；`validateProject`（在 `propose` 和 `commit` 都会调用）会令 `E_VALIDATION`，无法绕过。`soft` 的假设目标不阻止提交。

### 2.5 `metric`（派生，不进 canonical）

`evaluateDesign(state)` 返回的 `metrics[]` **每次从 state+rule 重算**，带 `{id,name,value,unit,status,formula,inputs}`。
它们不写回 entity 或 manifest，不接受 LLM 生成数字；报告里的 value 与当前 revision 对应。

例子：
- `space_area_total = 146.004 m²`；`space_area.vena.space.B1.0.0=58.719`，`space_area.vena.space.B1.0.1=28.566`，`space_area.vena.space.B1.0.2=58.719`
- `program_area.experience` 等；`space_utilization_pct=100`
- `prop_count=35`；`prop_overlap_count=0`；`prop_boundary_fail_count=0`
- `entrance_clearance_status='ASSUMPTION_BASED'`
- `circulation_route_passage_width_m` / `circulation_route_door_width_m` / `circulation_route_combined_width_under_door_assumption_m`（逐路线；通道/门洞分开；见 F02 新报告；旧 `circulation_model_conditional_width_m` 已移除）
- `capacity_indicators_provisional`
- 所有 formulas 见 `evidence/option-a/validation.json` 的 `metrics`。

### 2.6 assumptions / 可信度

`design_meta.attrs.assumptions` 实际有：
- AS-01 PROVISIONAL program targets：capacity minima来自AC-07，**面积区间是A3-1S自拟** → ASSUMPTION_BASED
- AS-02 interior doors from old viewer roomDoorSpec (0.9m, x=-38.265) → ASSUMPTION_BASED
- AS-03 entrance swing unknown; 1m clearance inside south facade → ASSUMPTION_BASED
- AS-04 no structural/MEP/fire/accessibility → NOT_VERIFIED
- AS-05 only asset_registry furniture prices; no labor/finishes/MEP/demolition/tax/contingency; no budget B → ASSUMPTION_BASED

## 3. 为什么不做更多（scope discipline）

- 只实现 B1 1F 需要的 `rect` zone、1 个 program 关系、7 种校验；**不做通用 BIM 语义、不做非矩形/3D 布尔、不做多楼层**。
- 不在 MBP 核心加新字段；`entity.schema.json` 未变（generic type 已允许这些 types）。
- 不把 Metric 写成 entity（防止某个旧值被当作 canonical 事实）；报告是 derived view。
- 不把 plan/assumption 直接写 "事实"：所有假设字段有 `assumptionStatus` 或 `basis`。

## 4. 结构/代码入口

- `mbp/src/design.mjs`：`designView`, `validateDesignStructure`, `evaluateDesign`, `validateDesignProject`, geometry helpers, entrance & circulation model。
- `mbp/src/validate.mjs`：`validateProject` 尾部调用 `validateDesignProject`（无 design 时零影响）；hard FAIL 变 error。
- `mbp/src/design-ops.mjs`：纯 MOP builder（无 I/O，不写 canonical）。
- `mbp/test/14_design_model.test.mjs`（7）、`15_design_checks.test.mjs`（7）。
- 所有 39 旧陈设的逐件 disposition：`evidence/option-{a,b}/dispositions.json`。

## 5. 未解决（参见 A3_1S_OPEN_FINDINGS）

1. `0.9m` interior door vs `1.2m` primary-route constraint（round08 已澄清规则；结果 NOT_VERIFIED）→ 需 Human 决定是否实测/授权改门或接受限制。
2. 内部 door位置只有 viewer 推导；入口门扇摆向未知；所以相关检查是 NOT_VERIFIED/ASSUMPTION_BASED。
3. 所有 program area/capacity 目标未 Human 确认；面积区间是 A3-1S 自拟，AC-07只有容量下限。
4. 无真实装修量价、结构、MEP、现场尺寸/照片。
