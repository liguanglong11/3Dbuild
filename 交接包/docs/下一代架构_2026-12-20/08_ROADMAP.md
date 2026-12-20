# H · 完整技术路线（A0–A5）与旧阶段映射

> 本路线是 **PROPOSED**；A0 是本轮，**没有实施授权**。
> 旧 Workbench 计划（R0/P1–P4）**不删除、不改写历史**；本轮只提议新路线并在下面逐条映射。
> 旧计划仍可查：[`../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md`](../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md)
> 与 `state/rounds/3DBUILD-20261220-01.json`、提交 `4591580`（state plan r1）。

## H1. 新旧阶段映射（先读）

| 旧（Workbench 2026-12-20-01 计划）| 旧任务 | 新方案中的处置 |
|---|---|---|
| R0 知识恢复 | R0-1, R0-2 → completed | ✅ 已完成；保留为历史，不重做 |
| P1 工程基座 | P1-1 CI/tag/clean、P1-2 Mac 数据链、P1-3 文档数字 | → **A1 prerequisite**（对账/基座门）|
| P1 工程基座 | P1-4 JSON Schema + validator | → **A1-1 MBP schema** 的起点（但应改为 schema-first）|
| P1 工程基座 | P1-5 TS/esbuild/Vitest | → **A1-3** 的最小工程化 |
| P2 几何+AI 契约 | P2-1 AI 读写契约（CLI/Patch/validator）| → **A2-1/2/4 MOP + MCP 适配 + 5 任务** |
| P2 几何+AI 契约 | P2-2 Manifold 布尔 + 多边形房间 | → **A2-2/A2-3** 的 spike |
| P2 几何+AI 契约 | P2-3 Blender headless 支线 | → **A2-3**（后置为 worker）|
| P2 几何+AI 契约 | P2-4 性能压测（1 万摆件）| → **A1-5 F-Bench**（先测后优化；持续）|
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

## H3. A1 · 项目内核种子：唯一事实 + 协议 + 基准（建议 2–4 周，限时）

**产品价值**：建立“AI 能安全改、且改得对”的地基；同时把文件体积和加载砍下来（先从去掉 base64 开始）。
**依赖**：A0 审查通过 + 对旧 469 dirty 的处置决定（不清就隔离）。
**要解决**：MBP v0.1 可读可写、legacy 可读、revision/change set 最小可用、单位/坐标/ID 规范、schema/validator、基准测试。

| 任务 | 内容 | 验收 |
|---|---|---|
| A1-1 MBP schema v0.1 | manifest/entity/relation/constraint/evidence + JSON Schema 2020-12 | schema 能验证 3 套 legacy 导出后的 read-model；错误可读 |
| A1-2 legacy read adapter | 旧 JSON→MBP read-model；把 2 条 base64 抽成 asset blobs（只写新目录）| roundtrip 语义 diff=0；旧文件字节不变；体积/哈希记录 |
| A1-3 revision+changeset+ops 最小 | `baseRevision`、propose/dry-run/commit、diff、revert；2–3 个原子 op | 5 个样例变更：非法被拒、合法可回滚；并发 base-冲突有 E_STALE |
| A1-4 L0 + query CLI | `project.manifest`、`query.entities`（fields/limit/cursor）、`entity.get`、`history.diff` | 3 项目可查；默认响应≤预算；无 UI 也能用 |
| A1-5 F-Bench v0.1 | 6.5 的基准脚本 + S/M 数据；冷/热、查询、修改、保存、内存 | 结果 JSON + 对照；目标表初测；环境/版本记录 |
| A1-6 工程基座门 | CI 跑 --fast + new tests；tag；清/隔离 469 dirty；修 Mac 数据链；文档数字；报告不再过期 | 新机器 clone→run；没有“玄学”；CI 绿。**先与人确认 dirty 处置** |
| A1-7 TS/esbuild + Vitest | 新 kernel 用 TS，esbuild 输出；旧 viewer 不重写（先包一层）| 单测覆盖 schema/ops/校验；仍能产出单 HTML 给评审 |

**A1 不做**：不替换 three.js；不做全家桶 UI；不移植全部 1337 摆件到新 schema；不搞 OCCT/IFC；不做 planner。
**主要风险**：范围膨胀；MBP 过度设计；旧数据有冲突（base64、估算、异常）。**应对**：限时 2–4 周、一个项目（维纳）先跑双读；冲突全部列不出结论就延后。

**进入 A2 条件**：A1 验收全过；1 个端到端样例（读取→提案→提交→回退）可演示；性能目标可测且不差于设定；Human 确认。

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
| 旧文档/数字继续误导 | 高 | 中 | 本轮/上一轮已标；A1-6 生成“单一来源” |
| dirty worktree 被误覆盖 | 中 | 高 | A1 前不改；商量归档；本轮不动 |

## H9. “下一轮最合理的行动”

**建议**：先不要写大代码；向 Human 要 **A1 限时试点授权**（2–4 周、1 个数据源、仅文档/原型代码），并要求
“不动旧数据、不替换 viewer、只做 read-model+ops+bench”。如果批准，按 A1 的 7 项任务从 `A1-1/A1-5` 先开工。
