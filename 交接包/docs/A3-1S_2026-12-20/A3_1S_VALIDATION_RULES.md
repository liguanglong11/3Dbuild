# A3_1S_VALIDATION_RULES — 确定性空间 / 动线 / 来源规则

> **round08 findings-resolution 更新**：规则/状态以 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F02_ROUTES_AND_DOORS.md`、`A3_1S_F03_REQUIREMENT_CONFIRMATION.md` 为准。主要变化：1.2m 逐主要路线（含路线内部门洞，不自动所有门）；passage 与门洞宽分开；未知门位 NOT_VERIFIED；area 区间是 A3-1S 自拟（AC-07只有容量下限）；所有未确认 area targets 永远 ASSUMPTION_BASED。新 count：A 10 PASS/0 FAIL/3 NOT_VERIFIED/7 ASSUMPTION_BASED；B 11/0/2/7。
>
> 实现：`mbp/src/design.mjs` → `evaluateDesign(state)` / `validateDesignProject(state)`；
> rule snapshot：`mbp/design/a3-1s-rules.json`（来源/哈希见内）；原始结果：`evidence/option-{a,b}/validation.json`。
> **所有 1.2m/1.0m 是 2026-12-20 本轮产品设计约束，不是消防、无障碍、卫生或任何正式建筑规范。**

## 1. 状态定义与通过率

| 状态 | 含义 |
|---|---|
| `PASS` | 用当前数据/几何确定性检查通过 |
| `FAIL` | 用当前数据/几何确定性检查失败；若 hard，则阻止 propose/commit |
| `NOT_VERIFIED` | 数据不足/依赖未验证假设，无法确认；**不能算 PASS** |
| `ASSUMPTION_BASED` | 结果在已明确写出的假设/阈值下成立；**不能算 PASS 事实** |

`summary.verified_pass_rate = PASS/(PASS+FAIL)`，**明确排除 NOT_VERIFIED 与 ASSUMPTION_BASED**。它只是"已核实子集"的通过率，
不能读成"全部通过"。round07 初始每套 PASS 9/NOTVER4/ASSUMP7；**round08 逐路线重算：A 10/0/3/7，B 11/0/2/7（各 20 checks）**。

`validateDesignProject` 会把 `severity:'hard' && status:'FAIL'` 变 `design.<checkId>` 错误；`validateProject` 的结果会使
`propose` 与 `commit` 抛 `E_VALIDATION`。`ASSUMPTION_BASED`/`NOT_VERIFIED` 不阻止提交，但必须在报告里留痕。
（本轮的 hard checks 全为正或未验证；存在 intentional negative tests 证明 FAIL 会阻断。）

## 2. 规则快照（输入）

`mbp/design/a3-1s-rules.json` 是 A3-1S 的**冻结规则快照**（非重写旧数据）：

- 来源文件 + SHA：`交接包/furnish_rules.json`、`交接包/tools/prop_sizes.json`、`交接包/viewer/viewer.js`（完整 sha 在各文件，见 snapshot）。
- `thresholds`：`boundaryTolerance_m 0.001`；`propOverlapMin_m2 0.02`（旧 TOLERANCE）；
  `entranceClearance_m 1.0`；`circulationMinWidth_m 1.2`；`gridStep_m .05`；`wallThickness_m .08`；`floorObstacleMaxBaseZ_m 1.2`。
- `wallMountedTypes:['挂画','壁灯']`、`floorCoveringTypes:['地毯']`：这些不挡住地面动线/不计入地面 overlap。
- `allowedAdjacentPairs`：28 对，逐字来自旧 `furnish_engine.mjs` 的 `DESIGN_ADJACENT`（如 桌子|椅子、沙发|边几）。
- `propSizes`：48 个旧实测表（`tools/prop_sizes.json`）的拷贝；没有新测量。
- `facadeGeometry['B1|南']`：从 `viewer.js` FACADES 复制的 B1 南立面 from `[-46.4971,56.417]` → to `[-30.0296,56.417]`，s1=16.4675。
  这里**只为采用旧 viewer 的同一 entrance 定位**；不是新测量。原 viewer 常量另见 `viewer/viewer.js`。

## 3. 逐项检查（实际实现）

### 3.1 面积 / 分区（hard）
1. `area_space_basis`：`PASS` 当所有 floor space 的 `rectOfGeometry` 有效，且 `geometry.width_m/depth_m` 与 `attrs 宽_m/深_m` 一致（1e-6）。**不读 `__corr`**。
   B1 1F：58.719 + 28.566 + 58.719 = **146.004 m²**；旧 CSV 四舍五入 = 146.01。
2. `zone_within_space`：每个 zone 的 ref geometry 必须完全在通过 `located_in` 找到的 space 矩形内，容差 0.001m。失败列表详情见 validation.json。
3. `zone_non_overlap`：任两个 zone 矩形相交面积 >1e-6 m² → FAIL；zone 在空间中全覆盖但无重叠。
4. `zone_area_balance`：每 space 的 zone 面积合计 ≤ space area（1e-6 容差）；同时输出 `unassigned_m2` 明细（当前两方案每 space 均 0；总利用率 100%）。
5. `program_coverage`：`design_meta.attrs.requiredProgramKeys` 的每个 key 都必须有 >0 m² 的 zone；关联必须由 `implements` relation。

### 3.2 程序面积/容量目标（soft / ASSUMPTION_BASED；round08 修正）
- `program_area_target.<key>`：将 `areaRequirement` min/target/max 与 zone 面积和比较。**当前所有 area 区间值是 A3-1S 自拟的 PROPOSED 假设（不在 A3 AC-07）**；AC-07 仅有经验8工位、轻食12座、零售8m展示、入口4座最低容量。
- 当 `design_meta.humanConfirmed=false`（当前）→ 即使 in_range 也只 `ASSUMPTION_BASED`，**不是 PASS**；outside 也只写 `comparison:'outside_proposed_range'`，**不是正式 FAIL**。`program_area_targets` 同。
- 未确认字段：`humanConfirmed:false`, `requirementStatus:'PROPOSED_ASSUMPTION'`, `assumptionStatus:'ASSUMPTION_BASED'`, requirement basis=`ASSUMPTION_BASED`；`validateDesignStructure` 禁止 false+non-ASSUMPTION 的组合。
- 详见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F03_REQUIREMENT_CONFIRMATION.md` 与 `requirement-confirmation-checklist.json`。

### 3.3 陈设（floor props，hard/derived）
- 从 `floor` 的 `contains` relations 找 floor props（包含新创建，排除已删的）；不按 id 前缀猜。
- `propFootprint`：用 `attrs.类型` → propSizes；参数优先级 `目标尺寸_m` → `长_m+宽_m` → 默认表；
  `transform.position [x,y,z]` 取 x/y，rotationDeg 模360；90/270 交换 w/d；非90°用 max(w,d) 保守外接（0.05m？本场景实际旋转均0/90）。
  无尺寸/无位置 → `missingFootprint`（NOT_VERIFIED 类，不能假 PASS）。
- `prop_within_space`：floor 陈设（壁挂除外）的 AABB 必须在其 `space --contains--> prop` 的 space 矩形内（1e-6）。地面地毯也检，壁挂跳过。
- `prop_non_overlap`：两个 floor obstacle（排除地毯、壁挂）的 AABB 交叠 >0.02 m² 才计；若类型对在 `allowedAdjacentPairs` 中，
  进 `allowedAdjacent`（如 4 对 桌|椅），不算 unauthorized。唯一 unauthorized=0 才是 PASS。
- `prop_count`、`prop_overlap_count`、`prop_allowed_adjacent_overlap_count` 为 metrics；current: 35 props, 0 unauthorized, 4 allowed pair-overlaps。

### 3.4 南立面入口（几何 hard / 净空 conditional）
- 入口必须使用 `design_meta.attrs.entranceOpeningId` = `vena.opening.0067`；attrs:
  `建筑 B1 / 楼层 一层 / 立面 南 / 构件 玻璃双扇门 / 洞口宽 1.8 / 高 2.2 / 水平定位 14.72 / 洞底相对道路 0.45 / 依据 用户确认 / 置信 高`。
- **投影公式（使用旧 viewer 的同一立面表）**：center = from + t(to-from)，t=(14.72-0)/16.4675 → (-31.7771, 56.417)。
  opening x-range `[-32.6771,-30.8771]`；在 room1 x-range `[-46.2,-30.33]` 内；距室内的南边 y=56.72 为 0.303m（旧 viewer 的 wall inset）。
  `entrance_opening_geometry=PASS`。
- **1m 净空**：采用“朝内矩形” `x∈door range, y∈[56.72,57.72]`（south facade → +y）。
  所有 floor obstacle AABB ∩ 该矩形 >1e-6 才 FAIL；当前 0 个。
  **实际门扇开启方向/门轴不在数据中**，所以 `entrance_clearance_1m` 是 **ASSUMPTION_BASED**（不是 PASS）。
- `entrance_zone_owner`：入口净空中心必须落在 programKey=`welcome` 的 zone；当前 PASS。
- 若 `entranceOpeningId` 无效/投影无解 → `entrance_opening_geometry=NOT_VERIFIED`，并继续输出 NOT_VERIFIED 而不猜。

### 3.5 内部门 / 主要路线（round08 规则修正；结果 NOT_VERIFIED）

**定义**：主要功能区=`design_meta.attrs.accessProgramKeys`（experience/lightfood/retail）；入口=`vena.opening.0067`，入口房间 room1。主要路线=入口→每个主要功能区；跨空间时按 floor 空间邻接 `room1→corridor→room2`。**1.2m 适用于该主要路线经过的内部门洞；不自动要求所有房间之间的所有门**。完整方法/数据表见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F02_ROUTES_AND_DOORS.md`。

**逐路线检查（A/B 重算）**

| | 主路线 | doors（假设位置） | 通道净宽 m | 门宽 m | 状态 |
|---|---|---:|---:|---:|---|
| A | experience | 0 | 3.6 | null | PASS |
| A | lightfood | 2×0.9 | 3.6* | 0.9 | NOT_VERIFIED |
| A | retail | 2×0.9 | 3.6* | 0.9 | NOT_VERIFIED |
| B | experience | 2×0.9 | 1.4* | 0.9 | NOT_VERIFIED |
| B | lightfood | 0 | 1.4 | null | PASS |
| B | retail | 0 | 1.4 | null | PASS |

\* 跨门路线的 passage 是**开敞连接诊断**（房界开敞，隔离通道/家具瓶颈；不是完整有效路线）。`door_clear_width_m` 独立；`width_with_assumed_doors_m` 保留旧栅格（B exp0.7，栅格保守）；`combined_width_under_assumed_door_geometry_m=min(passage,door)=0.9` 只作条件。
**0.9m 门洞不能靠绕行/栅格/开敞诊断被视为满足1.2。** 门位来自 viewer roomDoorSpec heuristic，不在数据 → 跨门路线 **NOT_VERIFIED**；即使把门宽临时改1.5，位置假设仍让路线 NOT_VERIFIED。整体 `circulation_min_width` A/B 都是 **NOT_VERIFIED**（A PASS1/2NOTVER；B PASS2/1NOTVER）。同室、无门且通道≥1.2 才是 PASS；同室且被挡 <1.2 是 FAIL（测试覆盖）。
- `circulation_route.experience/.lightfood/.retail` 为3条逐路线 checks（替代旧 `circulation_model.*`，总20不变）。旧栅格条件值仍在 `circulation_min_width.details.programs` 保留作追踪。
- `entrance_clearance_1m` 的 swing 假设仍是 ASSUMPTION_BASED；不在此变化。
### 3.6 容量指标（`ASSUMPTION_BASED`）
`capacity_indicators_provisional`（from zone relations `zone_contains_prop`）：
- seat weights：椅子/吧椅/扶手椅/凳子 1、长椅/沙发 2。
- retail display frontage：展示柜（1.4） / 书架（1.8）宽度之和。
- 结果：A/B 都是 experience 8 workstations；lightfood 12 seats；welcome 4 seats；A retail 8.4m，B 9.2m。
- 计数口径和目标都是假设（未 Human 确认）；**不作为经营容量/规范合规结论**。

## 4. 确定性 / 容差 / 可复现

- 纯函数：没有随机、没有系统时间、没有依赖插入顺序（按 id/geometry）；同一 state 的 `JSON.stringify(evaluateDesign(state))` 完全相同（test 14）。
- 数值 full double；报告显示四舍五入 3–4 位。
- grid 0.05、chamfer distance 是近似（±一个 cell）；**不能把它当精确净宽测量**；它只用于本轮的 consistency/条件层级。
- 每轮重新计算；不把 metrics 写回 canonical（避免 stale）；metas/revision 由 MBP 管理。
- 所有阈值/对照来源/公式见 `rules` + `evaluateDesign` 返回的 `details`（`validation.json` 有大完整 details）。

## 5. 本轮实际通过/失败列表（A/B 完全相同 except conditional）

- **round08 PASS**：area_space_basis, zone_within_space, zone_non_overlap, zone_area_balance, program_coverage, prop_within_space, prop_non_overlap, entrance_opening_geometry, entrance_zone_owner（9）+ 逐路线PASS（A:experience=1；B:lightfood/retail=2）。合计 A10/B11。
- **FAIL (0)**：无硬失败。（负向测试故意构造越界、重叠、入口占放，均能触发 FAIL/E_VALIDATION。）
- **NOT_VERIFIED（round08）**：整体 circulation_min_width + 跨门 routes（A lightfood/retail 2个；B experience 1个）。原因：门位 viewer 假设，0.9<1.2。
- **ASSUMPTION_BASED (7)**：5 个 program_area_target + program_area_targets + entrance_clearance_1m（同样还有 1 个 soft capacity metric）。
- **未编造**：无；missing data 被列为 NOT_VERIFIED/ASSUMPTION_BASED。

## 6. 不在本轮规则内/已知漏洞

- 不是结构承重/消防/无障碍/卫生/节能/照明/声学/机电/施工规范。
- 没有真实门扇 swing、开启角度、门轴、门扇厚度；1m 净空只取几何内矩形。
- 没有完整路径闭环、出口/疏散容量、疏散距离；仅一个入口→3功能区的产品级 2D 净宽检查。
- `allowedAdjacentPairs` 来自旧引擎；对这个新方案可能不完全合适（我们输出 allowed list，供复核）。
- 无墙体的完整几何/开口/柱梁；无碰撞的3D体积；只2D AABB。
- 对 `__corr`：MBP已丢弃；若未来有人从旧 `.json` 读，规则文档和 preflight 已警告不得使用其 area。

## 7. 测试/证据入口

- 14: model/structural/determinism、无效 zone FAIL、缺字段 errors
- 15: boundary/overlap/entrance/negative cases、assumed doors、path conditional
- 16: propose/commit/revert、stale/expired、invalid E_VALIDATION、cost、comparison、repeatability
- 17: preview data vs evidence、embedded spec 35 props、zone HUD
- raw evidence: `evidence/option-a/validation.json`, `evidence/option-b/validation.json`
