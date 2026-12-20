# A3_1S_DESIGN_B — B · 复合经营
> **round08 findings-resolution 更新**：本文件为 round07 方案；上列 revision/evidence 是 round07 历史值。按 F-03 修正假设状态/来源（仅字段/状态变化，几何/陈设不变）后重新 build 的 round08 revision 为 `rev_423a340476a0e861e70726f586e2ed1cf642456f2e6dbb7da7b6f536eb021322`；新 evidence/validation `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/evidence/option-b/`。新 summary：A 10 PASS/0 FAIL/3 NOT_VERIFIED/7 ASSUMPTION_BASED（B 11/0/2/7）；逐路线结果见新主报告。


> 预先固定于 A3-1S build：base `rev_5bf43b0d…` → **revision `rev_177a20dfd71b7bd573126f6edaed29a2437018c69ea0fcad96bffa03bcd9ce6d`**。
> changeSet/preview/approval IDs 与完整 172 ops 见 `evidence/option-b/`。预览 `evidence/preview/option-b.html`；
> 实拍检查图 `evidence/preview/screenshot-option-b.png`。

## 1. 概念

**"复合成经营"**：把整个北侧房间2 变为亲子体验大空间（58.72 m²，约 2/5 的总 floor），让体验有连续的大开间；把靠南入口的房间1 前场用来做
轻食（30.34 m²）+ 文创零售（17.76 m²）+ 入口接待/等候（10.62 m²）。这样从南入口进来先经过迎宾/轻食/零售，再经走廊到后场体验区。
与 A 相比，**体验移到了后场整间**，零售/轻食/入口集中在前场；是功能分配的实质不同，不是改颜色。

## 2. 功能分区（均由 geometry 重算）

| zone ID | program | 所属空间 | 几何（x_m,y_m,width_m,depth_m） | 面积 m² |
|---|---|---|---|---:|
| `a3.1s.zone.experience.B` | 亲子自然体验 | `vena.space.B1.0.2`（房间2） | `-46.2, 62.22, 15.87, 3.7` | **58.719** |
| `a3.1s.zone.lightfood.B` | 轻食 | `vena.space.B1.0.0`（房间1） | `-46.2, 56.72, 8.2, 3.7` | **30.340** |
| `a3.1s.zone.retail.B` | 文创零售 | `vena.space.B1.0.0`（房间1） | `-38.0, 56.72, 4.8, 3.7` | **17.760** |
| `a3.1s.zone.welcome.B` | 入口接待/导览/等候 | `vena.space.B1.0.0`（房间1） | `-33.2, 56.72, 2.87, 3.7` | **10.619** |
| `a3.1s.zone.circulation.B` | 通行 | `vena.space.B1.0.1`（走廊） | `-46.2, 60.42, 15.87, 1.8` | **28.566** |

总计 **146.004 m²**，利用率 100%，无越界/重叠/未分配。面积只由 `width_m×depth_m` 派生；没有用 `__corr`。

## 3. 陈设（新 35 件；旧 39 件逐件另记）

| zone | 新陈设 | 要点 |
|---|---|---:|
| experience | 体验桌01/02（2.4×1.1，中心 y=64.0）+ 体验椅01…08 | 2 桌 8 椅 → workstations 8 |
| lightfood | 轻食桌1…4（1.2×0.7，y=58.4）+ 轻食椅01…12（全在南侧 y=57.6） | 4 桌 12 椅；北侧留 1.47m 通行带 |
| retail | 文创书架01/02（1.8×0.32）+ 文创展柜01…04（1.4×0.422） | 前场北墙/南墙两排，展示面 **9.2m** |
| welcome | 等候长椅01/02（转90°）+ 入口接待台（1.4×0.55，转90°） | 4 wait seats；入口 1m 净空无家具 |
| circulation | 无 | 旧走廊 5 件全移除 |

- 35 件 all `attrs.托管='设计稿'` new; 每个有 `space contains` + `zone_contains_prop` relation；尺寸/type 按旧 `prop_sizes` 口径。
- **39 件旧陈设：逐件 `not_participating`，0 复用；设计选择，不是 NOT_REUSABLE**（round08 F04：23候选/16不足/0不适用；见新文档）。逐件 ID/原位置/原空间/原因：
  `evidence/option-b/dispositions.json`。删除走 `entity.delete cascade`，可 revert；旧数据保留在 base snapshot。
- 具体坐标/旋转/参数：`evidence/option-b/plan.json`；例如 `a3.1s.prop.B.exp.table.01` `[-45,64.0,0.45]` 0°；
  `...welcome.bench.01` `[-32.9,59.3,0.45]` 90°；`...retail.show.04` `[-33.9,56.94,0.45]` 0°。

## 4. 确定性检查（`evidence/option-b/validation.json`）

`summary = {PASS:9, FAIL:0, NOT_VERIFIED:4, ASSUMPTION_BASED:7, total:20, verified_pass_rate:1}`
（PASS/(PASS+FAIL) only；不把它读成全部通过。）

- 9 PASS：area_space_basis；zone_within_space；zone_non_overlap；zone_area_balance；program_coverage；prop_within_space；prop_non_overlap；entrance_opening_geometry；entrance_zone_owner。
- 0 FAIL。
- 4 NOT_VERIFIED：circulation_min_width + 3 circulation_model.*。条件模型（假设内门 0.9m）：
  - experience（房间2，需过 0.9m 门）bottleneck≈**0.7m** <1.2
  - lightfood、retail（房间1，同入口侧）bottleneck≈**1.4m** ≥1.2
  - 所以整条 circulation **NOT_VERIFIED**，不把 lightfood/retail 的条件 pass 写成 PASS。
- 7 ASSUMPTION_BASED：5 program area target + 总计 + entrance_clearance_1m。
- 无 unauthorized overlaps；4 对 allowed adjacent（桌|椅）来自旧规则。

**成本**（仅家具/软装，非总价）：**28,000–70,000 元**（2 书架 1,600–4,000；4 展柜 10,000–24,000；1 接待台 2,000–5,000；
6 桌 7,200–18,000；20 椅 6,000–16,000；2 长椅 1,200–3,000）。缺人工/辅材/机电/拆除/税/运输/安装；预算 B 未提供，不作符合性结论。

## 5. 相对 A 的差异

- 体验面积 **58.719 vs 45.14**（B 增加 13.579）；零售 17.76 vs 28.379（B 少 10.619）；入口 10.619 vs 13.579（少 2.96）；轻食相同 30.34。
- B 的体验在房间2（后场），A 在房间1（入口同室）；B 把 lightfood/retail/welcome 都放到前场房间1，A 把 lightfood/retail 放在房间2。
- B 的 retail display 9.2m vs A 8.4m（都是 provisional capacity 指标）。
- 条件动线：B 的 lightfood/retail 1.4m 可达，experience 0.7m 不达；A 的 experience 3.6m 可达，lightfood/retail 0.9m 不达。
- 两套都满足所有 hard structural checks；没有宣布“哪个更好”——留给 ChatGPT/Human 交互设计/运营取舍。

## 6. 回滚

本次 build 在 B 的副本执行 `revert(B changesetId)` → 精确回 base `rev_5bf…`；entities 数恢复；revert changeset `kind:'revert'` + `reverts`=原 cs。
完整 ids 见 `evidence/option-b/summary.json` 的 rollback。

## 7. 假设/未决

同 A：area/capacity 未 Human 确认（面积 A3-1S自拟、容量 AC-07 下限）；内部门位置/门宽、门扇摆向未验证；无结构/MEP/合规/施工/精确造价；39 旧陈设全部不参与（设计选择；round08 分类 23可复用候选/16资料不足/0不适用）。
