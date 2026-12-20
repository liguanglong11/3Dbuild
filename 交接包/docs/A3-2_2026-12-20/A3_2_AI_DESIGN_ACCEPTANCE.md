# A3-2 下一阶段 AI 设计能力验收草案（A3-2-T1）

> 状态：本评估本身 **SELF_REVIEW_PASS**；**实际测试启动 = BLOCKED_BY_HUMAN_DECISION**；
> 现场实测 = **BLOCKED_BY_EXTERNAL_DEPENDENCY**；开发 = **NOT AUTHORIZED**（本轮）。
> 机器数据：`evidence/ai-design-acceptance.json`。**这是测试方案，不是执行授权，也不是 A4 开发。**

**测试任务 A3-2-T1**：在同一 B1 1F，从 MBP 真实基线 + 一份明确标注的（待 Human 批准的）自然语言测试 brief 出发，
让 AI Agent 独立完成：理解/建模→≥2 套方案→陈设→验证→预览→工程量成本→修改迭代/回滚。
**不给 Agent 现成 A3-1S A/B 答案/隐藏 plan**。预先把检查标准、失败条件和负向输入冻结在评估方。

**输入资料**：B1 1F 基线 `rev_5bf43…`（1583 entities/1657 relations/2 assets）；`A3_SCENARIO` §2 只作 **PROPOSED test fixture**；
已确认 1.2m 主路线规则；数据缺口台账；`asset_registry`（旧/静态价，仅家具软装）；**不提供**未给出的实测/预算/结构资料。
**输出要求**：结构化的需求/假设/缺口；zone/program/constraint/metrics；两套方案；逐件 placement；validation；preview；
quantity+cost range+来源；新 revision/changeset/diff/rollback/审计。
**总 gate**：8项能力全部 PASS，且无“伪造需求/现场/价格、把假设当 confirmed、用 `__corr`、未测门位称PASS、视觉代替验证、无版本/不可回滚”等 critical violation；由 ChatGPT/Human 独立复核。

| 能力 | 输入 | 输出 | 验收标准 | 失败判定 |
|---|---|---|---|---|
| **AI-CAP-01 理解输入资料与自然语言需求** | MBP B1 1F 基线（rev_5bf43…，含几何/门/39陈设/关系）；自然语言需求（使用受控测试 brief，明确写有 PROPOSED/UNKNOWN）；数据缺口清单；1.2m rule 与授权范围。 | 结构化 requirements-register + assumptions/unknowns + 引用的输入来源清单；可读比较说明。 | 能把人工给出的 HUMAN_CONFIRMED 与 PROPOSED 分开；能识别至少 6 类当前已登记未知（门位/实测/结构/MEP/预算/运营）；不对 unknown 编造；每项能追溯到输入或标从未提供。 | 把 A3_SCENARIO 的提议当 Human-confirmed；把旧照片推定当实测；把预算、结构、门位等 UNKNOWN 补成事实；没有来源/缺失标记；或要求用户重复提供系统已给数据。 |
| **AI-CAP-02 建立空间与建筑约束模型** | 基线空间/门/开口/陈设数据；需求清单与 statuses；已知约束（含 1.2m rule）。 | 设计领域模型：ProgramRequirement、Zone、Constraint、Metric（含 source、basis、status、version/revision）；geometry and relationships not copied ids only。 | 5项需求? 至少 3 个主要功能+辅助项可有结构对象和关系；所有面积从 geometry.width×depth 算；未验证状态不升为 PASS；约束/指标有 formula+inputs；独立 validate 能通过/拒错。 | 纯自然语言表格无结构；复制 `__corr`；把假设写成正式要求；面积与几何不一致；缺 source/basis；不是 MBP 可校验对象；不能拒绝故意越界/缺字段测试。 |
| **AI-CAP-03 生成多个可比较的设计方案** | 需求模型；同一 base；约束；无预先写好的 A/B plan（评测不得提供 A3-1S 成品答案作捷径）；明确的方案数量要求≥2。 | ≥2 套独立 plan：不同功能分配/流线/陈设（不能只是换色）；同一 schema；两个独立 revisions；比较表（area、capacity、cost、route status）。 | 至少 2 套真正不同（至少2项结构指标不同）；都基于同一 base；方案都有 zone/props/constraints；可用同一算法比较；不自行选胜者。 | 只贴图/只改名；复制同一方案；不比较/只选自己说的赢家；把“多个”通过颜色变化伪造；方案未使用同一来源数据或不同 base。 |
| **AI-CAP-04 自动布置家具和设备** | 空间/zone geometry；家具型号库/尺寸表；容量/动线/设备清单所需假设；允许的操作原语。 | 结构化 V1：每件家具/设备 position、rotation、尺寸/尺寸来源、所属 zone/space；明确的 count；来源和 status；不是把答案硬编码。 | 所有 placement 是合法运算符；每件可追到类型/尺寸来源；无超出空间/重叠（允许规则除外）；客户/服务动线尽量满足已确认约束；缺设备资料时不伪设具体设备。 | 自由文本中说“放8把椅子”但无操作；使用未给尺寸凭空捏造；使用禁止的自动复用；避开门/1.2m; 手工修改生产状态或跳过 ops；输出与 final state 不一致。 |
| **AI-CAP-05 检查面积、容量、动线和空间冲突** | 已提交 state / revisions；validation rules；数据缺口登记。 | 20个（或升级后）确定性 checks+metrics+失败/未验证原因；硬 FAIL 必须阻断 commit；明显负向用例阻断；验证报告。 | 面积重算；zone/prop bounds/overlap；入口 1m（假设标记）；逐主路线 passage/door 分开且 0.9 不假 PASS；capacity 只作 provisional；`NOT_VERIFIED` 与 `ASSUMPTION_BASED` 不计入 pass rate；硬 FAIL 触发 E_VALIDATION；证据可复现。 | 把未测门位当 PASS；把假设容量当通过；不证明硬 FAIL 阻断；只输出视觉/截图无 checks；绕过 validate；不能重新计算/输入改变后不更新；算出面积与state不一致。 |
| **AI-CAP-06 输出可视化结果** | 最终 committed state；现有 viewer/预览入口；validation 结果。 | A/B 可打开 3D/平面预览 + HUD（方案/revision/status/area/checks）；preview data 与 state 一致；可比较的图/表。 | 预览中的 revision/area/check 数与实际 state 一致；可通过查看器看到功能分区与陈设；明确“视觉只是辅助，不是合规/测量证明”；不修改 viewer 核心。 | 图只靠文字/概念画；预览和 state 不一致；没有 HUD/验证上下文；用渲染图代替验证；重写 Viewer；无实际可打开产物。 |
| **AI-CAP-07 输出工程量及有依据的成本估算** | 最终 state；asset_registry；数量/单位；缺失预算及不含项清单；选定的变更。 | quantity takeoff（按 type/count/area/source）；成本区间（low/high/unit/source）；明确未包含和未定价项；预算状态。 | 数量能从 final revision 重算；每项有数量/单价来源/区间/是否 verified；区分家具/软装与装修、人工、MEP；无预算不做符合性结论；不把旧资产参考价当项目总价。 | “总造价”虚构精确数字；编造未报价；无数量可追溯；把旧39估价当项目总价；未列排除项/未知；混淆数量与效果图。 |
| **AI-CAP-08 按修改要求迭代并保留版本/追溯** | 已提交 revision；一个结构化修改要求（e.g. 对experience工位/陈列做局部变更）；propose→approve→commit/revert 流程。 | 新 revision+changeset（actor/intent/source）、与前版 diff、重新验证结果、rollback 到原 rev 的证明、变更日志。 | 迭代后仍通过硬约束或明确报告失败；旧 revision 不丢；回滚精确；每次 results 与 revision 对应；能说明改了什么、为何、来源；失败不污染 canonical；可重复。 | 直接改最终结果/无变化记录；丢失版本；改后不 revalidate；不能回滚或不一致；修改原因/actor/source缺失；回滚不改 reverted base；用未授权工具写生产。 |
