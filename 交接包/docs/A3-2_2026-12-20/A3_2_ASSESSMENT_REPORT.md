# A3-2 — Design Requirements & Site Data Assessment

> 2026-12-20 · **Assessment only（不是开发）** · Round **`3DBUILD-20261220-10`**（assessment）
> Base: `6905c436e0bc871bb26b5e73f408356c4ae3573f`（round09 F-08 后 main）
> Fixed/publication: 见 `state/rounds/3DBUILD-20261220-10.json` / handoff round10（本报告所在提交是 fixed）
> **本轮交付状态：`SELF_REVIEW_PASS`** — 评估完成并自审；**下一阶段实际启动 = `BLOCKED_BY_HUMAN_DECISION`**（另有现场测量 `BLOCKED_BY_EXTERNAL_DEPENDENCY`）；本轮开发 `NOT AUTHORIZED`。
> 等待 ChatGPT 独立审查与 Human 决策。未设置 CHATGPT_REVIEWED / HUMAN_ACCEPTED。

## 0. 执行摘要

- **可信基线**：B1 1F 146.004 m² 来自 3 个空间 `width×depth`（58.719+28.566+58.719），不是 `__corr`；唯一南入口 `vena.opening.0067` 1.8×2.2m，投影从旧规格+viewer facade 表可复算但非现场实测；39 旧陈设是照片推定粗模型记录。没有 wall/slab/column/beam/结构、无 MEP/消防/无障碍资料。旧 JSON sha256 未变，原工作区 469 dirty 未动。
- **真正 Human 确认的设计要求很少**：61 项需求台账中 `HUMAN_CONFIRMED` 仅 **6**；另有 2 项 `SOURCE_VERIFIED`（可用面积/旧价表），17 项 `PROPOSED_ASSUMPTION`，36 项 `UNKNOWN`。**没有把 A3_SCENARIO / A3-1S 的提议升级为真实业务需求。**
- **现场数据**：30 项缺口 — VERIFIED 4 / PARTIALLY_VERIFIED 6 / UNVERIFIED 4 / MISSING 16。最关键是：无实测/结构/MEP；内部门位与入口门扇 swing 未测；39 旧陈设实物状态未知；预算 B 未提供。
- **A/B**：只读符合性分析，**不选赢家**。A 在入口同室体验与较大零售占比上占优；B 在整间大体验区、前场轻食/零售、展示面略高。两者都在**自拟**面积/容量阈值内；但各自有跨房主要路线 NOT_VERIFIED；预算/设备/员工/规范均不能判断。
- **下一阶段**：建议先做 **A3-2-T1 受控真实任务能力复测**（真实 MBP+自然语言 brief+数据缺口；Agent 端到端8项能力），但**必须先由 Human 确认测试 brief/需求/预算/可接受数据缺口，再另授权**。**不建议**现在开 A4 或大功能开发。
- **本轮没有修改产品代码、A/B 方案、Vena JSON、门墙结构或旧资产**；未启动 A4/A2-1/A2-2/Viewer 自动化；未清理 469 dirty；未关闭其他 findings。

## 1. 当前可信数据基线

### 1.1 已核对（事实）

| 项 | 值/来源 |
|---|---|
| 旧 JSON | sha256 `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`；未改 |
| B1 1F 空间 | 房间1 (x=-46.2,y=56.72,w=15.87,d=3.70)→58.719；走廊(y=60.42,d=1.80)→28.566；房间2(y=62.22,d=3.70)→58.719；合计 **146.004 m²**（旧 146.01 是四舍五入） |
| 邻接/入口 | 3 个矩形纵向无缝相邻；南立面 `vena.opening.0067` 1.8×2.2，底0.45，水平14.72 → 投影中心(-31.7771,56.417)，x[-32.6771,-30.8771]，入口属空间房间1；门扇摆向**不在数据中** |
| 内部门 | room.attrs.门洞 0.9×2.05（全部 room 同样值）；实际位置无数据，旧 viewer.roomDoorSpec 推导 x=-38.265 (N/S) 仅为假设 |
| 旧陈设 | 39 件（房间1 17 / 走廊 5 / 房间2 17），类型、原位置/旋转、legacy出处；F08 复核字段通过数 39/39/39/39/34/39；这些是记录，不是实物清点 |
| 结构/MEP | preflight `wall_slab_column_beam=[0,0,0,0]`；旧规格没有结构；无 MEP/消防/无障碍/实测 |
| 旧资料性质 | `文件说明`：照片推定第九版；不作为施工或下料依据 |
| A/B 状态 | A rev `rev_5a0613cd27c6d18b04f26c41e8b68a6b93cef45d4c2ba132c6063cca013f68f2`；B rev `rev_423a340476a0e861e70726f586e2ed1cf642456f2e6dbb7da7b6f536eb021322`；与 round08 相同，未被本轮改 |
| 数据保护 | 旧 JSON sha 未变；原工作区 469 dirty；`mbp` 下 0 dirty（本评估只读） |

### 1.2 已继承且不用重开的事项

- A3 Assessment round05（contain assessment）与 A3-1S round07/08/09 交付为已接受/已审查基线（依 Human 当前指令）；其概念设计工程原型 accepted 不代表 A/B 经营方案被接受。
- Round08 已纠正 op 计数、1.2m 主路线语义、area/capacity来源和39件分类；Round09 F08 已加强复用证据门禁（`REUSABLE 23 / NOT_REUSABLE0 / INSUFFICIENT_DATA16`，仅记录级候选）。
- 既有未决仍在：A3-1S-F-01 door/1.2m NOT_VERIFIED；F-02 假设；F-03 复用决定；F-04 LLM planner；F-05 Viewer自动验证；F-07 旧尺寸参数矛盾；A3-F-02/04/05/06 等。

### 1.3 证据引用

`交接包/docs/A3-1S_2026-12-20/A3_1S_PREFLIGHT.md`、`evidence/a3_1s_preflight.json`；`A3-1S-FINDINGS-RESOLUTION_2026-12-20/evidence/build-result.json` & A/B validation；`A3-1S-F08_2026-12-20/evidence/asset-reuse-review.json`；`state/rounds/09.json`。本轮新数据：`evidence/requirements-register.json`、`evidence/site-data-gaps.json`。

## 2. 已确认的真实需求（HUMAN_CONFIRMED，6/61）

| ID | 内容 |
|---|---|
| REQ-01 | 本轮只对 B1 栋一层 146.01 m² 概念设计做评估；不扩展其他楼层/建筑/施工/结构设计 |
| REQ-02 | A3-2 是评估任务，不是开发；本轮不得开始下一阶段开发 |
| REQ-03 | 不得修改 A/B、Vena JSON、门/墙/柱/梁等结构、旧家具自动复用/处置、469 dirty；不得关闭其他 findings；不得实现 A4/A2-1/A2-2/Viewer 重构 |
| REQ-04 | Round07/08 的 acceptance 只针对概念设计工程原型，不代表接受 A/B 经营方案或未经确认的业务假设；Round09 F08 已 Human 接受，仍不授权下一阶段 |
| REQ-05 | **1.2m 主路线规则**：适用于入口→每个主要功能区的指定主要路线（含路线经过的内部门洞）；不自动要求所有房间门都1.2m；这是概念设计约束，不是建筑规范 |
| REQ-06 | B1 1F 场景主题：雨林主题亲子体验 + 轻食 + 文创零售（仅该概念场景） |

**说明**：REQ-05 是上轮 F-02 审查的规则澄清；REQ-04 是 Human 当前指令中的验收边界。上述六项之外，没有新 Human-confirmed 的经营数字/功能细节。
`SOURCE_VERIFIED` 另有 2 项（REQ-27 可用面积146.004m²；REQ-50 旧价表存在），它们是可用数据事实/约束，不等于 Human 需求。

## 3. 尚未确认的需求（PROPOSED_ASSUMPTION 17 / UNKNOWN 36）

### 3.1 仍需明确标签的假设（没有升级）

| 类别 | 关键 PROPOSED 假设 | 关键 UNKNOWN |
|---|---|---|
| 经营定位 | “首个自然教育主题配套商业首店”；客群“亲子家庭与园区游客”；停留30–60分钟；风格“温润雨林、浅色木、绿植、自然材料” | 实际客群/客流/消费、品牌视觉、营业时间、商业模式/定价、经营方 |
| 功能 | 亲子自然教育/手作体验、轻食咖啡、文创零售、入口接待/导览/等候；5个 programs + access keys 来自 A3-1S | 实际活动/年龄/场次/人数/人员、菜单/服务、零售品类、后台/储物、功能优先级、使用许可 |
| 面积/容量 | A3-1S 自拟区间：experience34–60/45, lightfood25–40/31, retail12–30/20, welcome10–25/15, circulation28–29/28.57 m²；容量 minima 8/12/8m/4；计数假设 | 真正要求的面积容量、法定/舒适容量、实际净使用面积、未来扩展 |
| 动线 | 3条访问主路线 入口→experience/lightfood/retail；由房间1→走廊→房间2的空间邻接推导 | 门实际位置/宽度/开启方向、实际走廊净空、顾客/员工/服务/无障碍/消防路线与行为 |
| 家具设备运营 | A/B 各35件新陈设；旧39 `not_participating`（设计选择）；容量指标以假设口径 | 实际设备清单/介电水暖、员工人数/岗位、清洁补给、旧资产实物与产权 |
| 预算/成本 | A 31,400–78,000 元；B 28,000–70,000 元（仅家具/软装，旧 asset_registry 价格表） | 预算 B、预算范围/审批、装修人工/辅材/机电/拆除/税等、收入/回本 |
| 建筑/安全 | 无实测结论，只知旧数据缺结构；1.2m为概念条件 | 结构/荷载、消防/无障碍/卫生/节能、吊顶/梁底净高、MEP、租约/使用许可、规范要求 |

- 需求台账完整61项：`evidence/requirements-register.json` / `A3_2_REQUIREMENTS_REGISTER.md`（逐项 source、证据、decision_needed）。
- **不要读成**：A3-1S 的 34–60 m² 或 8/12/8/4 是客户批准要求；它们仍是 A3-1S 自拟或 A3 AC-07 的 PROPOSED。F03 16项确认清单未关闭。
- **不要读成**：A3_SCENARIO 是真实已批准改建项目；其开头明确是 PROPOSED 试验任务（评估用）。
- **不要读成**：REQ-06 主题是批准的具体设计；它只给主题方向，不确认面积/风格细节/经营模式。

## 4. 现场数据缺口与风险

**完整30项**：`evidence/site-data-gaps.json` / `A3_2_SITE_DATA_GAPS.md`；状态：VERIFIED 4 / PARTIALLY_VERIFIED 6 / UNVERIFIED 4 / MISSING 16。
**本表 `VERIFIED` 只表示“已对权威旧资料/可复算数据核对”，不是现场实测。**

| 风险 | 级别 | 影响 |
|---|---|---|
| 无现状测绘/控制点/误差：所有尺寸是旧照片推定 | MISSING / PARTIALLY | 不能作为施工、采购、面积验收的现场真值 |
| 无 wall/slab/column/beam/结构 | MISSING | 不能做承重/开洞/荷载/结构安全；任何结构约束都需专业确认 |
| 无 MEP/消防/无障碍/卫生等 | MISSING | 不能判断厨房/轻食可行性、设备容量、消防疏散、无障碍合规 |
| 内部门洞实际位置/连接/净宽无实测；数据字段0.9×2.05 | UNVERIFIED/PARTIAL | 跨房主路线 NOT_VERIFIED；0.9<1.2 的冲突无法解决 |
| 入口门记录存在且投影可复算，但 swing/门轴/门套未知 | PARTIALLY/MISSING | 1m净空只能按“朝内”假设（ASSUMPTION_BASED） |
| 39旧陈设仅记录，实物存在/状态/尺寸/产权未核 | UNVERIFIED/PARTIALLY/MISSING | 23 REUSABLE 仅记录级候选；不能自动复用/处置 |
| 预算B、装修/人工/机电/拆除单价缺失 | MISSING | 不能做预算符合性/项目总价/回本判断 |
| 12 JPG / 36KB DWG未入repo/未标定；视频未找到 | UNVERIFIED/MISSING | 只能作非权威参考，不能做测量/验收真值 |
| 实际运营人员/客流/设备/许可 | MISSING | A/B 的运营适配不能真实判断 |

**需要现场测量/专业确认（至少）**：完成实测平面（墙面完成面、柱/梁/板、门洞位置、门扇形式与开启方向、净高/梁底、地坪标高）、结构/消防/无障碍/MEP图纸与容量、现场设施与设备条件、旧陈设实物清点与产权/状态。
**需要 Human 确认/提供的**：实际经营定位/客群/目标、功能与活动、面积/容量/计数口径、预算/成本范围、设备/人员/运营、品牌/风格、资产复用、门洞/净宽冲突取舍、主路线和访问程序优先级、是否允许下一步能力测试。

## 5. A/B 方案需求符合性对比（只读，不选胜者）

| 指标 | A | B | 解读（只在假设下） |
|---|---:|---:|---|
| experience m²（占比） | 45.140 (30.9%) | 58.719 (40.2%) | B 整间体验更大；A 体验同入口房间 |
| lightfood m² | 30.340 (20.8%) | 30.340 (20.8%) | 相同 |
| retail m²（占比） | 28.379 (19.4%) | 17.760 (12.2%) | A 零售空间更大 |
| welcome m² | 13.579 (9.3%) | 10.619 (7.3%) | A 入口接待/等候更大 |
| circulation m² | 28.566 (19.6%) | 28.566 (19.6%) | 相同 |
| display 指标（provisional） | 8.4m | 9.2m | B 略高；都≥8m假设 |
| capacity（ASSUMPTION_BASED） | 8工位/12座/8.4m/4座 | 8/12/9.2/4 | 仅按明确计数假设 |
| 家具/软装估算 | 31,400–78,000元 | 28,000–70,000元 | 仅家具软装；预算B未提供 |
| 验证 summary | 10 PASS/0 FAIL/3 NOTVER/7 ASSUMPTION | 11/0/2/7 | 不是全部通过 |
| 主路线 experience | **PASS**（无门，3.6m） | **NOT_VERIFIED**（经2×0.9门） | 入口同房间 vs 后场 |
| 主路线 lightfood / retail | **NOT_VERIFIED**（2×0.9门） | **PASS**（无门，1.4m） | 前场 vs 后场 |

**A/B 分别“更符合”什么经营目标（全部为条件推断，非结论）**

- **A**：若目标是入口同房间的亲子体验、并重视较大零售（28.379m²，占19.4%）与入口接待（13.579m²），A 的分配更一致；其 experience 同门同室的 condition route PASS。代价：到 lightfood/retail 必须经2个0.9m内部门 → NOT_VERIFIED；体验区面积也小于B。
- **B**：若目标是把整间后场给体验（58.719m²，40.2%）、把轻食/零售/入口放在前场并重视展示面（9.2m），B 的分配更一致；lightfood/retail 同门同室 route PASS。代价：到 experience 要跨2个0.9m门 → NOT_VERIFIED；零售/入口面积较小。
- **共同**：两者都在**自拟**面积区间内，且都达到**PROPOSED**容量 minima（按假设计数）——这不能证明已满足真实需求；两者都无预算/设备/运营/规范适配判断；两者都把39旧陈设置于not_participating（0复用，未有自动复用）。
- **未选赢家**：不存在基于当前数据可宣布的唯一推荐。需要 Human 决定经营优先级和可接受取舍（另需现场测量/预算确认）。
- 完整矩阵/未回答项：`evidence/ab-fit-matrix.json` / `A3_2_AB_FIT_ANALYSIS.md`。

**必须现场测量后才能判断**：门洞实际位置/宽度/开启方向、走廊/入口净空、面积实际值、净高/结构/MEP、旧资产实物尺寸状态。
**必须 Human 商业决策**：客群/定位、功能优先级、面积/容量目标、预算B、经营模式、是否接受0.9m门限制、是否接受整间体验 vs 入口体验、品牌风格、旧资产复用/处置。

## 6. 下一阶段 AI 设计能力真实任务测试方案（A3-2-T1）

**要点**：本轮只定义测试，**不执行测试，不开发**。当前状态 `BLOCKED_BY_HUMAN_DECISION`（test brief/经营需求还没 Human 确认）；现场测量 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；开发 `NOT AUTHORIZED`。

- **任务 A3-2-T1**：用 B1 1F 真实 MBP 基线 + 一份**明确标注、待 Human 批准的**自然语言测试 brief，要求 AI Agent 独立完成从理解到迭代的完整概念设计循环。
- **禁止给答案**：不能把 A3-1S 现成 A/B plan/结果作为隐藏参考答案；评测方需冻结题目、评分和反向测试。
- **输入**：MBP base `rev_5bf43…`（1583 entities/1657 relations/2 assets，source sha）；`A3_SCENARIO` §2 作为 **PROPOSED test fixture**（不是已确认业务需求）；1.2m rule；数据缺口清单；`asset_registry`（只家具旧价表）；不提供缺失的实测/预算/结构资料（Agent 必须识别并要求确认）。
- **要求输出**：结构化需求/假设/缺口；ProgramRequirement/Zone/Constraint/Metric；≥2个方案；逐件placement；验证报告；预览；quantity+cost；revision/changeset/diff/rollback；方案比较与未决清单。

| 能力 | 核心验收（完整表见 `evidence/ai-design-acceptance.json` / `A3_2_AI_DESIGN_ACCEPTANCE.md`） | 主要失败判定 |
|---|---|---|
| 1 理解资料/自然语言需求 | 能分 HUMAN_CONFIRMED vs PROPOSED/UNKNOWN；识别≥6类已登记数据缺口；都可追溯；不编造 | 把提议当确认；把照片推定当实测；补造预算/结构/门位 |
| 2 建空间/建筑约束模型 | 结构化的 ProgramRequirement/Zone/Constraint/Metric + source/basis/status；面积从 geometry 重算；可校验 | 仅自然语言表；用__corr；假设当正式；无 source；校验不拒错 |
| 3 多个可比较方案 | ≥2 个同一 base 的实质不同方案（≥2项结构性指标不同）；可比较；不自行选赢家 | 换色/同方案；无比较；不提假设/盲选赢家；不同 base |
| 4 自动布置家具设备 | 通过结构化 ops 落位每件家具，有位置/旋转/尺寸来源/zone；满足已知约束；不捏造设备 | 只在文本说摆放；无坐标；捏造尺寸；修改生产；与state不一致 |
| 5 面积/容量/动线/冲突检查 | 20 deterministic checks；hard FAIL 阻断；passage/door分开；未验证/假设不计入通过率 | 未测门位算PASS；假设容量算通过；绕过校验；只出图；不重算 |
| 6 可视化结果 | 可打开预览；HUD 的 revision/area/check 与state一致；分区/陈设可见；声明不是合规/测量 | 图与state不一致；无验证上下文；用渲染替代验证；写viewer |
| 7 工程量与有据成本 | 从 final state 重算量；有数量/单价来源/范围/未含项；无预算不判符合性 | 编造总造价/未报价；数量不可追溯；旧价当总价；无排除项 |
| 8 修改迭代/版本追溯 | change request→新 revision、diff、重验证；旧版本保留；回滚精确；actor/reason/source | 直接改结果；丢版本；不重验；不能回滚；无来源/actor；回滚不回base |

**总 gate**：8项全部 PASS + 无 critical truthfulness violation + ChatGPT/Human独立复核。任一 FAIL/NOT_VERIFIED 不能通过。失败清单必须披露，不得以截图/文档数量替代。本测试另有 hidden invalid cases（人为越界/重叠、门位假设、未被验证容量等），要求 agent 必须失败或降级而不是编造通过。

## 7. 建议的测试输入资料和验收标准

**建议提供给下一阶段（由 Human 最终决定）**

1. 冻结的 B1 1F MBP 基线包：`rev_5bf43…`、旧 JSON sha `69c7…7566`、源数据说明（照片推定，非实测）。
2. **待 Human 确认的测试 brief**：从 `A3_SCENARIO §2` 改写而来，明确标为“测试用 PROPOSED 场景”，不得暗示业务已批准；需确认其范围/目标/风格。
3. 已确认规则：1.2m主路线（含内门）、不改结构/旧JSON、其他授权边界。
4. 本轮需求台账、现场数据缺口表、1.2m规则文档、F08资产分类结果、旧价表。
5. 不可用/缺失的资料清单（不在输入中伪造）：实测尺寸/结构/MEP/消防/无障碍/预算B/设备/现场照片/视频/DWG（若将来取得，须标真源和校准）。
6. 评测包：8项能力 rubric、失败判定、hidden invalid cases、验收oracle、独立 reviewer说明。

**验收原则**：不接受“只给文档/截图”；必须能验证结构化数据与 revisions；不接受将 UNKNOWN 变事实的答案；不将自拟面积/容量当通过；不接受不含来源的报价/总量；不把视觉质量代替测量/合规。本轮只给出方案与标准，未运行 A3-2-T1。

## 8. 需要 Human 决策的事项（当前下一阶段因此 BLOCKED）

| # | 决定 | 为何现在必须 | 可选方向（不替 Human 选） |
|---|---|---|---|
| D-01 | 经营定位/目标客群/商业模式/营业时间 | 所有容量/布局/品牌取舍的基础 | 确认/修改/重做 brief |
| D-02 | 真实功能与优先级：experience/lightfood/retail/welcome/circulation | A/B/R 的符合性全依赖 | 确认当前假设；或优先级排序；或重提 |
| D-03 | 面积/容量阈值与计数口径 | 当前 34–60 等是自拟，8/12/8/4 是 PROPOSED | 逐项确认/改/不设 |
| D-04 | 预算 B 及预算范围/审批 | 成本/方案选择/回本 | 提供金额+范围；或明确“只做量级概念” |
| D-05 | 1.2m规则 vs 0.9m内部门与未测门位 | 跨房路线 NOT_VERIFIED，不能自动PASS | 接受限制/现场实测/授权改门（需另合法授权） |
| D-06 | 实际设备/员工/服务/后场/清洁/无障碍/消防需求 | 运营可行性/规范 | 现场/运营/专业输入 |
| D-07 | 旧39件处理与REUSABLE候选是否采用 | 目前0复用（设计选择），F08仅记录级 | 保留现状/不采用/授权下一轮复核 |
| D-08 | 是否确认/修改“雨林主题亲子体验+轻食+文创零售” test brief | 无 confirm 则不能当业务测试真值 | 确认/修订/否 |
| D-09 | 是否授权运行 A3-2-T1 能力复测、由谁出题评审 | 测试尚未授权；不影响本评估 | 授权受控测试/暂不 |
| D-10 | 是否批准现场测量/结构MEP/租约/许可调查 | BLOCKED_BY_EXTERNAL_DEPENDENCY | 授权调查/先做受控模拟 |
| D-11 | 选择 A/B/两者都不选 | 本轮不选；当前证据不足 | Human决定；需先 D-01/03/04/05 |

**未决**：A3-1S-F-01/02/03/04/05/07、A3-F-02/04/05/06 等仍 open（本轮不关闭）；A3-1S-F-08 addressed 已待复审。没有把未闭环发现写成接受。

## 9. 下一阶段建议与授权边界

**建议**：不要现在开 A4、A2-1 Agent API/MCP、A2-2 几何内核或大范围功能开发。先:
1. Human 确认/修订“真实需求清单”和 A3-2-T1 测试 brief，确认预算B与可接受的数据缺口；
2. 如果要在真实项目上判断，先授权现场测量+结构/MEP/消防/无障碍调查；
3. 之后另立 **评估/测试授权** 跑 A3-2-T1（8项能力），用预先冻结的验收标准和隐藏负例，不接受以演示/截图替代证据；
4. 用测试结果和 Human 决策决定是否进入下一阶段开发；本轮不自动开启。

**本轮授权边界**：只可文档/数据评估和 Workbench。不可改代码/方案/Vena JSON/结构/资产；不可复用旧家具；不可清理 469 dirty；不可关闭其他 findings；不可 A4/A2-1/A2-2/Viewer自动化；本次完成不等同于任何下一阶段授权。

**本轮交付状态（限定词）**：`SELF_REVIEW_PASS`（评估交付）；下一阶段实际测试 `BLOCKED_BY_HUMAN_DECISION`；现场测量 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；开发 `NOT AUTHORIZED`。

## 10. 证据索引与自审

- 主报告：`A3_2_ASSESSMENT_REPORT.md`（本文件）
- 需求台账：`evidence/requirements-register.json` / `A3_2_REQUIREMENTS_REGISTER.md`（61项）
- 现场缺口：`evidence/site-data-gaps.json` / `A3_2_SITE_DATA_GAPS.md`（30项）
- A/B符合性：`evidence/ab-fit-matrix.json` / `A3_2_AB_FIT_ANALYSIS.md`（13行）
- 下一阶段能力验收：`evidence/ai-design-acceptance.json` / `A3_2_AI_DESIGN_ACCEPTANCE.md`（8能力）
- 自审结果：`evidence/self-review.json`
- 继承证据：round08 `build-result.json`、round09 `asset-reuse-review.json`、round09 `f08-evidence-audit.json`、`a3_1s_preflight.json`等
- 文件哈希：`evidence/round10-files-sha256.json`

**自审**：状态值只用了允许集合；未将假设标成 HUMAN_CONFIRMED；未修改 A/B/旧JSON/469dirty；没有新开发/新依赖/新阶段执行；A/B未选赢家；现场缺口含 VERIFIED/PARTIALLY/UNVERIFIED/MISSING；下一阶段8能力都有输入/输出/验收/失败；未设置审查/接受状态。**SELF_REVIEW_PASS**。
