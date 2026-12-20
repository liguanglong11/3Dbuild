# A3-2-T2 — 核心 Agent 工具链一体化升级与端到端能力验证

> 2026-12-21 · 新独立实验 Round **`3DBUILD-20261221-02`** · **isolated branch only**
> Base main: `d01d4996d44e5d0e76d8b90502db07ae5eb2c6fd`（A3-2-T1 交付后 main）
> 实验分支：**`a3-2-t2-exp`**；fixed/publication 记录见 round `3DBUILD-20261221-02` / handoff。
> **Round 状态：`SELF_REVIEW_PASS`（实验自审完成）；设计能力自评：89/100（达到固定85门槛，待ChatGPT/Human独立审查）；下一阶段正式产品集成：`BLOCKED_BY_HUMAN_DECISION`；真实现场验证：`BLOCKED_BY_EXTERNAL_DEPENDENCY`；未经授权开发/部署：`NOT AUTHORIZED`。**
> **没有合并 main 实验代码、没有生产部署、没有修改 Vena 原 JSON、没有清理469 dirty、没有改真实门墙结构或 A/B 方案。**
> **main 交付范围**：报告/证据摘要/2D；实验代码、完整state、6.4MB×3 3D HTML 在 `a3-2-t2-exp @ baa33a12a1d17dcd0e78ea996155b70e335c4bdc`，见 `DELIVERY_SCOPE.md` 与 `evidence/preview/3D_BRANCH_MANIFEST.json`。
> 本轮使用 A3-2-T1 冻结的 brief / 原始输入 / 验收 rubric；**不读取 A3-1S 的 A/B 方案，也不复用旧设计答案**。

## 0. 执行摘要

- 在隔离分支实现了一个**可运行的统一 Agent 工具链**（7 模块、约 1.5k 行实验代码、9 个新测试），不是七个孤立 demo：`request → solver → generic compiler → real MBP transaction → 25-check validation → 2D/3D preview → quantity/cost → NL change → version/rollback`。
- 自动布局：枚举 4 个功能到 2 个空间的 14 个赋值，11 个带明确原因拒绝、3 个可行；按固定目标选出 **2 个实质不同候选**；同时生成 34 件家具并满足容量/边界/重叠等检查。**不使用 A3-1S 固定布局**。
- 交易链真实落到 MBP：初始设计 `propose → approve → commit`（169 ops，因删除旧占位/批量需 approval）；A→A-v2 自然语言修改为 **7 ops**（2 新椅子 +4关系+1meta），**回滚后精确回到 A revision**。
- 独立检查：**25 checks**（原20 + 5个显式 capacity checks），状态集合覆盖 PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE；A：11/0/2/11/1。容量阈值不再藏在 message；proposed 目标越界单独计数。
- 可视化：生成 A/B/A-v2 的 **2D SVG HTML** 和**真实 three.js viewer 3D HTML**（6.72MB/个，HUD+分区叠加+修订后同步更新），不再以事后 SVG 充当3D。
- 工程量/成本：从最终 state 计数，官方 asset_registry 参考价 + SHA/hash + 日期缺失声明 + scope + 未定价/未含项；A/B 均 23,000–58,000 元，A-v2 23,600–59,600 元（只家具软装；非工程预算；预算UNKNOWN）。
- 性能：5 次实测；初始交易中位 **768.24ms**，增量中位 **432.23ms**（1.78×），ops 169→7；但 in-memory compiler delta 75.9ms 慢于 full 43.9ms —— **不隐瞒仍然存在的编译阶段回归**；不能仅凭 ops 减少宣称所有性能提升。
- 测试：**110/110 pass**，原97不变；T1 bridge 4 + T2 9 新测试；含 CAS 并发/stale；5/5 rollback exact。  
- 自评（同一 T1 rubric、未降低门槛）：**84.5 → 89.0/100**（增加迭代、检查、可视化、成本），达到85且每项最低线；但这是 Harness 自评，**不是 ChatGPT/Human 独立通过**。

## 1. 产品现状与技术路线调查

### 1.1 入口 baseline（T2 未改 main）

- main @ d01d499：T1 交付后的 97 个原测试（T1 实验 bridge/4 tests 只在分支）。
- 在 T2 隔离分支中导入 T1 的 `harness/render/bridge` 和 3 个 baseline state 作为**历史回归对照**（不进入 main）；未导入 A3-1S 的 A/B 方案作为设计输入。
- T1 已知 8 个缺口在本轮开始时仍存在于 main；本轮 7 个 G 在隔离分支实现（G3 是自研确定性枚举，CP-SAT 未安装未试验，仍列入后续研究）。

### 1.2 frozen inputs（未改）

- `A3-2-T1 .../inputs/blind_brief.md` sha **f4b7c607…**；
- `building-facts.json` sha **d1139156…**；`unit-prices.json` sha **e096d309…**；
- T1 rubric（原样复制）：`evidence/rubric-inherited-fixed.json` sha **c5d9b696…**；
- `T2 request` 是从此 brief 派生的 **PROPOSED_TEST_ASSUMPTION**：`inputs/design-request.json`；没有把假设写成 Human-confirmed。
- 报价来源原始 `交接包/asset_registry.json` sha **1b14c7cc…**。

### 1.3 技术路线决策

- **不引入外部几何内核或 solver**：CP-SAT/Shapely/Blender/IfcOpenShell 仍不可用，当前矩形小实例可用有限枚举+透明分配；引入大内核不解决当前最大缺口。CP-SAT 作为 NEXT 研究不变，不作本轮必需。
- **不自造新内核/状态模型**：复用 existing MBP `store/ops/design/evaluateDesign`；新模块只做统一接口、自动布局、编译/差异、容量检查 wrapper、成本、预览适配。
- **所有实验写入仅在临时 copyBase 项目**（`/tmp`），分支只保存可复现脚本与 evidence，不碰生产。
- 设计ID命名空间 `a32t2.*` 与 stable ids，让 diff/rollback 可比。

## 2. 总体架构与实施决策

```
frozen brief / building facts
  → design-request.json (structured, statuses; test assumptions)                       [input]
  → layout-solver.mjs: enumerate program→space assignments; min-slack area allocation;
        catalog furniture kits -> candidates A/B (+constraints/rejections)            [G3]
  → intentFromCandidate → compiler.mjs: full ops from raw base OR state diff ops       [G2]
  → AgentToolchain (agent-api.mjs): proposal/approval/commit/revert via real MBP CAS   [G1/G7]
  → validator.mjs: 20 base checks +5 explicit capacity checks + provisional counters    [G4]
  → preview.mjs: 2D HTML/SVG + real existing three.js viewer HTML + HUD/zone overlay    [G5]
  → costing.mjs: state-derived quantities × original reference price table; scope       [G6]
  → NL change dispatcher → same compiler diff → propose/commit → history/rollback      [G7]
```

| 模块 | 职责 |
|---|---|
| `layout-solver.mjs` | 枚举空间分配、area min-slack分配、家具 kits、容量预检、不可行原因 |
| `compiler.mjs` | from base 生成 `meta/program/constraint/zone/prop`；generic `diffStateOps`（新增/删除/更新/关系） |
| `validator.mjs` | 25-checks wrapper、显式 capacity threshold checks、provisional out-of-range计数器、五种状态 |
| `costing.mjs` | 数量/单价来源/等级/未定价/未含项/预算UNKNOWN |
| `preview.mjs` | 2D SVG；由 evaluated state 临时构造 legacy spec 调既有 viewer 出真实 3D HTML + HUD/分区叠层 |
| `change-request.mjs` | 识别已冻结NL修改（experience工位+2）并找空椅位，不改变区划/其他指标 |
| `agent-api.mjs` | 统一 in-process tool interface（表见§4）、真实 MBP transaction、错误hint、history |
| `run-e2e.mjs` | 从 request 到方案/validation/cost/preview/修改/rollback 的完整可复现链 |
| `benchmark.mjs` | 5次实际交易计时、内存、目录大小、rollback；含全部原始样本 |

**权限/事务**：propose 使用现有 `withLock/CAS/baseRevision`；删除或>100 ops 触发 `requiresApproval`，由独立 `approver='experiment:evaluator-a3-2-t2'` 进行 explicit `approvePreview` 再 `commitPreview`。回滚 `revert` 只能 revert 当前 HEAD changeSet，写补偿 changeSet；旧历史不重写。
**错误可指导**：`explainError` 对 E_STALE/E_VALIDATION/E_APPROVAL_REQUIRED/E_PREVIEW_EXPIRED/E_NO_CHANGE/E_LOCKED 等给出修正建议（见§4与 tests）。

## 3. 七项能力实现情况

| G | 能力 | 状态 | 实证 |
|---|---|---|---|
| G1 | 统一 Agent API | **experimental implemented** | 22次 API 调用成功；方法列表/错误 hints；`api-usage-evidence.json` |
| G2 | 通用设计编译器 | **experimental implemented** | 初始 169 ops / intent diff 7 ops；add/update/delete/relation/constraint/param 变化单测；不再引用 A3-1S layout |
| G3 | 自动布局 | **experimental implemented** | 14 assignments→3 feasible；A/B objective最优不同；不可行请求给出E_LAYOUT_UNSAT+rejected reasons |
| G4 | 独立专业验证 | **experimental implemented** | 25 checks；5状态；容量独立；provisional out-of-range计数；无伪PASS |
| G5 | 通用2D/3D可视化 | **experimental implemented** | A/B/A-v2 2D +真实 viewer 3D HTML、HUD、zone overlay、变更后更新 |
| G6 | 工程量成本治理 | **experimental implemented** | 状态计数、price hash/日期/范围/未定价/未含/预算UNKNOWN；构造量与设备缺价单列 |
| G7 | 增量/版本/性能 | **experimental implemented；性能mixed** | 7ops、history/changeSet、rollback exact、CAS/stale；真实交易中位1.78× faster；compiler-in-memory仍慢；见§12 |

未把以上任一标为正式产品可发布；全部只在隔离分支，等待独立审查。

## 4. 统一 Agent API 与工具使用证据

`AgentToolchain` 在**一个接口**上提供：

- **读/查**：`getProject()`, `getSpaces(floorId)`, `queryObjects({type,idPrefix,where,limit})`, `queryRelations({from,to,kind})`, `queryConstraints()`, `getDesignState()`, `getPreview(id)`, `getChangeset(id)`, `getHistory()`, `resourceUsage()`；
- **设计/求解**：`solveLayout()`, `intentFromCandidate(candidate)`, `compileIntentPreview(intent)`, `proposeIntent(intent)`, `validatePreview(previewId)`, `approvePreview(previewId)`, `commitPreview(previewId)`, `rollback(changeSetId)`；
- **报告**：`getValidationReport()`, `getCostReport(priceDoc,meta)`, `explainError(e)`、capabilities 列表。

实际调用链（`evidence/api-calls.json` 22条全部成功）：`solveLayout → getProject/getSpaces → intentFromCandidate → proposeIntent → validatePreview → approvePreview → commitPreview → getValidationReport → getCostReport → [B analog] → parseChangeRequest → proposeIntent → validatePreview → commitPreview → getHistory → queryObjects/Relations/Constraints → getChangeset/getPreview → rollback`。
`api-usage-evidence.json`展示了 5 zones、zone-relations、7 constraints、history 2个 change sets、preview state `consumed` 等字段。

**错误**：`proposeIntent` 对 E_VALIDATION 返回 details + hint（tests验证无效 intent 不改HEAD）；E_STALE 的 hint “Reload...re-propose”；CAS 并发测试中两个同base preview 只允许第一个commit，第二个得到 E_STALE。所有真实提交均由 MBP execute 事务；不直接写 canonical。

**边界**：这是进程内 module API，不是网络/MCP/身份认证服务；approver 为实验内显式角色；未授权产品级认证/部署。测试覆盖了错误/陈旧/失败不污染，但没有做多主机并发。

## 5. 自动布局求解结果

**输入**：request 的5程序（area 34–60/25–40/12–30/10–25/28–29; capacities 8/12/8m/4；access programs；entrance space）。**算法**：circulation 取面积最小空间（走廊）；对其余 4 功能→2 空间的14种可能赋值；按 min-slack 均匀分配空间面积（不超 min/max）；在入口空间要求 welcome；按 zone 顺序和 catalog 尺寸生成家具（experience 4桌×2椅；lightfood3桌×4椅；retail 2展示柜+3书架；welcome2长椅；circulation空）；再按每profile目标 max 面积选择；无解给原因。**未使用 A3-1S 布局**。

- 14 assignments → 11 rejected（min/max area 不可行、entrance welcome 约束等） → **3 feasible**；
- Profiles：A = **体验主导**（experience面积最大，58.719）；B = **轻食主导**（lightfood面积最大，36.8594）。两者 assignments 实质不同：

| | A（体验主导） | B（轻食主导） |
|---|---|---|
| room1 (房间1) | lightfood, retail, welcome | lightfood, welcome |
| room2 (房间2) | experience整间 | experience, retail |
| area m² | exp58.719 / lf28.9081 / ret15.9063 / wel13.9046 / circ28.566 | exp40.3596 / lf36.8594 / ret18.3594 / wel21.8596 / circ28.566 |
| capacity | 8 /12 /8.2m /4 | 8 /12 /8.2m /4 |
| props | 34 | 34 |
| objective / tradeoff | 体验最大（北厅整间）→ 到experience跨内部门 NV | 轻食最大（36.86）+ entrance experience → 到lightfood/retail NV |

- **容量**独立已验证：experience 8工位、lightfood 12 seats、retail display 8.2m、welcome4 seats；capacity 与真实 geometry 由 evaluator 复核。位置/抽屉边界、重叠、入口1m、入口 zone 归属等 20 个原 checks均按原值。
- 无解测试：把 experience min 改100 → `E_LAYOUT_UNSAT`，message + rejected里给原因；不产生伪候选。
- 局限：矩形、同深度/沿x连续分区；家具 kit 与布局 heuristic，不是全球最优；没有设备 catalog（设备需求 UNKNOWN，不能伪造）；CP-SAT未安装未试。

## 6. 独立专业检查报告（25 checks）

`validateIntegrated` = 原 `evaluateDesign` 的 **20** checks（保持原语义）+ 追加 **5** 个显式 capacity checks：
`capacity.experience`, `capacity.lightfood`, `capacity.retail`, `capacity.welcome`, `capacity.circulation`。状态集合：`PASS / FAIL / NOT_VERIFIED / ASSUMPTION_BASED / NOT_APPLICABLE`。

| state | PASS | FAIL | NOT_VERIFIED | ASSUMPTION_BASED | NOT_APPLICABLE |
|---|---:|---:|---:|---:|---:|
| A initial | 11 | 0 | 2 | 11 | 1 |
| B | 10 | 0 | 3 | 11 | 1 |
| A-v2 | 11 | 0 | 2 | 11 | 1 |

- 所有5个 proposed area targets in-range（A/B/A-v2 均5/5），4个有阈值的 capacity `meetsThreshold:true`，circulation = NOT_APPLICABLE；**没有用ASSUMPTION_BASED冒充PASS**。
- 2/3个 NOT_VERIFIED 是真实视觉/门洞数据导致：A的入口→experience（跨2×0.9m门），B的lightfood/retail（跨内部门）——**0.9m门绝不当成1.2m**。入口1m净空仍是“朝内矩形”假设；未测门位/门扇/结构。
- **修复 T1 新缺陷**：容量阈值有独立 check（MACHINE DECIDABLE `meetsThreshold`），不再只存在 provisional指标；若 proposed target out-of-range，`summary.provisionalTargetsOutOfRange` >0、`hasProvisionalOutOfRange:true`，并且原始check仍如实 ASSUMPTION_BASED。已用把 welcome max改12的测试验证不丢事件。
- 未知/未验证仍披露：结构/MEP/现场实测/预算/设备列表等；视觉不替代验证。

## 7. 2D / 3D 可视化成果

- 2D：`evidence/preview/plan2d-{A,B,A-v2}.html`（zone+prop SVG，含25checks表、能力/状态表、修订号）。
- **3D：`evidence/preview/plan3d-{A,B,A-v2}.html`（main 仅见 manifest/链接，6.4MB×3 的 HTML 在 `a3-2-t2-exp @ baa33a12…`）**——真正由现有 `交接包/viewer/build.mjs` 离线 three.js viewer 构建，不是示意SVG。外置临时 legacy spec的 B1 1F 摆件由当前 MBP state 转换生成（按 space-name 映射，**非读取 A3-1S plan**）。每个HTML含：真实3D scene + HUD（status by status、capacity checks、areas/routes、state revision）、半透明zone叠层（同色legend）、修改后A-v2重新生成。约 **6.72MB**/个（内联 three/viewer，离线）。
- 数据一致性：每个 3D HTML 由同 revision 的 evaluated state生成；2D校验表来自同 JSON `validation-*.json`。修改 A→A-v2 后重新生成，revision/容量(10)随之更新。
- 局限：没有自动浏览器像素测试（原 T1-F05/Viewer 自动化未授权，本轮不改viewer）；3D的真实可打开已由既有 viewer build 产物（A3-1S 曾手工smoke）支持，但本轮只验证生成/内容一致，不声明截图合规；2D不是施工图。

## 8. 工程量与成本报告

`cost-A-initial/B/A-v2.json`，来源 state counts + 原始 `asset_registry` 单价表（sha **1b14c7cc…**；表本身**无生效日期**，priceDate=null/dateKnown=false，retrievedAt=2026-12-21）。

| | A | B | A-v2 |
|---|---:|---:|---:|
| props/type | 34 (5 types) | 34 (5) | 36 (5) |
| 数量 | 桌7，椅20，长椅2，展示柜2，书架3 | 同A | 桌7，椅22，长椅2，展示柜2，书架3 |
| 家具软装参考区间 CNY | **23,000–58,000** | **23,000–58,000** | **23,600–59,600** |
| unpriced | 0 | 0 | 0 |
| 预算 | **UNKNOWN** | UNKNOWN | UNKNOWN |

- 价格等级明确区分：`fixed_price`(确定价)/`reference_price`(参考价；本案5类用此)/`estimate_price`(估算；未使用)/`unknown_price`(未知价；未定价列单独)。每项含 type/qty/unit low-high/low-high/priceClass/source/scope；**所有被计项都是 reference_price，不是报价/不是合同价**。
- 预算B未提供→compliance UNKNOWN；scope明确 = 家具软装 only，不是工程预算；construction cost `NOT_AVAILABLE`（无人工/材料/机电/拆除/运输/税/设计费）；equipment `NOT_AVAILABLE`（无设备清单）；非家具量可列：floor area146.004m²，无rate，不计入合计。
- 价格覆盖：本次5类型全覆盖；若未来出现未定价类型，会进入unpriced且`total.coverage=PARTIAL`，不默认为0。

## 9. 增量、版本与回滚

真实 MBP transaction（临时 project copy）：
- 初始 A：propose **169 ops**（删除39个旧占位/批量触发 approval）、commit → **rev `rev_afe3ad7b…`**；初始 B 同样169 ops → **rev `rev_e981ff02…`**。
- 自然语言修改（原文）：`把 experience 的工位增加 2 个（至 10 个），其他指标尽量不降低；…`
  → 解析为 `{kind:increaseCapacity, programKey:experience, delta:2, targetTotal:10}`；只新增2把椅子（空北侧椅位）→ **rev `rev_c839d5bd…`**，`proposeIntent` **7 ops**，不需要 approval；其它容量不变：8/12/8.2/4→10/12/8.2/4。
- diff 操作：2 entity.create +4 relation.add +1 meta.update（revisionNote/baseRevision）；无 rebuild。changeset ops length=7。
- rollback：对同一 v2 project 的副本调用 `rollback(c2.changeSetId)` → **rev回到 `rev_afe3ad7b…`**、capacity回到8、2个新prop消失；`returnedToInitialA:true`。5/5 benchmark runs rollback exact。
- `getHistory` 记录 initial/commit/commit/revert：parentRevision/actor/changeSetId 均可追溯；旧changeset/revision不重写。
- **并发/CAS**：同base两个preview（A/B）仅第一个commit成功，第二个 E_STALE；没有部分写；错误带hint“Reload/re-propose”。**失败安全**：invalid intent propose抛E_VALIDATION，HEAD保持不变。MBP既有 lock/journal/recovery测试仍在110全通过与T1/… suite中；本轮未改其代码。
- API `getChangeset` containing ops/template/previewDigest/approval，版本与state JSON一一对应。

## 10. 完整端到端设计成果

**候选 A（体验主导）**：房间2整间亲子体验（58.719 m²，4桌8椅），房间1从西到东为轻食（28.908 m²，3桌12座）、零售（15.906 m²，2展示柜+3书架=8.2m）、welcome（13.905 m²，2长椅4座）；走廊全空。状态 rev `rev_afe3ad7b…`。
**候选 B（轻食主导）**：房间1 lightfood(36.859)+welcome(21.86)，房间2 experience(40.36)+retail(18.36)；同样34家具。状态 rev `rev_e981ff02…`。
**A-v2**：A +2 position北侧新椅子 → 10 workstations、36 props、`rev_c839d5bd…`。
- 两个候选都全覆盖、区域内/无重叠、入口几何正确、all 5 area targets in range、4 capacity met；A有2 NV路线（experience跨门），B有3 NV（lightfood/retail跨门）。无自选赢家（小目标只是工具选择自由度；最终商业选择 Human）。
- 交付了2D/3D预览、validation报告、cost、changeSet/history；所有都可复算。**不把概念设计当真实项目决策**。
- 未用A3-1S A/B答案；没有修改旧资产/结构；入口前1m只作假设；0.9m门不按1.2m。

## 11. 升级前后对比（同一题/输入/rubric）

固定 rubric（从T1原样复制、阈值不变；原件sha c5d9b696…）：需求10/空间15/多方案10/家具10/检查20/可视10/量价10/迭代15；单项最低8/12/8/8/16/6/7/12；总分85。

| 项目 | T1 初始盲测 | T1 升级后（前一轮） | **T2 本轮升级后（自评）** |
|---|---:|---:|---:|
| 需求理解 | 9 | 9 | **9** |
| 空间约束建模 | 13 | 14 | **14** |
| 多方案生成 | 8 | 9 | **9** |
| 家具设备布置 | 8 | 8.5 | **8.5** |
| 专业约束检查 | 17 | 17 | **18** |
| 可视化 | 6 | 6 | **8.5** |
| 工程量与成本 | 7 | 7 | **8** |
| 迭代与版本追溯 | 7 | 14 | **14** |
| **总分** | **75** | **84.5** | **89.0** |
| 85 gate | 否 | 否（84.5） | **自评达到（89.0）** |

- 相对T1 after +4.5：G4 capacity/out-of-range、G5真实3D、G6成本治理；T1末 84.5 -> T2 89.0。
- **自评不冒充独立审查**；这是同一Harness按固定rubric的自评；ChatGPT/Human 尚未复核。分数只用于内部决策准备，不是合规/商业验收。
- T1 baseline 75 与 T1 after 84.5 的此前证据在 `交接包/docs/A3-2-T1_2026-12-21/evidence/`（main 保留）；T2 scores `evidence/t2-scorecard.json`。

## 12. 性能、可靠性与回归测试

**5次重复真实交易（all samples `evidence/bench/t2-benchmark.json`；不是只挑最好）**
- 初始 A propose 中位**232.414ms**；approve+commit 501.718ms；初始合计中位**768.24ms**（p90 784.032）；
- A→A-v2 delta propose 216.475ms + commit193.143 → **432.226ms**（p90 435.312）；169→7 ops；**median total 1.777× faster**。
- `getValidationReport` 25.629ms；`getCostReport`25.507ms；rollback251.947ms。5次 rollback **全部exact**。
- 3D build116.862ms、HTML 6,721,817B；2D/3D gen one run/一个示例；
- 资源：原始 state目录3,202,456B → initial 4,414,135B (+1,211,679B) → delta后4,588,047B (+173,912B，约+3.9%)；进程 heapUsed delta中位30.3MB（含缓存/数组，粗略，不是稳定测量）。
- **不可只报ops**：同一T2 `compileIntent` in-memory full=43.91ms vs delta=75.90ms（7次中位）——**编译阶段delta仍比full慢**；T1同样问题的延续。实际transaction总时长delta更快是因为少写shard/少ops/没有审批；但本轮未把“编译算法”优化到比full快。故：real transaction结果好，但in-memory delta是遗留回归，不宣称全面性能成功。
- **tests**：`evidence/tests.tap` = **110 tests /110 pass /0 fail**；原97不变 + T1 bridge4 + T2 9。T2 9 tests cover solver/unsat、compiler diff、五种状态/25checks/out-of-range、API tx/history/cost、NL delta+rollback、CAS并发、失败不污染、2D/3D证据。
- **failure rate**：22 API calls e2e 0异常；主要concept check没有formal FAIL；每方案2/3条 NOT_VERIFIED + 11 ASSUMPTION_BASED；这属于**未验证/假设**，不伪装0失败。异常注入/恢复/lock由既有MBP tests 覆盖，本轮全跑。
- 集成no regression：现有97 tests全数通过；无修改原src文件；所有新代码在 examples/a3-2-t2 + test21。

## 13. 未解决问题与风险

- **真实数据**：无现场实测/控制点；无 wall/slab/column/beam/结构；无MEP/消防/无障碍；门位仅viewer假设、门洞0.9m与1.2m冲突（内部门）仍导致多条路线 **NOT_VERIFIED**；入口swing未知；不具法规/施工/采购意义。
- **需求假设**：所有面积/容量是 PROPOSED_TEST_ASSUMPTION；预算B未知；实际运营/客户/设备/品牌/许可未确认。
- **G3布局**：只支持矩形/单层/线性分区，无旋转变体/复杂几何；家具 kit 固定，没有设备/舒适性优化；CP-SAT未安装未测，不宣称它的效果。
- **性能**：in-memory delta编译慢于full；真实交易加速来自写入少和approval跳过，不是编译高效；未做多主机/多线程并发；无生产级身份认证。
- **G5**：3D HTML生成成功且来自既有viewer，但无自动化截图/像素回归，文件大（6.7MB），没有三视角/VR/移动端；不能作为合规图。
- **G6**：静态价表无生效日期、不是报价，设备/施工/人工/机电/税费/运输等缺；成本不能做预算符合性；无equipment catalog。
- **G2 API**：进程内实验接口；namespace `a32t2.*` 与 `a3-1s` design schema兼容但非正式契约；不属于main产品API；权限/审批仅experiment。
- **其他**：原 findings未关闭；本轮未动旧JSON/469dirty；A3-1S A/B未被引用；未做正式main合并或部署；未启动A4/A2-1/A2-2/Viewer重构。评分仅自评。

## 14. 当前产品能力边界

**本轮实验环境已证明可做**：从结构化brief/原始space事实生成2个可行不同布局；自动决定zone/area并生成家具kit；通过统一进程内API读取/查询/求解/编译/预览/验证/成本/提交/历史/回滚；真实MBP CAS事务和审批；25项机器判定check及五状态；真实3D viewer预览；版本链精确rollback。

**当前尚未具备/不可宣称**：
- 生产级认证/联网Agent API、多用户权限、MCP/Agent API服务；
- 通用非线性建筑设计/非矩形/复杂结构；真实机房/材料/成本；法规合规；
- 全自动自然语言→plan（本轮只对一个冻结修改模式 deterministic parse，初始request由Harness结构化）；
- 独立于Harness的自评分/人类评审；正式主线集成（未合main）。

## 15. 正式主线集成建议与授权边界

**建议：暂不自动合并 main。** 先让 ChatGPT 审查本报告/证据，再由 Human 决定集成范围。若批准，建议按此顺序：
1. **先合 G2 compiler + G4 validator + G6 costing 的通用部分**（非场景化、测试覆盖；保持旧97 tests；不要带入旧A3-1S scenario常量）。
2. **API层**以 G1 wrapper 的函数接口作为原型重构进核心（不要直接照搬实验 `/examples` 文件，需正式命名/错误契约/权限）；MCP/网络服务仍不在本轮授权。
3. **G7 增量**先采用现行真实MBP事务；保留当前 `in-memory delta slow` 作为待优化；合入前需优化并回归。
4. **G3 solver**先维持隔离研究：做 OR-Tools CP-SAT 小规模对拍，比较非矩形/多目标后再决定是否纳入；不要把自研枚举直接当正式 solver。
5. **G5** 3D先用existing viewer adapter；大文件/无像素回归问题解决后再考虑主线；不重构 Viewer。
6. 成本价表治理（有效期/来源/设备/施工）需后续独立任务。

**授权边界维持**：本轮只在隔离分支开发/实验；不改生产Vena JSON、不清理469dirty、不改真实门墙/结构/旧家具处置、不把 A/B 改正式方案、不合并main、不生产部署；不启动 A4/A2-1/A2-2/Viewer重构。**结束状态：Round `SELF_REVIEW_PASS`；设计能力自评89/100达到固定门槛（待独立审查）；正式主线集成 `BLOCKED_BY_HUMAN_DECISION`；现场真实校验 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；生产开发/部署 `NOT AUTHORIZED`。**

---

## 证据与复现索引

- `inputs/design-request.json` — structured request from frozen brief; source hashes
- `evidence/t2-scorecard.json` — T2 self-score; `evidence/rubric-inherited-fixed.json` — unchanged rubric
- `evidence/goals-status.json` — G1–G7 status + limits
- `evidence/solver-result.json` — 14 assignments, 3 feasible, selected A/B; rejected reasons
- `evidence/e2e-summary.json`, `evidence/api-calls.json`, `evidence/api-usage-evidence.json`, `evidence/history-A-after-v2.json`, `evidence/changeset-A-v2.json`, `evidence/rollback-result.json`, `evidence/history-rollback-copy.json`
- `evidence/state-{A-initial,B,A-v2}.json`, `evidence/validation-*.json`, `evidence/cost-*.json`
- `evidence/preview/plan2d-*.html`, `plan3d-*.html` (3D real viewer; ~6.7MB each)
- `evidence/bench/t2-benchmark.json`, `evidence/bench/compiler-inmemory.json`
- `evidence/tests.tap` (110/110)
- code only `a3-2-t2-exp`: `mbp/examples/a3-2-t2/*.mjs`, `mbp/test/21_a32t2_toolchain.test.mjs`; T1 code/tests imported for regression only.
- replication: `node mbp/examples/a3-2-t2/run-e2e.mjs`；`node --expose-gc mbp/examples/a3-2-t2/benchmark.mjs`；`node --test mbp/test/*.test.mjs`（experiment branch）。
- 数据保护复核：旧Vena JSON sha `69c7f89b…7566`；original worktree 469 dirty 未改。
- **main交付范围**：仅 A3-2-T2 docs/evidence/state/handoff；实验代码与完整state/3DHTML留在 `a3-2-t2-exp` 分支；见 `DELIVERY_SCOPE.md`。
