# A3-1S Findings Resolution Report（2026-12-20）
> **2026-12-20 F-08 follow-up**：`reuse-review.mjs` 已补强制证据完整性门禁；原39件重跑数量不变（23/0/16）。见 `../A3-1S-F08_2026-12-20/A3_1S_F08_EVIDENCE_COMPLETENESS_REPORT.md`。round08 内容保留为历史。


> **State: HARNESS_REPORTED — only.** This round resolves/clarifies the four A3-1S review items.
> It is **not** a ChatGPT review, **not** Human acceptance, and **not** authorization for A2-1 / A2-2 / A4 / any next phase.
> 1.2m remains a **this-project concept-design condition**, not a building-code compliance statement.

## 0. 结论摘要

| 项目 | 结果 |
|---|---|
| Round | **`3DBUILD-20261220-08`**（Findings Resolution / Verification；唯一新 round） |
| 基线 main（本轮 base） | **`328f5f7517cc6d1d1cceb5f980c5addcb07069fb`**（round07 发布记录后的 main） |
| 上轮 fixed / implementation / publication | `5de5ac4c…` / `ddde1cef…` / `79e7285c…`（round07；已核实，见 §7） |
| 本轮 fixed commit | 见 `state/rounds/3DBUILD-20261220-08.json` 的 `commit`（本报告所在提交） |
| 本轮 publication commit | 见同记录 `publication.commit` / `handoff/rounds/3DBUILD-20261220-08/publication.json` |
| Tests | **91/91 pass, 0 fail**（A2-0 59 + A3-1S 原 27 + 新增 5） |
| 数据保护 | 旧维纳 JSON sha256 `69c7f89b…7566` 未变；原工作区 **469 dirty 未动**；无 reset/clean/生产 JSON 修改 |
| 上轮验证 | round07 publication 94/94 handoff file 独立哈希复核一致；86 tests 重跑通过（见 §7） |

**四项审查问题的一句话答复**

1. **F-01（Operation 数量）**：**172 是真实输入 ops 数**。`46+39+7+80=172`（create+delete+constraint.add+relation.add）。
   原报告的 211 是错误地把 **`changed.relationsRemoved=39`（39 个 `entity.delete cascade` 产生的派生效果）**当成了第 5 类 input ops 再加一次；没有重复/漏掉的 input ops。
   → **已修正**（报告/证据/测试；原 op 数据未改）。
2. **F-02（1.2m 与内部门洞）**：1.2m 适用于**入口→每个主要功能区的主要路线**，包括路线经过的内部门洞，不自动适用于所有门。本轮已逐路线、逐门洞重算；
   门洞净宽与通道净宽分开计。A：experience PASS，lightfood/retail NOT_VERIFIED；B：lightfood/retail PASS，experience NOT_VERIFIED。
   跨房路线受门位非实测假设及 0.9m<1.2m 限制，**均不判 PASS**；整体 circulation 仍 NOT_VERIFIED。→ **规则已修正、已重算；结果 NOT_VERIFIED，需 Human 决策**。
3. **F-03（面积/容量假设）**：所有目标仍是 PROPOSED、`humanConfirmed:false`、`ASSUMPTION_BASED`；不再有任何 program_area_target 输出 PASS。
   **同时发现并修正来源归因错误**：AC-07 只有 4 项容量下限；面积区间 34–60 等**不在 AC-07**，是 A3-1S 自拟假设。原报告把二者都写成 AC-07 来源，现已按字段拆分来源。
   → **状态/来源已修正；仍需 Human 逐项确认**。
4. **F-04（39 件旧陈设）**：39 件逐件分类：**REUSABLE 23 / NOT_REUSABLE 0 / INSUFFICIENT_DATA 16**。
   `REUSABLE` 仅指“现有记录足以支持作为下一阶段复用候选”，不代表实物可继续使用（所有项的实物存在、现状/产权均未核实）。
   0 件有“明确不适用”证据；**没有把“设计未用”当作 NOT_REUSABLE**。A/B 方案未改；成本估算仍为家具/软装参考，未把假设复用当已实现节约。→ **分类已补充；是否采用复用需 Human 决定**。

**不建议现在就写“A3-1S 已接受”。** 建议 Human 先决定 F-02 的门洞/净宽语义与实测授权、F-03 的需求确认（尤其面积自拟假设和预算 B），以及 F-04 是否接受全替换/是否授权复用候选评审。
独立 ChatGPT 复审完成前，本轮只能 HARNESS_REPORTED。

## 1. 本轮做了什么 / 严格范围

允许且已做的最小修正：

- 增加 operation ledger（仅审计；MOP ops 无 id，用确定性序号 `MOP-0001…` 作 audit id；不改 ops 数据）。
- 修正 circulation：显式主要路线（入口→3 个 accessProgramKeys）；通道净宽与门洞净宽分开；逐路线状态；0.9m 门洞不得靠绕行/栅格/开敞诊断算满足；未知门位 NOT_VERIFIED；不自动检查无关门。
- 修正 program assumption 状态和**来源归因**；增加 `humanConfirmed:false`、`requirementStatus:'PROPOSED_ASSUMPTION'`、`confirmationRequired` 等字段；假设目标不再产生正式 PASS/FAIL。
- 增加 39 件旧资产逐件分类（`reuse-review.mjs` + `asset-reuse-review.json`）和 `dispositionKind` 说明。
- 增加针对性 tests（5 项），重新生成 A/B evidence。

**没有做**：改墙/门/建筑结构；改 A/B 功能布局/资产选择；改旧维纳 JSON；清理/覆盖 469 dirty；引入 Blender/Manifold/OCCT/IfcOpenShell/Bonsai/MCP；启动 A2-1/A2-2/A4；将概念设计升级为施工或合规结论；把假设升级为正式需求。
所有改动经新的 Workbench round 发布；维护历史 round07（不重写）。

## 2. 修改文件与 SHA-256

本轮改动相对于 base `328f5f7` 的完整文件列表和 SHA-256：
`交接包/docs/A3-1S-FINDINGS-RESOLUTION_2026-12-20/evidence/round08-files-sha256.json`（由 `git diff --name-status 328f5f7..<fixed>` 生成）。
另有 Workbench `state/rounds/3DBUILD-20261220-08.json`，`handoff/rounds/.../` 和 `handoff/latest.json` 等发布记录。
**本报告本身的哈希**也在该清单中（清单文件自身除外，其哈希见 Workbench round manifest）。发布后用 `workbench_handoff_publish` 的 94/94 风格 all-file verify 记录在 round08 record。

核心代码改动（所有实际文件以 git 为准）：

- `mbp/src/op-ledger.mjs`（new）— `buildOperationLedger`、`summarizeChangedEffects`。
- `mbp/src/design.mjs` — 逐路线 circulationModel（`spacePath`、door list、passage/door fields、per-route status）；F-03 状态/来源/目标评估修正。
- `mbp/examples/a3-1s/scenario.mjs` — meta/program unconfirmed flags；来源纠正（area=A3-1S 自拟，capacity=AC-07 下限）；旧 disposition 说明；programSetBasis。
- `mbp/examples/a3-1s/build-a3-1s.mjs` — op accounting、asset review evidence、新字段。
- `mbp/examples/a3-1s/reuse-review.mjs`（new）— 39 件逐件分类。
- `mbp/test/18_findings_resolution.test.mjs`（new）— F-01..F-04 targeted tests。
- docs / evidence / Workbench state（见下）。

## 3. F-01 — Operation 数量核对（已修正）

数据：`evidence/option-{a,b}/operation-ledger.json`（172 条逐条）；`evidence/option-{a,b}/changeset.json.ops`；
`evidence/build-result.json.options.*.operationAccounting`；`evidence/option-{a,b}/summary.json`。

### 3.1 实际 input ops（互斥、穷尽）

| op type | A | B | 说明 |
|---|---:|---:|---|
| `entity.delete` | 39 | 39 | 旧 B1 1F 陈设；`cascade:true` |
| `entity.create` | 46 | 46 | meta 1 + program 5 + zone 5 + prop 35 |
| `constraint.add` | 7 | 7 | 7 个 constraint kind |
| `relation.add` | 80 | 80 | located_in 5 + implements 5 + contains 35 + zone_contains_prop 35 |
| **total** | **172** | **172** | `Object.values(byOp).reduce=172` |
| `relation.remove` | **0** | **0** | input ops 里没有 relation.remove |

`ledgerIdsUnique=true`（`MOP-0001..MOP-0172`），`contentHashesUnique=172`；`opsEqualChangesetOps=true`。
**没有嵌套/复合 operation**；实际变更集 `changeset.ops`、`preview.ops` 与 compilePlan 的 172 条相同，`template` 也 172 条。

### 3.2 为什么原报告得到 211（“看起来矛盾”）

`applyOps.diff.changed` 是**效果集**：

- created 46, deleted 39, relationsAdded 80, constraintChanges 7 → **这是输入 ops 的 4 个效果类，合计 172**。
- **relationsRemoved=39** 是 `entity.delete (cascade:true)` 把旧陈设的 39 条 `space contains prop` relations 顺带移除的**派生效果**，不是独立的 `relation.remove` op。
  证据：`changeset.ops` 中 `relation.remove` 数 =0；`applyOps` 对 39 个旧 prop 的 cascade 恰好产生 39 个 removed；原 base 有 39 条 related contains。
- 错误加法：46 created + 39 deleted + **7 constraint** + 80 relation added + **39 relationsRemoved** = **211**。它把“effect 类别”和“input operation 类别”相加，重复计了 deletes 的级联副产品。
- 正确的互斥 accounting：**46+39+7+80 = 172**；`objectsUpdated=0`；无隐藏 exclusion。

### 3.3 修正

- 原报告“172 ops = … + 39 relation remove”的等式/叙述改了（`A3_1S_IMPLEMENTATION_REPORT.md`、`A3_1S_OPERATIONS.md`、`A3_1S_E2E_TEST_REPORT.md`）。
- 增加 `operationAccounting`/`operation-ledger.json`/`mop-op-ledger` tests（F-01 test，见 §7）。
- **没有为了数字匹配改任何实际 ops**。相同输入重算，A/B 仍 172。

## 4. F-02 — 主要路线、内部门洞与净宽（规则已修正，结果 NOT_VERIFIED / 需 Human）

### 4.1 规则与定义（修改后的规则）

- 入口：`vena.opening.0067`（南立面，1.8×2.2m；投影 center (-31.7771,56.417)，房间1）。
- 主要功能区：`design_meta.attrs.accessProgramKeys = [experience, lightfood, retail]`（三个必选商业功能；比“至少两个”多覆盖一个）。
- 主要路线：入口所在房间 →（若目标区在其他空间，经楼层空间邻接）→ 目标程序 zone。A/B 的一楼是 room1–走廊–room2 相邻布局。
- 1.2m 适用于以上主要路线经过的内部门洞；**不自动检查所有房间门**（A experience / B lightfood+retail 同室，无内部门）。
- **separate**：`door_clear_width_m`=路线上门洞数据宽度最小值；`passage_clear_width_m`=不含门洞净宽的通道/陈设净宽；`width_with_assumed_doors_m`=带假设门位的原栅格结果；`combined_width_under_assumed_door_geometry_m=min(passage,door)`（仅条件诊断）。
- “passage without door limit”是**开敞连接诊断**（房间边界按开敞，隔离 passage/家具瓶颈），**不是有效完整路线**，不得用它给门洞 PASS。
- 门位来自旧 `viewer.roomDoorSpec` heuristic 是假设；`room.attrs.门洞.宽_m=0.9` 是数据字段。位置未测 → 涉及内部门的主要路线 **NOT_VERIFIED**，即使把门宽临时改成 ≥1.2m 也不能变 PASS。
- 通过条件：同室、无内部门、几何栅格通道净宽 ≥1.2m → PASS；同室且 <1.2m → FAIL；跨门或有歧义 → NOT_VERIFIED；没有为了匹配而绕行。

### 4.2 重算结果（同一算法/same base）

| 方案 | 主要路线 | 空间路径 | 门洞（假设位置） | passage 净宽 m | 门洞宽 m | 带假设门合并 m | 状态 |
|---|---|---|---|---:|---:|---:|---|
| A | 入口→experience | room1 | 无内部门 | **3.6** | null | 3.6 | **PASS** |
| A | 入口→lightfood | room1→走廊→room2 | 2 个（room1 N、room2 S），0.9 | 3.6 | **0.9** | **0.9** | **NOT_VERIFIED** |
| A | 入口→retail | room1→走廊→room2 | 2 个，0.9 | 3.6 | **0.9** | **0.9** | **NOT_VERIFIED** |
| B | 入口→experience | room1→走廊→room2 | 2 个，0.9 | 1.4 | **0.9** | **0.9** | **NOT_VERIFIED** |
| B | 入口→lightfood | room1 | 无内部门 | **1.4** | null | 1.4 | **PASS** |
| B | 入口→retail | room1 | 无内部门 | **1.4** | null | 1.4 | **PASS** |

- 每方案 `circulation_min_width` 仍为 **NOT_VERIFIED**（A: PASS1/NOT_VERIFIED2；B: PASS2/NOT_VERIFIED1）。没有把未验证算入通过率。
- A（旧有）`circulation_model.*` 4-check 结构被**每条路线的**`circulation_route.<key>` 替代（仍 3 条，总 checks 仍20），但 `circulation_min_width.details.programs` 保留原栅格数字供追踪。
  A 旧 counting：9 PASS/4 NOT_VERIFIED/7 ASSUMPTION_BASED；**新**：10/3/7。B 新：11/2/7。 `FAIL=0` 两方案均。
- 为什么 B experience 的 `width_with_assumed_doors_m=0.7` 小于门宽0.9：0.05m 栅格加墙体净距的保守离散（不是实测）；门洞字段仍明确 **0.9<1.2**。我们不用该 0.7 作门宽替代；合并字段用 min(passage,door)=0.9。
- 条件结论（仅说明，不判 PASS）：如果接受“门位假设正确”，A lightfood/retail 和 B experience 会经 0.9m 门 → **不满足1.2**；A experience、B lightfood/retail 的通道净宽已通过。门位错误时，实际路线可能不同——仍需现场测量。
- 1.2m 不是法规合规结论。未改墙/门；0.9m 不因“绕行/栅格假设”被接受。

**需要 Human**：确认 1.2m 是否对 0.9m 内部门执行到底（若坚持 → 需要授权实测/改门）；或者正式接受该范围为概念限制。本轮没有自行选择。

## 5. F-03 — Program 面积/容量假设与正式需求分离（状态/来源已修正；待 Human 确认）

### 5.1 审计发现（重要更正）

- **A3 Assessment AC-07** 只写了容量下限：“体验工位≥8；轻餐座位≥12；文创展示面≥8m；入口等候≥4 人（假设值，待确认）”；
  它**没有**给 34–60/25–40/12–30/10–25/28–29 m² 的面积范围，也没有给 `target_m2`。
- 原 A3-1S plan 把面积区间（34–60 等）标成 `A3 Assessment AC-07 / A3-1S provisional plan targets`，**这是错误的来源归因**；
  实际这些面积区间是 A3-1S 编写计划时自拟的 PROPOSED 假设（本审查发现）。已在元数据和验证中改为：
  - `areaRequirement.source = "A3-1S-authored provisional plan assumption; NOT in A3 Assessment AC-07; not Human-confirmed"`；
  - `capacityRequirement.source = "A3 Assessment AC-07 PROPOSED (capacity minimum only)"`（4个有容量下限；circulation无容量）；或“A3-1S … no capacity threshold”；
  - `ASSUMPTION` meta AS-01 文本也改为明确这一点；
  - `requirementConfirmation.source` 同样注明：容量下限来自 AC-07，面积目标由 A3-1S 自拟，均未确认。
- 5 个 program 的 `humanConfirmed:false`, `requirementStatus:'PROPOSED_ASSUMPTION'`, `assumptionStatus:'ASSUMPTION_BASED'`, `confidence:'low'`；
  area/capacity requirement 的 `basis:'ASSUMPTION_BASED'`, `confirmationRequired:true`。`design_meta.humanConfirmed:false`/`requirementStatus` 同。
- 新增结构校验：缺 `humanConfirmed`/`requirementStatus` 报错；`humanConfirmed:false` 时 `assumptionStatus`/area/capacity basis 必须仍是 ASSUMPTION_BASED。这样不能把未确认的假设误标成确定需求。
- `program_area_target.*` 和 `program_area_targets`：**现在在所有当前 state 下均为 `ASSUMPTION_BASED`**；即使当前面积落在自拟区间内，也不返回 PASS；
  把区间改成不覆盖当前面积，也只给 `comparison:'outside_proposed_range'`，仍 `ASSUMPTION_BASED`（test 18）——不再出现“假设目标的正式 FAIL/PASS”。
- `capacity_indicators_provisional` 仍标 `ASSUMPTION_BASED`（8/12/8.4或9.2/4，按明确计数假设）；不是经营容量验收。
- `program_coverage` 硬 check 只检查“这份设计方案里5个定义好的 program 是否都有>0 zone”（设计完整性），**不是正式业务需求确认**；`programSetBasis` 注明 experience/lightfood/retail 来自 A3 brief，welcome/circulation 为 A3-1S 辅助规划假设。
- 代码/schema/规则**没有一个 active PASS 来自这些假设**。`verified_pass_rate=1` 仍只是 PASS/(PASS+FAIL)；未确认目标全部排除在 PASS 外。

### 5.2 需求确认清单（精简；完整 16 项 JSON）

完整机器可读：`evidence/requirement-confirmation-checklist.json`。状态全部 `humanConfirmed:false`。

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

（与 JSON 16项一致。所有值未经确认，不构成需求决定。）

## 6. F-04 — 39 件旧陈设逐件分类

**重要区分**：原 A3-1S `action:not_participating` 只是“这份设计方案没有选用”的设计选择。本轮未把它当作重用性证据；并加了 `dispositionKind:'DESIGN_SELECTION_NOT_REUSE_DETERMINATION'` 与说明。

### 6.1 分类口径与结果

- **REUSABLE**（23）：记录中已有唯一 ID、类型、原位置/旋转、规则表尺寸、托管来源；属通用可移动家具，未发现记录内硬性不适用证据 → 可进入下一阶段复用候选评审。**仍不是实物验收**：实物存在/现状/产权/实测尺寸未核实。
- **NOT_REUSABLE**（0）：没有发现“明确可追溯的不适用”证据（不把设计未使用/主题偏好当硬证据）。
- **INSUFFICIENT_DATA**（16）：缺画芯/造型/完好度/产权/安装数据，或旧参数尺寸与规则表矛盾（书架：参数.宽_m 1.6 vs 规则1.8；接待台：参数.长度_m 2.4 vs 规则2.92；壁灯：参数.高_m 2.2 vs 规则高0.235）。
- 所有 39：`aDisposition=not_participating`, `bDisposition=not_participating`, `dispositionNote='不等于 NOT_REUSABLE'`；没有改 A/B 方案。
- 源数据为“照片推定粗模型，不作为施工/下料依据”——也是所有项 `实物状态/实测` 未核实的全局限制。分类 `REUSABLE` 不代表“已经在实物上可继续使用”。

### 6.2 逐件表（39）

| # | ID | 名称/类型 | 原空间·位置 | 规则footprint m | 分类 | A/B同类新件 | 依据 |
|---:|---|---|---|---:|---|---|---|
| 1 | `vena.prop.B1.0.0.0` | 沙发01 / 沙发 | 房间1 · (-38.25, 57.27) | 1.80×0.80×0.97 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 2 | `vena.prop.B1.0.0.1` | 茶几01 / 茶几 | 房间1 · (-38.25, 58.37) | 1.20×0.60×0.42 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 3 | `vena.prop.B1.0.0.10` | 吧椅01 / 吧椅 | 房间1 · (-45.00, 58.05) | 0.38×0.38×0.97 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 4 | `vena.prop.B1.0.0.11` | 吧椅02 / 吧椅 | 房间1 · (-45.00, 58.95) | 0.38×0.38×0.97 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 5 | `vena.prop.B1.0.0.12` | 扶手椅01 / 扶手椅 | 房间1 · (-39.60, 57.15) | 0.85×0.85×0.86 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 6 | `vena.prop.B1.0.0.13` | 青瓷赏碗01 / 青瓷赏碗 | 房间1 · (-30.60, 57.15) | 0.44×0.44×0.25 | **INSUFFICIENT_DATA** | 0/0 | 缺造型/材质/完好度/产权；无照片。 |
| 7 | `vena.prop.B1.0.0.14` | 仙鹤铜塑01 / 仙鹤铜塑 | 房间1 · (-45.30, 59.87) | 0.22×0.35×0.70 | **INSUFFICIENT_DATA** | 0/0 | 缺造型/材质/完好度/产权；无照片。 |
| 8 | `vena.prop.B1.0.0.15` | 陶制茶罐·中式01 / 陶制茶罐·中式 | 房间1 · (-45.00, 57.15) | 0.32×0.32×0.30 | **INSUFFICIENT_DATA** | 0/0 | 缺造型/材质/完好度/产权；无照片。 |
| 9 | `vena.prop.B1.0.0.16` | 对称补件挂画 / 挂画 | 房间1 · (-37.66, 56.84) | 0.90×0.04×0.60 | **INSUFFICIENT_DATA** | 0/0 | 缺画芯内容/风格/完好度；无照片。 |
| 10 | `vena.prop.B1.0.0.2` | 地毯01 / 地毯 | 房间1 · (-38.25, 57.72) | 2.00×1.40×0.04 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 11 | `vena.prop.B1.0.0.3` | 长椅01 / 长椅 | 房间1 · (-36.75, 59.87) | 1.60×0.52×0.93 | **REUSABLE** | 2/2 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 12 | `vena.prop.B1.0.0.4` | 落地灯01 / 落地灯 | 房间1 · (-44.40, 57.17) | 0.59×0.60×1.54 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 13 | `vena.prop.B1.0.0.5` | 挂画01 / 挂画 | 房间1 · (-38.87, 56.84) | 0.90×0.04×0.60 | **INSUFFICIENT_DATA** | 0/0 | 缺画芯内容/风格/完好度；无照片。 |
| 14 | `vena.prop.B1.0.0.6` | 仙人掌盆栽01 / 仙人掌盆栽 | 房间1 · (-31.05, 58.50) | 0.38×0.36×0.51 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 15 | `vena.prop.B1.0.0.7` | 书架01 / 书架 | 房间1 · (-30.60, 59.40) | 0.32×1.80×1.80 | **INSUFFICIENT_DATA** | 0/2 | 参数.宽1.6 vs 规则表1.8，尺寸口径矛盾。 |
| 16 | `vena.prop.B1.0.0.8` | 边几01 / 边几 | 房间1 · (-37.35, 57.60) | 0.50×0.50×0.55 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 17 | `vena.prop.B1.0.0.9` | 吧台01 / 接待台 | 房间1 · (-45.85, 58.50) | 0.68×2.92×1.05 | **INSUFFICIENT_DATA** | 1/1 | 参数.长度2.4 vs 规则表2.92，尺寸口径矛盾。 |
| 18 | `vena.prop.B1.0.1.0` | 挂画01 / 挂画 | 走廊 · (-38.25, 60.53) | 0.90×0.04×0.60 | **INSUFFICIENT_DATA** | 0/0 | 缺画芯内容/风格/完好度；无照片。 |
| 19 | `vena.prop.B1.0.1.1` | 壁灯01 / 壁灯 | 走廊 · (-38.25, 60.75) | 0.26×0.52×0.23 | **INSUFFICIENT_DATA** | 0/0 | 参数.高2.2 vs 规则表0.235；安装/电气未知。 |
| 20 | `vena.prop.B1.0.1.2` | 垃圾桶01 / 垃圾桶 | 走廊 · (-32.85, 61.93) | 0.56×0.56×0.82 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 21 | `vena.prop.B1.0.1.3` | 对景仙人掌盆栽1 / 仙人掌盆栽 | 走廊 · (-45.60, 61.32) | 0.38×0.36×0.51 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 22 | `vena.prop.B1.0.1.4` | 对景仙人掌盆栽2 / 仙人掌盆栽 | 走廊 · (-30.93, 61.32) | 0.38×0.36×0.51 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 23 | `vena.prop.B1.0.2.0` | 沙发01 / 沙发 | 房间2 · (-38.25, 65.37) | 1.80×0.80×0.97 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 24 | `vena.prop.B1.0.2.1` | 茶几01 / 茶几 | 房间2 · (-38.25, 64.27) | 1.20×0.60×0.42 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 25 | `vena.prop.B1.0.2.10` | 吧椅01 / 吧椅 | 房间2 · (-45.00, 63.45) | 0.38×0.38×0.97 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 26 | `vena.prop.B1.0.2.11` | 吧椅02 / 吧椅 | 房间2 · (-45.00, 64.35) | 0.38×0.38×0.97 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 27 | `vena.prop.B1.0.2.12` | 扶手椅01 / 扶手椅 | 房间2 · (-36.90, 65.25) | 0.85×0.85×0.86 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 28 | `vena.prop.B1.0.2.13` | 青瓷赏碗01 / 青瓷赏碗 | 房间2 · (-30.60, 62.55) | 0.44×0.44×0.25 | **INSUFFICIENT_DATA** | 0/0 | 缺造型/材质/完好度/产权；无照片。 |
| 29 | `vena.prop.B1.0.2.14` | 仙鹤铜塑01 / 仙鹤铜塑 | 房间2 · (-45.90, 65.70) | 0.22×0.35×0.70 | **INSUFFICIENT_DATA** | 0/0 | 缺造型/材质/完好度/产权；无照片。 |
| 30 | `vena.prop.B1.0.2.15` | 陶制茶罐·中式01 / 陶制茶罐·中式 | 房间2 · (-45.00, 62.55) | 0.32×0.32×0.30 | **INSUFFICIENT_DATA** | 0/0 | 缺造型/材质/完好度/产权；无照片。 |
| 31 | `vena.prop.B1.0.2.16` | 对称补件挂画 / 挂画 | 房间2 · (-37.66, 65.81) | 0.90×0.04×0.60 | **INSUFFICIENT_DATA** | 0/0 | 缺画芯内容/风格/完好度；无照片。 |
| 32 | `vena.prop.B1.0.2.2` | 地毯01 / 地毯 | 房间2 · (-38.25, 64.92) | 2.00×1.40×0.04 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 33 | `vena.prop.B1.0.2.3` | 长椅01 / 长椅 | 房间2 · (-36.75, 62.67) | 1.60×0.52×0.93 | **REUSABLE** | 2/2 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 34 | `vena.prop.B1.0.2.4` | 落地灯01 / 落地灯 | 房间2 · (-44.40, 62.67) | 0.59×0.60×1.54 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 35 | `vena.prop.B1.0.2.5` | 挂画01 / 挂画 | 房间2 · (-38.87, 65.81) | 0.90×0.04×0.60 | **INSUFFICIENT_DATA** | 0/0 | 缺画芯内容/风格/完好度；无照片。 |
| 36 | `vena.prop.B1.0.2.6` | 仙人掌盆栽01 / 仙人掌盆栽 | 房间2 · (-31.05, 63.90) | 0.38×0.36×0.51 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 37 | `vena.prop.B1.0.2.7` | 书架01 / 书架 | 房间2 · (-30.60, 64.80) | 0.32×1.80×1.80 | **INSUFFICIENT_DATA** | 0/2 | 参数.宽1.6 vs 规则表1.8，尺寸口径矛盾。 |
| 38 | `vena.prop.B1.0.2.8` | 边几01 / 边几 | 房间2 · (-37.60, 65.25) | 0.50×0.50×0.55 | **REUSABLE** | 0/0 | 通用可移动家具；ID/类型/原位置/规则表尺寸齐全；缺实物状态。 |
| 39 | `vena.prop.B1.0.2.9` | 吧台01 / 接待台 | 房间2 · (-45.85, 63.90) | 0.68×2.92×1.05 | **INSUFFICIENT_DATA** | 1/1 | 参数.长度2.4 vs 规则表2.92，尺寸口径矛盾。 |

- `footprint` 是 `propFootprint` 的规则模板/原旋转结果，非现场实测；`A/B同类新件`=同一类型的新陈设数量（A/B），只用于对照，不代表已替换。
- 详细字段（原位置、原旋转、knownAttrs、role、dataGaps、同类 count 等）：`evidence/asset-reuse-review.json` 每条 `items[]`。

### 6.3 A/B 新陈设与旧陈设复用对照

| 类型 | 旧 | 新A | 新B | 分类 |
|---|---:|---:|---:|---|
| 长椅 | 2 | 2 | 2 | REUSABLE 2（唯一低风险同类型候选） |
| 书架 | 2 | 0 | 2 | INSUFFICIENT_DATA 2（尺寸口径矛盾） |
| 接待台 | 2 | 1 | 1 | INSUFFICIENT_DATA 2（尺寸口径矛盾） |
| 沙发、茶几、吧椅、扶手椅、边几、落地灯、地毯、垃圾桶、仙人掌盆栽 | 各2/2/4/2/2/2/2/1/4 =20 | 0 | 0 | REUSABLE 20（角色/类型不同，不可直接1:1替代） |
| 挂画5、青瓷赏碗2、仙鹤铜塑2、陶制茶罐·中式2、壁灯1 | 12 | 0 | 0 | INSUFFICIENT_DATA 12 |
| 桌子/椅子/展示柜 | 0 | 6/20/6 | 6/20/4 | 仅新设计，无旧同型 |

- 新方案新增：A 35 件（桌6、椅20、展示柜6、接待台1、长椅2）；B 35 件（桌6、椅20、展示柜4、书架2、接待台1、长椅2）。**没有旧陈设被纳入方案**（0 复用）。
- 低风险候选仅：**旧长椅2**（同类型、同尺寸，A/B均计划使用2张长椅；改变位置/转向是必要的）。本轮**没有实际替换**；如果 Human 授权，下一轮可只做该替换后重算（仍需实物状态/实测确认）；不是自动建议。

### 6.4 成本影响

- 当前成本**没有变化**：A 31,400–78,000 元；B 28,000–70,000 元（仅新增家具/软装；资产登记表旧价；不含人工/辅材/机电装修/税等）。无预算 B。
- 假设复用 `旧长椅2`（仅候选）替换当前新采购的 `长椅×2`：两方案各自可从家具/软装区间扣去 `1,200–3,000 元` → 假设A 30,200–75,000，B 26,800–67,000。**这是条件性算术，不是已实现节省**，未写回方案/证据；实物状态不明。
- 其他 REUSABLE 旧件无同型新购直接对应：可作为未来补充装饰/座位，这不减少当前成本；加入它们需重新布局+检查，超出本轮。书架子/接待台因尺寸冲突**不能安全替换**；theme-specific 12件因数据不足不做判断。
- 旧39 参考价 19,480–54,900 元仍只是旧价，不是项目总价/本轮节省。

## 7. 原始 A3-1S 交付证据复核

完整机器记录：`evidence/round07-recheck.json`；重跑 TAP：`evidence/round07-recheck-tests.tap`。

| 核查 | 结果 |
|---|---|
| Base → fixed 链 | base `6b73f85` 是 `5de5ac4` 的祖先；`ddde1ce`（implementation）也是祖先。**5de 的直接父是 `4923e40`（round06 artifacts），不是 ddde1ce**（原措辞“implementation commit”容易误读成直接父，已校正）；链：6b73f85→a700929→ddde1ce→4923e40→5de5ac4→f476858→328f5f7 |
| Fixed vs implementation 差异 | 5de5ac4 相对 ddde1ce 包含 round06 artifacts + `.gitattributes`（和 round06 state）；之后 f476858/328f5f7 是 round07 record/current/publication record。产品 `mbp` 自 fixed 到 328f5f7 **无 diff**；重跑测试所对应代码一致。 |
| Round07 record | commit 5de5ac4；base 6b73f85；mode delivery；publication branch handoff @ 79e7285；`verified:true`; `files_verified:94`; status_history HARNESS_REPORTED (一次) |
| 94/94 file hashes | 独立复核：GitHub tree at 79e7285 的 handoff blobs=94；与本地 `git ls-tree -r f476858 handoff`（publish 前快照）94 个 blob SHA 全部相同，mismatch=0, missing=0, extra=0 |
| A2-0 59 + A3-1S 27 =86 | 在 round07 main（328f5f7）重跑 `node --test mbp/test/*.test.mjs` → 86 tests,86 pass,0 fail；原 evidence TAP `50fa…`、重跑 TAP `2bc2…`（详见 JSON）；原 dirty 469 里 mbp 下0件 |
| A/B evidence | both base `rev_5bf43b…`；changeset.ops=preview.ops=172；preview digest equals approval/changeset digest (previewDigestOf); preview consumed/committedRevision=changeset.revision; approvalId matches; rollback equalsBaseRevision=true, entitiesRestored=true, auditKind=revert, reverts=original changeset。 |
| A/B独立与污染 | A rev `rev_5e0453…`, B rev `rev_177a20…`，同一 base 不同 content；旧39 absent after；重放 changeset.ops from base 得相同 revision；无原 base/旧 JSON 改动。 |
| Invalid/stale/expired | round07 tests 16 的 9 tests重跑 pass；测试含 invalid zone E_VALIDATION、expired E_PREVIEW_EXPIRED、stale E_STALE、失败后 HEAD不变、审批+commit+revert。 |
| Preview vs committed | round07 tests 17 的 4 tests 重跑 pass；A/B preview data=validation evidence；embedded spec B1 1F35 new props/no old 39；other floors unchanged。 |
| 旧 JSON sha / 469 dirty | `69c7f89b…7566` 未变；原工作区 dirty 469（=原主线状态）；mbp下0 dirty；没有变更旧 JSON。 |
| 记录所在 commit | 原 round07 evidence committed at5de5ac4/f476858；post-record at328f5f7。测试 rerun 时 HEAD=328f5f7；产品代码与5de5ac4相同（无 diff）。 |

**未因本轮 findings 而改变**：原 round07 evidence files 原样保留；新发现以 round08 的 evidence/补充报告记录。上轮 `evidence/preview` 仍为 round07 版本，不将它当本次新 revision 的验证；没有重画新预览/补自动像素测试（原 A3-1S-F-05 仍 open）。

## 8. 测试结果（本轮）

```
cd <a3-1s-findings worktree>/mbp
node --test test/*.test.mjs
# tests 91 / pass 91 / fail 0   (duration ~14.2s)
```
- A2-0 上轮已接受 59 tests 全通过。
- 原 A3-1S 27 tests 未修改、仍全部通过（`14` 7 + `15` 7 + `16` 9 + `17` 4）。
- 新 **5** tests (`18_findings_resolution.test.mjs`):
  1. F-01 op ledger/reconciliation: byOp mutually exclusive 46/39/7/80=172, no relation.remove, unique ledger ids, effects 39 cascade, 211 misinterpretation proven.
  2. F-02 per-primary-route statuses; passage vs door separate; 0.9 door never PASS; only route doors checked.
  3. F-02 unknown door position remains NOT_VERIFIED even width1.5 or missing 门洞; blocked no-door route can FAIL.
  4. F-03 all program targets unconfirmed; out-of-proposed-range stays ASSUMPTION_BASED not formal FAIL; source attribution corrected (area not AC-07, capacity from AC-07).
  5. F-04 39/39 classified with evidence/gaps/dispositions; totals23/0/16; ambiguous dimension types insuff; bench direct same-type candidate; design not-used never NOT_REUSABLE.
- Raw TAP to be stored: `evidence/a31s-findings-resolution-tests.tap` (copy of this run).
- 原 round07 86 TAP recheck separately stored (see §7).
- 已知不包含：没做工程/合规；没改旧 JSON; no new geometry/LLM.
- 交接包按 `AGENTS.md` 的数据自检：`node tools/spec_coverage.mjs 维纳乐园_园区规格.json --strict` → pass（未登记缺口 0）。`bash regression/run_all.sh --fast` 在 diff 分类器因环境缺 Python PIL (`ModuleNotFoundError: PIL`) 而中止（此前窗口缺 Playwright Chromium，用原始工作区已有 `.pw-browsers` 缓存后通过；该缓存未提交）；本轮未修改 viewer/规格/数据，**未将该 gate 记为 PASS**。

## 9. 原始数据保护

- 旧 JSON sha256 `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`（未变）。
- 原工作区 `3D建模` 仍 **469 dirty**（复核时 HEAD328f5f7；dirty under mbp=0）；无 `git clean` / `git reset --hard` / 对原 dirty 的覆盖。
- 本轮只在独立 worktree `a3-1s-findings` 从 main 328f5f7 做改动；未改门店 JSON/结构/门。
- 不引入新依赖；没有 Blender/Manifold/OCCT/IfcOpenShell/MCP。
- 未设置 CHATGPT_REVIEWED / HUMAN_ACCEPTED。

## 10. 仍然 OPEN / NOT_VERIFIED / 需要 Human

**Workbench findings 状态（本轮更新后）**
- 已 addressed（等待复审）：A3-1S-F-01（规则已修，残余 NOT_VERIFIED）、A3-1S-F-02（假设状态/来源已修）、A3-1S-F-03（复用分类已补）、**A3-1S-F-06（新，F-01 Operation count）**。
- 仍 OPEN：**A3-1S-F-04**（LLM planner 未验证）、**A3-1S-F-05**（Viewer 只有手测 smoke，无自动像素）、**A3-1S-F-07**（新：旧道具参数尺寸与规则表冲突：书架/接待台/壁灯）；以及继承 A3-F-02/04/05/06。
- **没有“已验证关闭”** 的 review item：只有 ChatGPT/Human 可确认关闭；本轮不改 `reviews`，不写 CHATGPT_REVIEWED/HUMAN_ACCEPTED。
- AC-06 / AC-05 / AC-07 / AC-04 / AC-12 仍 NOT_VERIFIED（上轮 AC 表 7 PASS/5 NOT_VERIFIED 未因本轮变成全绿）。本轮只是把 AC-06 内部按路线拆清。

**需 Human 决策**
1. F-02：1.2m 与 0.9m 内部门如何处置？维持 → 需实测/授权改门或接受限制；本轮不改墙/门。
2. F-03：逐项确认 area ranges（A3-1S自拟）、capacity minima（AC-07）；提供预算 B。
3. F-04：39 旧陈设全替换是否接受？是否授权评审/采用低风险“长椅2”复用候选？不授权则不改方案/成本。
4. 是否继续使用 round07 preview（它是旧 revision 的预览，新 evidence 没有新预览）。

## 11. 对 A3-1S 是否适合 Human 接受的建议

- **不是“建议直接 accept”。** 设计/语义的实现质量比上轮报告更可信：计数错误已修正；规则切分/状态来源更透明；原实现 86 tests+新5 tests=91 全过；原始证据独立复核通过；数据保护完整。
- 但 **F-02 的 0.9m 门洞/门位不明**、**F-03 未经确认的 area/capacity（含面积区间自拟）**、**F-04 复用分类仍需 Human** 尚未解决。**在 ChatGPT 独立复审 + Human 决策前，不应写接受**。
- 建议下一步：先让 ChatGPT 复核本 round08 的四项证据；Human 只做上述3个决定。若 Human 确认“接受 0.9m 作为限制 + 不将 area/capacity 当需求 + 暂不复用”，则 A3-1S 可作为概念基线接受；否则应先修测量/需求/复用授权。**不要**因本轮完成自动开 A2-1/A2-2/A4。

## 12. 证据索引

- `evidence/build-result.json`（本轮 A/B revisions、操作 accounting、rollback、成本）
- `evidence/option-{a,b}/operation-ledger.json`（172 条逐条 manifest）
- `evidence/option-{a,b}/validation.json`、`summary.json`、`plan.json`、`changeset.json`、`preview.json`、`approval.json`、`dispositions.json`
- `evidence/asset-reuse-review.json`（39 逐件分类）
- `evidence/requirement-confirmation-checklist.json`（16 项）
- `evidence/round07-recheck.json`、`evidence/round07-recheck-tests.tap`
- `evidence/a31s-findings-resolution-tests.tap`（待本轮写入）
- `evidence/round08-files-sha256.json`（本轮修改文件哈希清单）
- 支持文档：`A3_1S_F01_OPERATION_COUNTS.md`, `A3_1S_F02_ROUTES_AND_DOORS.md`, `A3_1S_F03_REQUIREMENT_CONFIRMATION.md`, `A3_1S_F04_OLD_ASSET_REUSE.md`, `A3_1S_ROUND07_EVIDENCE_RECHECK.md`

**状态：HARNESS_REPORTED。不设 CHATGPT_REVIEWED / HUMAN_ACCEPTED。**
