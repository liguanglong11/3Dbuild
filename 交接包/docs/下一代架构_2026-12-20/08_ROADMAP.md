# H · 完整技术路线（A0–A5）与旧阶段映射

> **2026-12-20 晚更新（A1 正式启动）**：Human 已批准 A1 限时试点（2–4 周），只授权 A1-1…A1-5；A2–A5 仍是 PROPOSED、未授权。
> 本节 A1 的五个任务定义与 `state/plan.json`、`state/current.json`、A1 交付报告**以同一 ID 同一含义**对齐（F-02）。
> A0 的原始提案文本保留在上方/提交历史中；旧 P1–P4 任务不删除、不改写历史。
> 旧 Workbench 计划（R0/P1–P4）**不删除、不改写历史**；本轮只提议新路线并在下面逐条映射。
> 旧计划仍可查：[`../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md`](../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md)
> 与 `state/rounds/3DBUILD-20261220-01.json`、提交 `4591580`（state plan r1）。

## H1. 新旧阶段映射（先读）

| 旧（Workbench 2026-12-20-01 计划）| 旧任务 | 新方案中的处置 |
|---|---|---|
| R0 知识恢复 | R0-1, R0-2 → completed | ✅ 已完成；保留为历史，不重做 |
| P1 工程基座 | P1-1 CI/tag/clean、P1-2 Mac 数据链、P1-3 文档数字 | **不在 A1 授权范围**（F-03：只有核心验收必需才纳入）；保留 deferred，另行授权 |
| P1 工程基座 | P1-4 JSON Schema + validator | → **A1-1 · MBP Schema / Validator** |
| P1 工程基座 | P1-5 TS/esbuild/Vitest | **不在 A1 授权范围**（F-03）；用 Node 自带的 `node:test` + ESM JS，不引入 TS/Vitest |
| P2 几何+AI 契约 | P2-1 AI 读写契约（CLI/Patch/validator）| → A2 完整 MOP/MCP；A1 仅收窄为 **A1-3 最小事务闭环**，不做完整平台 |
| P2 几何+AI 契约 | P2-2 Manifold 布尔 + 多边形房间 | → **A2-2/A2-3** 的 spike |
| P2 几何+AI 契约 | P2-3 Blender headless 支线 | → **A2-3**（后置为 worker）|
| P2 几何+AI 契约 | P2-4 性能压测（1 万摆件）| → **A1-5 · F-Bench**（只测当前 Vena；1 万摆件压测留 A2，不写入 A1 验收）|
| P3 AI 闭环+BIM | P3-1 Planner–Executor–Validator + benchmark | → **A4** |
| P3 AI 闭环+BIM | P3-2 IFC / BIM 导出 | → **A5-1**（先导出；不做事实源）|
| P3 AI 闭环+BIM | P3-3 VLM 评审 + 评测集 | → **A4** |
| P4 长期 | P4-1 多用户/云端协作 | → **A5-2**（A5 前不做）|
| P4 长期 | P4-2 WebGPU 渲染升级 | → **A5-4**（最后看）|

**处置原则**：旧任务不删；它们是“上一版 roadmap”，新路线取代其**优先级/验收**。
本轮 Workbench 仅在 plan 中**新增** A0–A5 并标 `supersedes` 关系（详见 §H7）；旧历史见 commit。

## H2. A0 · 本轮：架构决策与蓝图（已完成交付，待审查）

- **目标**：把“AI-Native 产品/数据/协议/性能/选型/阶段”说清；给 ChatGPT 可审查、给 Human 可拍板的一揽子建议。
- **依赖**：旧恢复包 00–06（已完成）。
- **交付**：本目录 10 文件 + Workbench round `3DBUILD-20261220-02`。
- **验收**：文件齐全/哈希可核；Workbench HARNESS_REPORTED；无业务代码改变；Human 能凭 §09 做决策。
- **不做**：任何代码/迁移/选型替换。

## H3. A1 · 项目内核种子：五项正式任务（2026-12-20 Human 批准，限时 2–4 周）

**授权范围**：Human 已批准 A1 限时试点。只授权下面 **A1-1…A1-5**（F-02：ID、名称、描述、依赖、验收在 roadmap / plan / current / 交付报告一致）。
**项目价值**：验证 MBP 项目协议、旧维纳 JSON 只读导入、最小 Revision/Change Set/Ops 事务闭环、L0/Query、F-Bench。
**执行隔离**：独立 git worktree + 新分支 `a1/kernel-seed`（基于 `9e8ec95`）；旧工作区 469 dirty 不进入、不清理；不修改旧 JSON / viewer / 数据基线。

| A1 ID | 任务名称（唯一命名） | 依赖 | 交付 + 验收 |
|---|---|---|---|
| **A1-1** | **MBP Schema / Validator** | A0 已审阅 | 明确 manifest、对象、关系、资产、revision 的职责；canonical 与 derived 分离；ID 稳定；关系唯一来源（relations.jsonl）；JSON Schema 2020-12 + validator 有正向/负向测试；不要求一次覆盖全部建筑字段。 |
| **A1-2** | **Legacy Read Adapter** | A1-1 | 对真实 `交接包/维纳乐园_园区规格.json` 只读解析→MBP；保留来源字段、原始引用、对象对应关系；生成差异报告；识别无法映射/丢失/歧义（含旧 prop id 重复、base64 资产、派生字段）；旧 JSON 字节不变。 |
| **A1-3** | **Revision / Change Set / Ops** | A1-1、A1-2 | 最小 `propose → preview → validate → commit → revert`；至少验证创建/改属性/移动/改关系/非法拒绝/并发 stale 拒绝/commit 失败不污染/revert 恢复且保留历史；F-04 的原子性、approval 绑定、preview TTL/取消/一次性、最终 CAS、并发锁、revert 追加补偿必须实现并测试。 |
| **A1-4** | **L0 / Query** | A1-1、A1-2 | 项目摘要、对象目录、按 ID、按类型、按建筑/空间范围查询；证明局部查询不读取几何资产、无关图片/视频（load 记录中无 assets/）。 |
| **A1-5** | **F-Bench** | A1-1…A1-4 | 可重复基准，比较旧架构与 MBP 原型：索引加载、首次可查询、局部查询、小型修改提交、数据体积、AI 任务读取量、增量是否触及无关资产、冷/热；记录机器/数据规模/方法/原始结果；初始目标不当已实现成绩。 |

**状态定义（F-02）**：
- `state/plan.json` 的 task.status 只能是 `planned` 或 `deferred`（意图，不是实际进度）。
- `state/current.json` 的 `task_status` 只能是 `not_started | in_progress | completed | paused`，且非 `not_started` 必须有 `task_evidence` 非空。
- 完成判定只用 `current.task_status` + 证据，不用 roadmap 的勾。

**A1 明确不做（F-03）**：不替换 three.js / 不重写 viewer 或陈设引擎；不接 Manifold/Blender/OCCT；不做 A2+；不迁移/覆盖生产旧 JSON；不动 469 dirty；不改变数据基线；不把 A1 原型称正式生产能力。
**工程增强边界**：CI / TS / Vitest / Mac 数据链 / 文档数字清理 / dirty 治理 **不在 A1 授权范围**；只有核心验收必需且单独说明才可纳入。本轮使用 Node 内置 `node:test` + ESM JS，无新依赖。
**主要风险**：范围膨胀；MBP 过度设计；旧数据有歧义；原子性；性能目标不达标。**应对**：限时，只维纳一个数据源；不确定的歧义记录不擅自修正；A1 失败可作为 A2 决策证据。
**进入 A2 条件**：A1 五项验收全过 + 1 个端到端样例（读取→提案→提交→回退）可演示 + 交付 Workbench HARNESS_REPORTED + Human 另外授权（A1 完成不自动获得 A2 授权）。

## H4. A2 · Agent-native 几何与操作 MVP（建议 4–8 周）

**产品价值**：AI 首次能“改真正的几何”，并有多模型入口（MCP）。
**依赖**：A1 的 MBP/kernel/ops；Manifold/Blender spike。

| 任务 | 内容 | 验收 |
|---|---|---|
| A2-1 MCP/工具注册 | registry→tools/list/call；schema 同一来源；MCP stdio server + CLI；provider 无关 | ≥2 个不同模型客户端（或 CLI+1模型）跑同一 5任务 |
| A2-2 Manifold 布尔/开洞 | adapter: wall+opening boolean、union/difference；缓存+hash | 某样本墙开洞；manifold 验证；<1s 典型；不改截图基线 |
| A2-3 多边形房间/几何 | 非矩形 space（earcut）+面积/邻接；替换 rectangular assumption 的新路径 | 非矩形 room 可建/可陈设/可算面积 |
| A2-4 Blender worker spike | mac headless；B01 简化样本；输出 glb/obj+metrics | 1 天内可复现；≤5cm；失败可诊断 |
| A2-5 事务/权限/审计落地 | preview/commit、approval token、idempotency、change log、undo | 5 个编辑任务全经 validator；高风险需审批；可 revert |
| A2-6 5 任务基准 | 固定 5 个“AI 编辑”任务 + 评分 | pass 记录（工具调用、token、时延、失败）|

**不做**：不把 three.js 完全废弃；不打算“自然语言→直接生成 mesh”；不做 planner loop；不做全量迁移。
**退出→A3**：AI 通过工具能做出 5 个语义编辑且验证通过；几何正确性可核；失败可回滚；性能达标。

## H5. A3 · 专业设计闭环（建议 6–12 周）

**产品价值**：从“能改”走到“能设计得专业、能算钱”。
| 任务 | 内容 |
|---|---|
| A3-1 业态/空间 program | zone/tenant mix、面积配比、约束/目标函数（可解释）|
| A3-2 动线 | 图模型、宽度/连通/可达性；可选的仿真接口；不是“凭感觉” |
| A3-3 陈设 v2 | 旧 4 风格/13 卡/6 模板/48 尺寸 → 新 MBP 域的规则，通过 ops 执行；保留原规则语义测试 |
| A3-4 工程量/造价 | 从 canonical/derived 几何算量 + 价库 + 口径；区间/假设显式 |
| A3-5 方案比较/约束验证 | 多方案（候选）评分；规则/施工可行性先验；报表 |
| A3-6 样例：雨林商业改造 | 从 brief 到方案/量/价/图；有”样例任务“评测 |

**验收**：一个真实场景（由用户给 brief）从 A1/A2 的平台生成至少 2 个方案，每个有分区/面积/动线/量/价/效果图和可以指出的问题；**不能仅凭 LLM 自评**——要有规则/量测+人类复核。
**进入 A4**：专业能力基线被人类评审通过；不达标先修 A3。

## H6. A4 · 多模态理解 + 自动设计闭环；A5 · 平台化与互操作

### A4（建议 8–16 周）
- **A4-1** CAD/GLB/图纸→assertions/实体候选（保留来源/置信度）；
- **A4-2** 照片/视频→VLM→assertion→（人工确认/规则）→实体；证据可追溯；
- **A4-3** Planner–Executor–Validator：自然语言→计划→多个 ops→验证→迭代（记录 trace/成本，可叫停）；
- **A4-4** 评测集（≥20 个任务）+ 指标（成功率/修改次数/成本/漏错）；
- **验收**：一个从“只给资料+目标”到“可审方案”的端到端演示；10 个任务 ≥7 成功（可人工评审）；
- **不做**：全自动落地生产/不审批就实施。

### A5（视 A4 结果）
- **A5-1 IFC 导出/导入试验**（IfcOpenShell）；**A5-2** 多 Agent/多用户协作与权限；**A5-3** 插件生态/
  第三方 solver；**A5-4** WebGPU；**A5-5** 业务化（多项目/计费/发布）。
- 哪些做，取决于 A4 的实测与商业优先级；**不预先承诺**。

## H7. 对旧 Workbench 计划的实际变更（只提议）

在 2026-12-20 03DBUILD-20261220-02 的 Workbench 中建议：
- **新增** 阶段/任务：A0（本轮）、A1（上面 7 项）、A2（上面 6 项）、A3–A5（高层次）；
- 旧 P1–P4 任务保留 id（历史）；在 `superseded_by`/notes 中指向新任务；**不删除**。
- current: `current_phase = A1`, `current_milestone = AM1`（本轮的 A0 已交付待审）；新增 Q 决策例如 "是否批准 A1"。
- 是否执行“更新 plan” = 本轮 Workbench 写入（文档/状态），需按 Workbench 的 `workbench_memory_update`；本轮**不改代码**。
  （实施细节见本轮 round 的 state/plan.json。若校验器不支持在同一轮跨文档添加 task id，使用文件方式并记录 `workbench_memory_validate` —— 见下轮报告。）

## H8. 风险清单（阶段级）

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| A1 范围失控/架构过度设计 | 高 | 拖延 | 2–4 周硬门；只做 1 个数据/1 条链路；不做 UI/内核 |
| MBP 迁移造成数据丢失 | 中 | 严重 | 旧文件不动；只读双跑；hash/语义 diff；可回滚 |
| Manifold/Blender 不可行或慢 | 中 | 中 | A2 前期 1 天级 spike；不达标回退到旧几何/occt 备选 |
| LLM 改错/幻觉 | 高 | 高 | proposer/validator/commit 门禁；approval；rollback；评测 |
| 许可风险（GPL/LGPL）| 中 | 中 | 进程隔离、法务审查；用 Apache/MIT 优先 |
| 测试退化（只测旧截图）| 中 | 高 | 新增 schema/ops/invariant 单测；CI |
| 模型/协议锁定 | 中 | 中 | MCP 只作 adapter；provider 网关；工具 schema 自有 |
| 数据外泄 | 中 | 高 | 本地/内网 provider；脱敏；权限/审计 |
| 旧文档/数字继续误导 | 高 | 中 | 本轮/上一轮已标；A1-5 F-Bench 原始结果作为唯一数字来源之一；旧文档清理不属于 A1 |
| dirty worktree 被误覆盖 | 中 | 高 | A1 前不改；商量归档；本轮不动 |

## H9. “下一轮最合理的行动”

**建议**：先不要写大代码；向 Human 要 **A1 限时试点授权**（2–4 周、1 个数据源、仅文档/原型代码），并要求
“不动旧数据、不替换 viewer、只做 read-model+ops+bench”。A1 在本轮已按 **A1-1…A1-5** 五项执行；A2 不在本轮授权内。
