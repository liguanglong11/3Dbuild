# C · 下一代总体架构（目标架构，PROPOSED）

> 这是设计提案，不是现状。空口无凭的实现都会在 A1–A4 验收点检验。

## C1. 一张图

```
┌────────────────────────────────  Clients  ─────────────────────────────────┐
│  ChatGPT / Claude / 本地 LLM / 自研 Agent      人类 Web UI (MAIBuild.html)  │
│  （通过工具调用，不模拟点击）                     （同一层 API 的另一个客户端）│
└───────────────┬───────────────────────────────────────────┬────────────────┘
                │  MCP (tools/resources) / CLI / JSON-RPC   │
                ▼                                           ▼
┌──────────────────────────── Agent Access Layer ───────────────────────────────┐
│  MOP Gateway: tool registry · capability negotiation · budgets · audit log     │
│  Session/task state · approval gates · idempotency · rate/long-op jobs         │
└────────────────────────────────┬──────────────────────────────────────────────┘
                                 ▼
┌──────────────────────────── Operation Kernel ────────────────────────────────┐
│  propose(changeset) → dry-run in an isolated overlay → validate → commit     │
│  baseRevision CAS · dependency impact · undo/revert · branch/alternatives    │
│  Validators: schema | referential | constraints | geometry | design rules     │
└──────┬────────────────────┬─────────────────────┬────────────────┬───────────┘
       │                    │                     │                │
       ▼                    ▼                     ▼                ▼
┌─ Domain Services ─┐ ┌─ Geometry Service ─┐ ┌─ Ingest/Perception ─┐ ┌─ View ─────┐
│ Space planner      │ │ param compiler     │ │ source registry      │ │ three.js   │
│ Commercial program │ │ mesh/solid ops     │ │ CAD/GLB readers      │ │ LOD/render │
│ Furnishing         │ │ Manifold adapter   │ │ photo/video -> VLM   │ │ snapshot   │
│ Circulation        │ │ Blender worker     │ │ -> assertions        │ │ export glb │
│ Quantity & cost    │ │ OCCT (optional)    │ │ confidence/evidence  │ │ export ifc │
│ Compliance/audit   │ │ geometry cache     │ │ conflict/reconcile   │ │ viewers    │
└────────┬───────────┘ └────────┬───────────┘ └──────────┬───────────┘ └─────┬──────┘
         └──────────────────────┴────────────────────────┴───────────────┬───┘
                                                                          ▼
┌────────────────────────────── Project Kernel (MBP) ───────────────────────────┐
│  CANONICAL : entities · relations · constraints · parametrizations · evidence  │
│  HISTORY   : revisions · change sets · approvals · provenance                  │
│  ASSETS    : immutable content-addressed source blobs (CAD/photo/glb/texture)  │
│  DERIVED   : index.sqlite · mesh cache · analysis cache · thumbnails (可删可重) │
└───────────────────────────────────────────────────────────────────────────────┘
```

## C2. 七层的职责与边界

| 层 | 职责 | 绝不做 | 输入→输出 |
|---|---|---|---|
| **L-AI（Agent，外部）** | 理解意图、制定 plan、选择工具、迭代、提案 | 不直接读写底层 JSON/表；不绕过校验 | 目标/上下文 → 操作调用序列 |
| **L-Access（MOP Gateway）** | 工具发现/调用/参数校验、结果信封、预算、任务与权限、审计 | 不含业务规则；不渲染 | 工具调用 → 结果/错误/句柄 |
| **L-Ops（Operation Kernel）** | 变更集事务、preview/commit、冲突检测、依赖影响、撤销/分支、validators | 不做几何/不调 LLM | change set → 新 revision |
| **L-Domain（专业服务）** | 空间规划、业态、陈设、动线、工程量、造价、合规 | 不写文件；不直接改 table，只出 ops | 查询事实/约束 → 操作/分析结果 |
| **L-Geom（几何执行）** | 参数化解释、精确几何/布尔、LOD/网格、几何校验与缓存 | 不成为事实源（不存唯一语义）| 参数/对象 → 几何表示（带 hash）|
| **L-Ingest（感知）** | CAD/3D/照片/视频/文档→evidence/assertion→候选实体；带置信度与来源 | 不把“推测”当事实；不静默改数据 | 资料 → 证据/候选（待确认）|
| **L-View（展示）** | three.js 实时预览、截图、LOD；人可读面板（读同一 API）| 不直接改真值；不拥有私有业务逻辑 | 模型视图 → 图像/可交互页面 |
| **L-Kernel（MBP）** | 唯一事实 + 历史 + 资产 + 派生缓存 | 不依赖 any engine/LLM | 持久化/查询 |

### 依赖方向（必须单向）

`Clients → Access → Ops → Domain → Kernel`；`Domain/Geom` 可读取 Kernel 的只读视图，并**只通过 ops** 写回。
Kernel 不 import three/Manifold/LLM；任何外部引擎都通过接口（`GeometryBackend`, `RenderBackend`, `ModelProvider`, `SourceParser`）。
**这条规则是“引擎可替换”和“数据不锁死”的实现约束。**

## C3. 数据流

### 读（AI 看）

```
project.open                     → L0 manifest (5–20KB)：schema/revision/counts/地图/视口/能力列表
query.entities(filter,fields)    → 任务切片（≤20–50 条/页、字段投影、只读）
entity.get(id, depth=1)          → 对象 + 邻接（1 层关系，按需展开）
query.relations / spatial.query  → 邻接/包含/相交的 ID 集合（非常小）
geom.measure(id) / analysis.*    → 数值结果（含输入 revision 与计算版本）
view.capture(view, size)         → 图片 URL / artifact ref（不进 LLM 文本）
```

原则：**默认返回摘要；`limit`/`cursor`/`fields` 必填或默认；不返回整份项目**；所有结果带 `revision` 与 `summary`。

### 写（AI 做）

```
1) 读 manifest 取得 baseRevision
2) 读所需切片
3) ops.propose(changeset)  ← 不带副作用，进入 transaction overlay
     ├─ schema validation
     ├─ referential/integrity
     ├─ constraint/design-rule validation
     ├─ geometry rebuild in overlay + measured assertions
     └─ impact: dependents/changed objects/cost delta/estimated work
   → 返回 Preview{previewId, diff summary, violations[], metrics, requiredApprovals[]}
4) (可选) 人类确认：approve(previewId) —— 或在同一 `commit` 调用的 permission token
5) ops.commit(previewId, baseRevision)  ← 乐观并发校验，写新 revision + change set（原子）
6) 发布/导出：project.export(...)（GLB/IFC/CSV） / view.capture
```

- **失败不改状态**：preview 不落盘（只需写临时 cache），commit 失败回滚。
- **每次 commit 新 revision**，旧 revision 永远可读；可 `history.revert` 生成反向变更集（不重写历史）。
- **影响分析**（谁依赖被删的墙/空间）在执行前给出，不只靠 LLM 记得。
- 高风险动作（删除承重墙、批量替换、改全楼业态）默认 `requiresApproval=true`（策略表，非 hardcode）。

## C4. 专业能力归属（Core vs Plugin vs External）

| 能力 | 归属 | 说明 |
|---|---|---|
| 对象/空间/构件/关系 schema | **Core（自研）** | MBP |
| 户型/空间/面积/房间边界拓扑 | **Core**（多边形升级） | 现 `furnish_engine` 的矩形假设要升级 |
| 墙/门窗/楼板/屋面/柱梁（参数化构件） | **Core**（A1/A2 起慢慢扩） | 现有 `viewer` 的手写几何迁移或作为 renderer adapter |
| 陈设/风格/规则卡/密度/朝向 | **Core 业务**（承接旧规则语义） | 现规则资产是护城河；在新 kernel 上重实现 |
| 动线/视线/空间句法 | **Core 接口 + 外部求解器** | 图模型/面积/通行宽度先做；复杂仿真（agent-based）可外接 |
| 工程量（面积/体积/构件）| **Core**（从 canonical 几何算）| 需明确规则/损耗率/口径 |
| 造价 | **Core 模型 + 外部价库** | 价库可配置；口径需保留来源；不是“最终报价” |
| 几何布尔/精确 B-Rep | **External**（Manifold → OCCT/Blender） | adapter |
| 高质渲染 / 出图 | **External/Worker**（three.js 预览；Blender 可选）| 生成交付画面，不成为事实 |
| 多模态抽取 | **Core 流程 + 外部模型** | 证据链是我们的，模型可换 |
| IFC/STEP | **External lib + Core adapter** | 导出/交换优先，不立即当事实源 |
| 多用户/权限/审计 | **Core**（后） | 事务层已为其留位 |

## C5. 插件与可替换接口（关键 contract）

```
GeometryBackend v0:
  build(entityDescriptor, ctx) → {meshRef, bbox, metrics, diagnostics[]}
  boolean(aRef, bRef, op) → meshRef
  measure(meshRef, query) → number
  validates(meshRef) → bool
  capabilities(): {solidModeling, brep, constraints, …}

RenderBackend: buildScene(viewModel) → frame | imageRef
SourceParser: parse(fileRef) → {sourceFacts, diagnostics}  (CAD/DXF/GLB/IFC)
ModelProvider: reason(messages, tools) / understand(media) →结构化结果（永远经网关）
DesignSolver: propose(input, kernelView) → changeSetDraft | report
```
- 每个 adapter 有 **version + capability manifest**；换了引擎只换 adapter + 重新生成 derived。
- 任何 write path 不能绕过 Ops（即使内部 worker 也一样）。
- 派生几何存 `{entityId, repKind, inputHash, backendVersion, hash}`，backend 换→自动失效重算。

## C6. 多项目/业务边界

- `Workspace → Projects`: 一个 Workspace 可含多个 MBP。**项目间不共享 truth**（只共享模板/素材/规则）。
- 三个业务方向：维纳乐园、马丁的生命岛屿、砚坪乐 → **数据/基线独立**，共用核心与领域服务。
- 项目身份不靠目录名/绝对路径；用 MBP manifest `projectId` + content hash。
- 模板/规则/素材用单独 registry（样式/资产库可版本化、可引用）。
- 旧 JSON 产物视为 **legacy input**；`mbp import` 只读它，不原地改。

## C7. 安全、权限与审计（AI 原生必须）

- **Actor**：`human:<id>` / `agent:<model>:<runId>` / `tool:<name>`。每次 change set 记录 actor 与计划。
- **授权**：读/草稿（无副作用）/提交/发布四级；`policy` 可按风险（改承重、删对象、大面积、花预算）要求审批 token。
- **沙箱**：Agent 只能用工具（白名单）；不能拿 shell/文件系统式全权（除非显式 `admin` 模式）。
- **不变性**：所有 commit 生成 revision（追加），修改历史只能追加 revert——不覆写。
- **可审计**：evidence → assertion → entity → change → validation → asset 全链哈希；错误原因机器可读。
- **数据离境**：模型调用走 provider policy（本地/内网/外部）；敏感图纸可只在本地脱敏。

## C8. 实施景观（后述细化）

- 第一阶段只落：**MBP v0 manifest + entity schema + legacy read adapter + revision/change set 最小内核**。
- 所有旧能力（furnishing/audit/schedule/render）**不重写**：先包装成只读 introspection + 单一写操作。
- 现有 `MAIBuild.html` 单文件/公版/项目产物仍可工作（独立于新内核）——**并行，不互断**。
