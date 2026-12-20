# A3_1S_DESIGN_A — A · 亲子体验优先
> **round08 findings-resolution 更新**：本文件为 round07 方案；上列 revision/evidence 是 round07 历史值。按 F-03 修正假设状态/来源（仅字段/状态变化，几何/陈设不变）后重新 build 的 round08 revision 为 `rev_5a0613cd27c6d18b04f26c41e8b68a6b93cef45d4c2ba132c6063cca013f68f2`；新 evidence/validation `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/evidence/option-a/`。新 summary：A 10 PASS/0 FAIL/3 NOT_VERIFIED/7 ASSUMPTION_BASED（B 11/0/2/7）；逐路线结果见新主报告。


> 预先固定于 A3-1S build：base `rev_5bf43b0d…` → **revision `rev_5e0453ec1e18de0a728ee4dde955fe936be56fdb00a78923d674af86968666f2`**。
> changeSet/preview/approval IDs 与完整 172 ops 见 `evidence/option-a/`（summary/changeset/preview/approval/plan）。
> 预览：`evidence/preview/option-a.html`；实拍检查图：`evidence/preview/screenshot-option-a.png`。

## 1. 概念

**"亲子体验优先，轻食与文创做配套"**。入口东侧是 welcome 缓冲区；房间1 大块（12.2m 宽）用于亲子自然体验，最多 8 个体验工位，
西侧/中部留出大块自由活动与组织空间；穿过走廊后，房间2 西半是轻食，东半（靠东/北墙）是文创零售。
走廊完全留作通行与集散，不摆任何新陈设。方案是概念布局，**不是施工/合规设计**。

## 2. 功能分区（均由 geometry 重算）

| zone ID | program | 所属空间 | 几何（x_m,y_m,width_m,depth_m） | 面积 m² |
|---|---|---|---|---:|
| `a3.1s.zone.experience.A` | 亲子自然体验 | `vena.space.B1.0.0`（房间1） | `-46.2, 56.72, 12.2, 3.7` | **45.140** |
| `a3.1s.zone.welcome.A` | 入口接待/导览/等候 | `vena.space.B1.0.0`（房间1） | `-34.0, 56.72, 3.67, 3.7` | **13.579** |
| `a3.1s.zone.lightfood.A` | 轻食 | `vena.space.B1.0.2`（房间2） | `-46.2, 62.22, 8.2, 3.7` | **30.340** |
| `a3.1s.zone.retail.A` | 文创零售 | `vena.space.B1.0.2`（房间2） | `-38.0, 62.22, 7.67, 3.7` | **28.379** |
| `a3.1s.zone.circulation.A` | 通行 | `vena.space.B1.0.1`（走廊） | `-46.2, 60.42, 15.87, 1.8` | **28.566** |

总计 **146.004 m²**，空间利用率 **100%**，zone 无越界、无重叠、无未分配。面积由 `width_m×depth_m`；未读取 `__corr`。

## 3. 陈设（全部为新设计意图中的 35 件；旧 39 件逐件另记）

| zone | 新陈设 | 数量/尺寸要点 |
|---|---|---:|
| experience | 体验桌01/02（桌子）、体验椅01…08（椅子） | 2 张 2.4×1.1 桌 + 8 把椅子 → `experience_workstations=8`；桌子在 y=57.65，椅子分 north/south |
| welcome | 入口接待台（接待台，1.8×0.6，转90°）+ 等候长椅01/02（长椅，转90°） | 2 长椅=4 waiting seats；入口 1m 矩形内无家具 |
| lightfood | 轻食桌1…4（桌子，1.2×0.7）+ 轻食椅01…12（椅子） | 4 桌 + 12 椅 → `lightfood_seats=12`；两排/北侧留 1.47m 通行带 |
| retail | 文创展柜1…4（北墙）+ 05/06（东墙，转90°） | 6×1.4m=**8.4m** display；`retail_display_m=8.4` |
| circulation | 无（原 5 件旧走廊陈设全部移除） | 全宽 15.87×1.8 保持通行 |

- 35 件都是 `attrs.托管='设计稿'` 的新 prop；尺寸/type 用旧 `prop_sizes` 口径（不引入新内核）；全部有 `space contains` 与 `zone_contains_prop` relations。
- **39 件旧陈设：逐件 `action:'not_participating'`（0 复用；设计选择，不是 NOT_REUSABLE）**；round08 已逐件分类（REUSABLE 23/INSUFFICIENT 16/NOT 0），见新 F04 文档；记录在 `evidence/option-a/dispositions.json`。原因（每件）：原
  baseline 是通用引擎 lounge kit，并在两房重复同一套（沙发/茶几/吧椅/青瓷赏碗/仙人掌…），不适合雨林主题与新的体验/轻餐/零售 program；
  本轮没有把它们默认为可保留，而是显式移除。旧数据仍在 base state/旧 JSON 中（可 revert）。
  被删除的 39 个 prop IDs 附原位置/原所属空间，全在 dispositions.json（逐个可追溯）。
- 例子：`a3.1s.prop.A.exp.table.01`，transform `[-45,57.65,0.45]`，0°；`...welcome.desk.01` `[-30.65,59,0.45]`,90°；
  `...retail.show.06` `[-30.65,64.75,0.45]`,90°。准确 position/rotation/params 见 plan.json / MBP state。

## 4. 确定性检查（同一算法，完整 details 在 `evidence/option-a/validation.json`）

`summary = {PASS:9, FAIL:0, NOT_VERIFIED:4, ASSUMPTION_BASED:7, total:20, verified_pass_rate:1}`
（**verified_pass_rate 只算 PASS/(PASS+FAIL)**，不能读成全部通过。）

- 9 PASS：area_space_basis；zone_within_space；zone_non_overlap；zone_area_balance；program_coverage；prop_within_space；prop_non_overlap；entrance_opening_geometry；entrance_zone_owner。
- 0 FAIL。
- 4 NOT_VERIFIED：`circulation_min_width` 与三个 `circulation_model.*`。**内部门的 0.9m 是 viewer 推导，1.2m 字面不满足**；
  条件模型：experience bottleneck≈3.6m（≥1.2），lightfood/retail≈0.9m（<1.2）。这不是通过。
- 7 ASSUMPTION_BASED：5 个 program_area_target + program_area_targets + entrance_clearance_1m。
- 0 unauthorized prop overlap；4 对 allowed adjacent（`桌子|椅子`）按旧 `DESIGN_ADJACENT` 不计 unauthorized。
- 面积/边界/重叠/入口投影均用数据化公式；门位/门摆向假设与未验证项如 real docs 所列。

**成本**（仅家具/软装，非项目总价）：**31,400–78,000 元**（6 展示柜 15,000–36,000、1 接待台 2,000–5,000、6 桌 7,200–18,000、20 椅 6,000–16,000、2 长椅 1,200–3,000）。
`asset_registry` 旧价；无人工/辅材/机电/拆除、无税/运输/安装/预备费。预算 B 未提供 → `budget.status=NOT_PROVIDED`，不判断符合性。
旧 39 家具参考价 19,480–54,900 元**不是项目总造价**，也未作为本轮“节省”抵消。

## 5. 差异（相对 B）

- A 的 **experience 45.14 m²**（B 58.72）；A 的 retail 28.38（B 17.76）；A 的 welcome 13.58（B 10.62）；A 的 lightfood 30.34（B 30.34）。
- A：体验在靠入口的房间1 + welcome；B：体验在后场整间，前场 lightfood/retail/welcome。
- A 的 experience 位于入口同房间（条件动线 3.6m），B 的 experience 要穿 0.9m 内部门（条件 0.7m）——此差异仍非验证通过。
- A 的零售展示 8.4m，B 9.2m；都是 capacity provisional。

## 6. 如何回滚

本次 build 在副本中执行 `revert(changesetId)`：返回 base 修订 `rev_5bf…`，entities 数恢复；产生 `kind:'revert'` 审计 changeset
（reverts=A changeset id）。没有改写旧 changeset/旧 revision snapshots。见 `evidence/option-a/summary.json` 的 rollback。

## 7. 明确假设/未决

- 容量下限来自 A3 AC-07；**面积区间是 A3-1S 自拟**（不在AC-07）；均未获 Human 确认（round08 更正）；
- 内部门位/门宽来自 viewer.roomDoorSpec 推导，入口门扇摆向未知；不得将其当现场事实；
- 无结构/MEP/消防/无障碍/施工/精确造价；**不是施工图**；
- 39 旧陈设全部不参与，未复用；这是本轮美学/功能选择，不是对旧物实际情况的判断。
