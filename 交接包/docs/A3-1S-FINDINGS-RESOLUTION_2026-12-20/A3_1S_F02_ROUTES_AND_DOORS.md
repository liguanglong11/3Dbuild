# A3_1S_F02 — 主要路线与内部门洞净宽（规则已修正/重算；结果 NOT_VERIFIED）

> 对应审查问题 F-02（workbench **A3-1S-F-01**）。
> 代码：`mbp/src/design.mjs` 的 `circulationModel` / `evaluateDesign`；新数据：`evidence/option-{a,b}/validation.json`。
> 测试：`18_findings_resolution.test.mjs` 第2–3项。1.2m 是**本项目概念设计条件**，不是规范合规。

## 1. 明确输入（入口、主要功能区、主要路线）

- **入口**：`vena.opening.0067`，B1 1F 南立面玻璃双扇门；投影中心(-31.7771,56.417)，洞口 x[-32.6771,-30.8771]，向内 1.0m 矩形 y 56.72–57.72。入口所在空间 `vena.space.B1.0.0`（房间1）。
- **主要功能区**：`design_meta.attrs.accessProgramKeys = ['experience','lightfood','retail']`（三个必选商业功能）。
- **主要路线的空间路径**（按 floor 矩形共享边界自动生成）：
  - 若目标 zone 在入口同室 → 只查该房间内通道（**不经过内部门洞**）。
  - 若在走廊/另一房间 → 经 `room1 → corridor → room2`，必须经过这条路径上的内部门洞。
  - 不自动检查所有房间门；只检查到主要功能区的指定主路线。
- 门位假设：旧 `viewer.roomDoorSpec` 推导（`assumedRoomDoors`：room1 N、room2 S，x=-38.265，门宽0.9m作为数据字段值）。
  该位置**不在空间数据里**，只是旧 viewer heuristic；`positionStatus:'ASSUMPTION_BASED'`。

## 2. 分离的指标（不能混）

| 字段 | 定义 | 能/不能用于判过 |
|---|---|---|
| `door_clear_width_m` | 路线上内部门洞的 `room.attrs.门洞.宽_m` 最小值；无内部门为 null | 门洞门幅；不把 passage 或组合值冒充门宽 |
| `passage_clear_width_m` | 不含内部门洞宽度的通道/陈设净宽。同室无门：用真实墙界栅格；跨门：用“开敞连接”诊断（房界开敞） | **跨门路线不能单用这个值判过**；门洞0.9必须另判 |
| `width_with_assumed_doors_m` | 旧栅格（墙界+假设0.9m门洞缺口）的瓶颈，保留作追踪 | 含假设门位；不是通道净宽单独指标；只作条件信息 |
| `combined_width_under_assumed_door_geometry_m` | min(passage, door) if has door; else passage | 条件；受未测门位影响，不作PASS依据 |
| `door_width_meets_1_2_if_position_assumed` | 门宽是否≥1.2（仅信息） | 门位未知时仍不改变路线 NOT_VERIFIED |
| `status` | 同室无门且 passage≥1.2 → PASS；同室<1.2 → FAIL；有内部门/空间路径不清 → NOT_VERIFIED | 本路线结论 |

- 方法：0.05m 栅格、chamfer clearance（≈2×到障碍距离）、4邻域 widest path；墙厚0.08m（旧值）。
- 同室 route 的 passage 就是实际 `with_walls` 栅格值；跨门 route 的 passage 是**开敞连接诊断**（明确不是完整有效路线）。
- 任何 0.9m 门不能被“绕行”、“开敞诊断 passage≥1.2”、“栅格假设”盖过去。
- 入口投影来自旧 viewer facade 表；门扇摆向未知仍使 `entrance_clearance_1m=ASSUMPTION_BASED`（与本 F-02 不同问题，AC-05）。

## 3. 重算结果（A/B）

| 方案 | 路线 | spacePath | doors（假设位置） | passage m | door m | with-modal m | combined m | 状态 |
|---|---|---|---|---:|---:|---:|---:|---|
| A | 入口→experience | room1 | 0 | 3.6 | null | 3.6 | 3.6 | **PASS** |
| A | 入口→lightfood | room1→corridor→room2 | 2×0.9 | 3.6 | 0.9 | 0.9 | 0.9 | **NOT_VERIFIED** |
| A | 入口→retail | room1→corridor→room2 | 2×0.9 | 3.6 | 0.9 | 0.9 | 0.9 | **NOT_VERIFIED** |
| B | 入口→experience | room1→corridor→room2 | 2×0.9 | 1.4 | 0.9 | 0.7* | 0.9 | **NOT_VERIFIED** |
| B | 入口→lightfood | room1 | 0 | 1.4 | null | 1.4 | 1.4 | **PASS** |
| B | 入口→retail | room1 | 0 | 1.4 | null | 1.4 | 1.4 | **PASS** |

\* B experience 的 `with-modal` 0.7 来自 0.05m 栅格墙厚/离散保守；**0.9m 门宽字段仍是0.9<1.2**，不能拿0.7当门宽或视为绕开。
（old `bottleneck_width_m` 在 A lightfood/retail 是0.9；B experience旧值0.7；condition model数值被保留于 `details.programs` 追踪。）

- A 整体 `circulation_min_width`: **NOT_VERIFIED** (PASS1, NOTVER2, FAIL0)。
- B 整体：**NOT_VERIFIED** (PASS2, NOTVER1, FAIL0)。
- per-route checks IDs：`circulation_route.experience`, `.lightfood`, `.retail`（取代原 `circulation_model.*`；依然3条，总 checks=20）。
- 新 summary checks：A **10 PASS/0 FAIL/3 NOT_VERIFIED/7 ASSUMPTION_BASED**；B **11/0/2/7**。
  `verified_pass_rate=1` 仍只是 PASS/(PASS+FAIL)，不能当全部合格。
- `circulation_route.experience` 对 A、`lightfood/retail` 对 B **PASS** 的依据是同一房间、无内部门洞、真实几何栅格≥1.2。
  **没有把跨门路线写成 PASS**；默认假设门位正确时，0.9 门也不满足。

## 4. 关键负向测试

- 把门宽临时改1.5m：`door_width_meets_1_2_if_position_assumed=true`，但两条跨门路线仍 **NOT_VERIFIED**（位置仍是 viewer 假设）。
- 删除所有门洞 metadata：fallback 仍是0.9启发式，仍 NOT_VERIFIED。
- 把 A experience 的桌子变成覆盖整个房间的障碍：无门同室路线 **FAIL**，整体 circulation=FAIL（并会触发 hard gate 阻止提交）。
- 只有主要路线的门被列入该路线的 `doors`；A experience 的 doors=[]，尽管整层还有其他2扇假设门 → 不是“所有门都必需1.2”。

## 5. 未决

- `A3-1S-F-01` 仍未完全解决：0.9m 门洞与未测门位导致跨房主要路线 NOT_VERIFIED。需 Human 决定是否维持1.2m要求并授权实测/改门，或接受限制。
- 无墙体/门扇三维几何；无消防/无障碍/合规结论；不改墙、门、洞。
