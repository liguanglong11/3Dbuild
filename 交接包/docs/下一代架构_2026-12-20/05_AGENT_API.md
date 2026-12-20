# E · AI Agent API 设计（MAIBuild Operations Protocol · MOP v0.1 草案）

> **PROPOSED，未实现。** 目标不是“再包一层 REST”，而是让任何模型/Agent 可以直接、可验证地操作 MAIBuild。
> 本文件与 04（MBP）、03（架构）配套。

## E1. 设计目标（必须满足）

- **任何 Agent 客户端**（ChatGPT MCP、Claude tools、本地模型、自研 planner、CLI）都能用**同一套工具语义**；
- **读少、问准**：默认返回摘要/投影，避免把整个项目塞进 context；
- **写安全**：所有写操作都是 transaction：`propose → preview → validate → commit`，失败绝不改 state；
- **可观测**：每次调用的参数/结果/耗时/revision/错误码都是可审计的；
- **可替换**：工具描述是 JSON Schema 单一来源，MCP 是适配器，不是本体；
- **不绑模型**：没有任何 tool 名/参数依赖 OpenAI/Anthropic/DeepSeek 的专有格式。

## E2. 协议/传输选择（RESEARCH → 选择）

- **内部规范 = 一个 typed Tool Registry**（每个工具：name、description、inputSchema、outputSchema、sideEffects、approval、cost hint）。
- 传输 1：**local CLI**（`maibuild meta list`, `maibuild call ...`）→ 最快、最容易自动化/评测。
- 传输 2：**JSON-RPC 2.0 stdio/HTTP**（MCP 协议直接支持）。
- 传输 3：**MCP adapter**（2026-07-28 官方规范：`tools/list` → `tools/call`；`inputSchema`/`outputSchema` 基于 JSON Schema；
  `structuredContent`；`isError`；对工具错误要返回给模型；`resources` 用于只读上下文材料；`tools` 是 model-controlled，
  官方也明确“应有 human in the loop 可拒绝调用”）。**仅作为适配器，不写任何只有 MCP 才有的业务逻辑。**
- 不用：把某厂商 function calling JSON 写进核心；REST-only；让 AI 读 DOM/截图操作（拒绝 UI 自动化路线）。
- 参考：[MCP Tools 规范 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md)（访问 2026-12-20）；
  [JSON Schema Draft 2020-12](https://json-schema.org/draft/2020-12)。

## E3. 工具分层（原子 → 组合 → 任务）

### L0 · 原子工具（single-purpose, ~pure）

**Project / context**
- `project.manifest` → L0 manifest（stats/outline/capabilities/revision） **默认只读这个**
- `project.capabilities` → 已装 backend / 可用 domain / 权限
- `project.get_view` → 面向 UI/者的 viewmodel（可选）

**Query（read-only）**
- `query.entities`：filter（type/building/level/空间/attrs 范围）、fields 投影、limit、cursor、sort
- `query.relations`：from/to → 邻接（默认 depth=1，可 capped）
- `query.spatial`：bbox / point / polygon 相交 → ID 列表
- `query.summary`：按 type/level 汇总（counts、面积、体积、造价…），小
- `entity.get`：对象 + 可选 neighbors
- `query.grep` / `query.find_related`（文本、同类型、同材质）
- `validate.check`：schema/约束/规则检查（只读，带结构化 report）

**Object mutators（语义操作；带副作用但只有 propose 时走 overlay）**
- `entity.create`, `entity.patch`, `entity.delete`, `entity.move`, `entity.batch`
- `entity.set_material`, `entity.set_function`, `entity.rename`, `entity.add_tag`
- `entity.link`, `entity.unlink`
- `relation.add`, `relation.remove`
- `constraint.add`, `constraint.remove`

**Geometry**
- `geom.measure`：distance/area/volume/clearance（输入 id / 点）
- `geom.rebuild`：建立指定实体的派生几何（强制/失效）
- `geom.boolean`：union/difference/intersection（Manifold backend）
- `geom.check`：manifoldness/自交/间隙/单位检查

**History**
- `history.revisions`（列表）、`history.diff(revA,revB)`、`history.revert(changeSetId)`
- `history.blame(entityId)` → 最后修改/证据
- `workbench`（可选外部 Project Workbench 集成；不是产品必须）

**Ingest（异步任务）**
- `ingest.register_source(file)` → sourceId+sha
- `ingest.parse`（cad/gltf/ifc/photo/video）；返回 assertions/jobs
- `ingest.assertion.list` / `ingest.assertion.review`

### L1 · 组合工具（domain-level，多步骤语义 + 默认参数）

- `design.space.program`：按需求/面积/动线分配 `function/zone`
- `design.space.plan`：非矩形/多边形房间、分割/合并
- `design.furnish.apply_style`（把旧 furnish 引擎以规则/风格包作为 domain solver）
- `design.layout.apply_card`（旧 13 张卡 → 有解释的约束/操作）
- `analysis.audit`（室内/户外/规则）
- `analysis.circulation`（空间连通图、路径宽度、可达性；严重模拟/A-B 后）
- `analysis.quantity`（面积/长度/体积/件数）
- `cost.estimate`（按价库+口径，输出区间和来源）
- `design.compare`（方案差异：面积/造价/指标）
- `view.capture`（指定视角/分辨率/图层；返回 artifact）
- `export.glb` / `export.ifc` / `export.csv`

### L2 · 任务工具（给 Agent 的高层“可用服务”）

这些**不能是黑盒**：必须返回最终 `changeSet`、执行 trace、每步 validation，并只能调用 L0/L1。
- `task.renovation.propose`：从 brief 出发 → 多方案/执行 → 预览。
- `task.compliance.check`：对当前 revision 做完整合规校验。
- `task.cost.report`：量/价/假设的完整报告。

“task 工具”在 A1 不实现；A2 后逐步加。**先把 L0 做对，L1/L2 只是编排**。

## E4. 工具描述 schema（注册中心里的一个工具）

```jsonc
{
  "name": "entity.patch",
  "version": "0.1.0",
  "layer": "L0",
  "title": "修改实体字段",
  "summary": "对一个实体做字段级修改（进入 changeset；必须 commit 才生效）",
  "inputSchema": { "$ref": "schemas/ops/entity.patch.input.json" },
  "outputSchema": { "$ref": "schemas/ops/preview.output.json" },
  "sideEffect": "propose_only",          // none | propose_only | writes_derived | writes_canonical
  "idempotent": true,
  "requiresRevision": true,
  "requiresApproval": "policy:entity.patch",   // 可在 policy 表按属性提升为 true
  "costHint": { "estTokens": 120, "estMs": 20 },
  "errorCodes": ["E_STALE", "E_NOT_FOUND", "E_SCHEMA", "E_CONSTRAINT"]
}
```

- 所有 tool 的 name 稳定、语义 versioned；参数由 JSON Schema 2020-12 验证；`$ref` 集中，仓库一份 schema。
- `tools/list` 可按 `layer`/`scope` 过滤（MCP 的 `listChanged` 可用）。
- 工具**不**接收“整份文档”参数（禁止 `spec: {...}` 大 blob）；只接收 ids/query/filter。
- 写工具**默认只产生 preview**；要真正落盘必须走 `ops.commit`。

## E5. 结果信封 & 错误码（所有调用统一）

```jsonc
{
  "ok": true,
  "tool": "query.entities", "version": "0.1.0",
  "revision": "rev_sha256:ab12…",       // 本次读取/基于的 revision
  "data": { "items": [ … ], "nextCursor": null, "total": 13 },
  "summary": "13 spaces on B1-F1; 3 with function=retail",
  "warnings": [],
  "budget": { "bytes": 5312, "estTokens": 1280, "ms": 11 },
  "evidence": ["assertion:…", "source:…"] // 可选
}
```

错误：

```jsonc
{ "ok": false, "code": "E_CONSTRAINT", "message": "area of zone…",
  "details": { "violations":[{"code":"AREA_EXCEEDED","subject":"ent_…","path":"/attrs/area_m2","limit":120,"actual":135.4}],
               "fixHint":"reduce to ≤120 m² or change program requirement" },
  "revision": "rev_sha256:ab12…" }
```

**错误码规范**（稳定）：`E_SCHEMA`, `E_NOT_FOUND`, `E_STALE`（baseRevision 过期）, `E_CONFLICT`,
`E_CONSTRAINT`, `E_GEOMETRY`, `E_PERMISSION`, `E_APPROVAL_REQUIRED`, `E_BUDGET`, `E_TIMEOUT`,
`E_ENGINE_UNAVAILABLE`。错误必须是给模型可读-可修正的（`details`/`fixHint`），不只堆栈。

## E6. 事务协议（核心）

### E6.1 状态机

```
OPEN revision   --ops.propose-->   PREVIEW (id, digest, baseRevision, diff, violations[])
   │                                  │  ├─ validate fail → returns ok:false but preview kept?
   │                                  │  └─ requiredApproval
   │                                  ▼
   │                       human approve(previewId) → approvalToken
   │                                  ▼
   └────────────— ops.commit(previewId, baseRevision[, approvalToken]) → NEW revision + changeset
                                      │
                                      └─ abort(optional) → discard preview
```

- **preview 是隔离的**：只修改内存/临时 overlay，不写 canonical；derived 也只在临时 cache；
- **preview 内容有 digest**（sha256 of ops + baseRevision）；`commit` 用 previewId/digest，防“换包”；
- `commit` 必带 `baseRevision` 或 `expectedHead`；和当前不一致 → `E_STALE` + `diff(revBase..revHead)`；
- 重放安全：每 op 有 `idempotencyKey`；commit 先查 change sets，重复请求返回原结果。

### E6.2 Preview 返回什么

```jsonc
{
  "ok": true, "previewId": "pv_01JB…", "baseRevision": "rev_…",
  "changeset": {
    "ops": [ … ], "digest": "sha256:…"
  },
  "diff": { "entitiesCreated":1, "entitiesUpdated":3, "entitiesDeleted":0,
            "fields": [{"id":"ent_w03","path":"/attrs/thickness_m","before":0.24,"after":0.30}] },
  "impact": { "dependentEntityIds": ["ent_…"], "affectedSpaces": ["…"], "estimatedRebuildMs": 40 },
  "validation": { "schema":"pass", "referential":"pass",
                  "constraints":[{"code":"FIRE_EGRESS","severity":"error","message":"…"}],
                  "geometry":"pass" },
  "metrics": { "areaDelta_m2": 0, "quantityDelta": {"wall_m2": 2.4}, "costDelta_CNY":[120,300] },
  "requiresApproval": false
}
```

### E6.3 边界/风险规则

- `policy` 表（可配置）：例如删除“承重墙”→ `requiresApproval`；`building.delete` 永远 high-risk；
  批量 >100 entities → approval；改变成本口径/发布 → approval。
- **AI 不能直接向 `state/*.json` 或 MBP file 写入**；写必须经 `ops.commit`。CLI 也只是 API 客户端。
- **回滚** = `history.revert(changesetId)` 建新 revision；undo 不改变历史。
- **依赖检查**：commit 前由 kernel 做 references/hosted-by/constraint/affected derived 的检查。
- 任何 preview/commit 的输出都带 `revision`（读到的是哪个）。模型要自己用最新 revision 重试。

## E7. 典型调用示例（真实场景·示意）

任务：`把 B1 一层改成雨林主题商业综合空间：餐饮/零售/体验分区，估算工程量与预算。`

```jsonc
// 1) 先看全局（<=20KB）
{ "tool": "project.manifest", "args": {} }
// → stats: buildings 9, spaces 51, revision rev_…, capabilities […]
```

```jsonc
// 2) 取本层空间（投影字段、分页）
{ "tool": "query.entities", "args": {
    "filter": { "type": "space", "building": "B1", "level": 0 },
    "fields": ["id","ref","name","area_m2","function","adjacent"],
    "limit": 30
}}
```

```jsonc
// 3) 提案：改 3 个空间 function + 加一个 zone 约束
{ "tool": "ops.propose", "args": {
    "baseRevision": "rev_sha256:ab12…",
    "intent": "B1 一层改为雨林主题商业：餐饮 220㎡ / 零售 120㎡ / 体验 200㎡",
    "ops": [
      { "op": "entity.patch", "id": "ent_…", "patch": { "attrs": { "function": "food" } } },
      { "op": "zone.create", "attrs": { "name": "rainforest_food", "areaTarget_m2": 220 } }
    ]
}}
// → { ok:true, previewId:"pv_…", diff:…, validation:…, metrics:{ costDelta_CNY:[…] } }
```

```jsonc
// 4) 人类确认后（或 policy 允许时直接）
{ "tool": "ops.commit", "args": { "previewId": "pv_…", "baseRevision": "rev_sha256:ab12…" } }
// → { ok:true, revision:"rev_…", changesetId:"cs_…" }
```

```jsonc
// 5) 验证与交付
{ "tool": "analysis.circulation", "args": { "scope": "building:B1:level:0" } }
{ "tool": "analysis.quantity", "args": { "scope": "building:B1:level:0" } }
{ "tool": "cost.estimate", "args": { "scope": "…", "priceBook": "default-2026" } }
{ "tool": "view.capture", "args": { "view": "B1-F1-entry", "size": "1280x720" } }
```

> 注：工具名/字段是**设计**，A1 会先把 `project.manifest`, `query.entities`, `entity.get`, `ops.propose`, `ops.commit`, `history.diff` 等最小集做成原型；其余 A2+。

## E8. 高层工具与低层操作的关系（硬约束）

```
task.renovation.propose
   └─ parses brief → builds a plan (visible)
       ├─ design.space.program(...) → changeSet #1 → ops.propose/commit
       ├─ design.furnish.apply_style(...) → changeSet #2
       ├─ analysis.circulation / quantity / cost (read-only)
       └─ design.compare(altA, altB) → report
Returns: plan, ops trace, previews, validations, costs, artifacts.
```

- **高层工具不得绕过 ops**；它只能编排 L0/L1；每一步可单独重放/审阅。
- 高层工具失败 → 返回失败 step + 已完成的部分（若已 commit，不偷偷撤回，除非显式 revert）。
- 不做“一个 prompt 直接改 800 个对象然后说成功”——那无法审计/定位。
- 任务上下文可存 `agent notes`（不进 canonical truth；存 `history/agent-notes` 或外部）；计划也应该可存为 `task plan` 对象（可选）。

## E9. 上下文/token 预算（与 06 配套）

- `query.entities` 默认 `limit=20`、返回 `summary` + 前几条; 有 `total` 与 `nextCursor`；
- `fields` 投影（server 端裁剪）；禁止把 mesh、base64、整份 JSON 通过 tool result 传；
- `view.capture` 返回 artifact ref/短 URL，不返回 base64 图（由客户端/模型用图片工具按需查看）；
- `project.manifest` 仅统计+outline，不含实体清单；
- 所有 results include `budget`（bytes/estTokens/ms），给模型/预算系统决策；超过上限 `E_BUDGET`。
- 一次“普通修改”应 ≤5 次工具调用；大任务由 planner 分片，每片小结果。

## E10. 安全/权限（AI-native 的护城河）

- **Actor & auth**：每个 request 有 actor id + capability (read/readwrite/admin) + provider key；
- **Policy engine**：基于 op type/risk/scope 的 `requireApproval` 判定；返回 `approvalToken` 才可 commit high-risk。
- **Scope**：token 可以限定 project/building/level；不允许读 `assets` 敏感原件（按权限）。
- **No arbitrary code**：不接受“JS eval”式工具；所有操作 schema-defined。
- **Rate / budget**：单次响应 maxBytes、maxOps、maxTime、maxTokens；超限拒绝而不是慢慢跑。
- **Audit**：ops log 不可变；可重放；每个 commit 有 actor/revision/preview hash。
- **MCP**：官方提示“server MUST validate all inputs, access controls, rate limit, sanitize; clients SHOULD prompt for sensitive ops” —— 我们的 ops 层最终负责这些（不把安全责任推给模型/客户端）。
