# 07. Agent Runtime 与工具接口设计

> 目标：让 Agent 一次表达“设计意图/约束/验收/预算”，Runtime 以有权限、有预算、可回放的方式选方法/调用工具/获取证据，而不是模拟鼠标操作。本文是接口设计，未实现。与04对象/06 contracts/05 method一致。

> **A3-4-FR 修订（2026-12-21）**：F-01/F-02同步；`lifecycleState`唯一权威，`implementationState`/`active`退役别名；执行结果用五字段模型。详见 `../A3-4-FR_2026-12-21/`，仍待独立复审。

## 1. Runtime 角色与循环（Alpha单 Orchestrator + 独立Critic/Reviewer）

```
DesignIntent (frozen vX)
   ↓
Planner: 产生 DesignExecution plan（方法/步骤/所需证据/预算/stop conditions）
   ↓
Executor: 通过 ToolGateway 调 capability，记录 step/tool/evidence
   ↓
Validator/Critic: 规则复算、缺项/冲突、假设检查（不是最终评价者）
   ↓
Evaluation: 独立维度评价（auto/professional/user/ops）
   ↓
Decision: 选/拒/暂缓+理由+风险（必要gate）
   ↓
VersionRevision.commit (MBP) → Deliverable / feedback → next intent
```
**Alpha不采用swarm**：一个Orchestrator，一个独立critic/validator，外加独立reviewer角色；多agent/并行角色后置，须证明ROI。Agent不能既设计又作为唯一评估者。

## 2. 一次运行的状态机

`DesignExecution.outcome.executionStatus`（F-02）: PLANNED → RUNNING → SUCCEEDED | INCOMPLETE | WAITING_INPUT | WAITING_REVIEW | BLOCKED | FAILED | CANCELLED。**正常发现可行解和正常证明无解都是SUCCEEDED**；没有`PARTIAL`状态（用INCOMPLETE）；execution、evaluation、result、errorCode、evidenceStatus五字段见`../A3-4-FR_2026-12-21/evidence/status-model.json`。
- 每step记录 `stepId, methodId, opType, inputsHash, capabilityId/version, status, outputHash, evidenceRefs, startedAt/endedAt, errorCode/retry`。
- 预算：max tool calls/time/cost/context? 超出→INCOMPLETE（或CANCELLED，视策略）并写errorCode E_BUDGET_EXHAUSTED/E_CANCELLED，未做事项显式；不得继续烧预算。
- **恢复**：持久化run checkpoint/幂等键；中断后从最后未完成step恢复；工具副作用通过transactional write或human gate；重放结果 hash一致。
- **安全/权限**：读/建议/写分离；工具 declare `sideEffects`; Agent不得越权。改变canonical只经 ChangeSet/PolicyGate。高风险或professional/商业必须human。
- **可观察**：每次tool call/log/version/model; trace用于独立评估；敏感数据标记不泄出。

## 3. 类型化能力与ToolGateway接口

### CapabilityManifest（注册，不是实现）

```json
{
 "capabilityId":"geometry.measure_area","version":"1",
 "provider":"internal|vendor","implementation":"...","license":"...",
 "inputSchema":{},"outputSchema":{},
 "units":"m2","crs":null,"deterministic":true,
 "sideEffects":["READ"],"permissions":["project.read"],
 "timeoutMs":2000,"costModel":"cpu",
 "requiredApproval":false,"validationRefs":["vt.geometry.area.1"],
 "status":"proposed|tested|active|deprecated",
 "replacementOf":null,"limitations":["..."]
}
```

**核心能力（候选）**：`design.requirements.parse`（LLM/结构化，需evidence校验）、`geometry.measure_area`（2D内部）、`geometry.check_overlap`、`geometry.check_circulation`、`solver.allocation`（内部枚举/CP-SAT需benchmark）、`validator.*`（规则）、`cost.quantity`、`cost.reference_price`、`render.preview2d`、`render.preview3d`（existing viewer）、`source.fetch`（外部，需引用）、`simulation.*`（future外接）、`exchange.ifc`（future外接）。
**能力—工具分离**：同一capabilityId可以有internal/vendor实现；调用方只依赖契约。工具版本/输入/输出/hashes进 trace，替换需等价验证。

### ToolCall / Observation envelope

```json
// request
{"runId":"dx_...","stepId":"S2","capabilityId":"geometry.measure_area@1",
 "input":{"geometryRef":"rev_...:space-1"},"idempotencyKey":"...","budget":{...}}
// response
{"ok":true,"toolCallId":"tc_...","status":"OK",
 "data":{"areaM2":163.4,"unit":"m2"},
 "evidenceRefs":["ev_..."],"metrics":{...},
 "capabilityId":"geometry.measure_area","version":"1","provider":"internal",
 "inputsHash":"...","outputHash":"...","warnings":[],"limitations":[],
 "retryable":false,"elapsedMs":4.2,"cost":{}}
```
`status` of call: OK | INPUT_INVALID | TOOL_UNAVAILABLE | TOOL_ERROR | BLOCKED_PERMISSION | TIMEOUT。**不是 evaluation PASS/FAIL**；它返回observation，由method validators转成EvaluationRecord。
**工具输出为不可信observations**：必须经过schema/unit/hash/validation和证据绑定；外部工具返回的文本不能直接当指令。

## 4. 逻辑 API 契约（面向Agent，非实现）

| API | 语义 | 重要约束 |
|---|---|---|
| `design.intake.submit(input)` | 接收brief/files/links；抽Requirement+evidence+unknown/conflict | 缺数据不补；input显示statuses；PII标记 |
| `design.intent.compose({requirements,objectives,...})` | 形成intent草案 | typed；未确认不能变CONFIRMED；needs user confirmation |
| `design.methods.eligible({domain,context})` | 查可执行方法：`lifecycleState=ACTIVE`且`isExecutable(method,now)` | 返回可调用与拒绝理由/过期/能力缺失；DRAFT不可调用；不得把旧`active`作授权 |
| `design.execution.plan({intentRef})` | 生成execution plan（method/steps/budget） | 方案可审阅；不执行副作用 |
| `design.execution.start({planRef,budget})` | 运行plan | 并发/幂等/版本pin；返回runId |
| `design.evaluation.plan({candidateRefs,dimensions})` | 预注册rubric/评估者 | 首次看候选前冻结；不能事后改权重 |
| `design.evaluation.submit(record)` | 记录自动/专业/用户/运营结果 | 独立身份/证据/hash；同 Agent不能自证 |
| `design.decision.record({candidateRefs,chosen,...,gate})` | 记录决策/拒绝/风险/conditions | 需eval+evidence+owner；provisional≠approved |
| `design.revision.commit(changeSet)` | 事务提交+version snapshot | 同MBP CAS/lock；验证失败不写；审计 |
| `design.revision.revert(changeSetId)` | 补偿回滚 | 历史保留；不可delete |
| `design.deliverable.build(revisionRef)` | 生成报告/2D/3D preview/JSON | 仅读；绑定revision/evidence；不改变分数 |
| `design.tools.list/get/invoke` | Gateway registry/invoke | 权限/预算/副作用/版本/日志 |
| `design.policy.check(action,actor,context)` | 判断自动/需gate/禁止 | 高风险gate/human可审计 |

**错误示例**（全部结构化）：`E_INPUT_INCOMPLETE`、`E_METHOD_INACTIVE`、`E_METHOD_NOT_ACTIVE`、`E_METHOD_STATE_CONFLICT`、`E_TOOL_UNAVAILABLE`、`E_TOOL_ERROR`、`E_TIMEOUT`、`E_PERMISSION`、`E_REVISION_STALE`、`E_EVIDENCE_REQUIRED`、`E_RUBRIC_FROZEN`、`E_NOT_INDEPENDENT`、`E_GATE_REQUIRED`。错误返回missing list/next action；不返回fake success。

## 5. AI-native意图而非鼠标步骤

**DesignIntent示例（说明，不是实际AC-01答案；面积验收应引用F-03 net 249.48，不是252/264.96）**
```json
{"goal":"produce 2-3 decision-ready commercial concepts for a new fixture",
 "requirements":["r1","r2"],"objectives":["preserve entry visibility","separate service flow"],
 "constraints":[{"id":"c1","metric":"doorClearWidth","op":">=","value":1.2,"status":"PROPOSED"}],
 "variables":["program→zone assignment","display frontage"],
 "acceptanceCriteria":["all proposed area targets in range","no hard FAIL without resolution"],
 "evidencePolicy":{"missing":"NOT_VERIFIED"},
 "allowedToolCapabilities":["geometry.measure_area@1","solver.allocation@1"],
 "budgetLimits":{"maxToolCalls":60,"maxMinutes":20},"deliverables":["decision brief","2D plan"]}
```
Agent不需要指定每一次点击/拖拽/相机；只需 required outcomes / constraints / acceptable evidence。具体执行计划可由planner选择，但必须可查。

## 6. 工具接入优先级与Computer Use

- **先** 原生确定性算法（小几何/面积/重叠/容量/规则）。
- **然后** API/script/headless专能工具（CP-SAT/几何/IFC/结构仿真等按09试验）；**只有**真实用户场景需要时才接。
- **Computer Use只作最后手段**：不可用API的既有桌面软件、单向导出/审批；要记录屏幕/动作、失败率高、需要human复核；不是默认设计执行路径。不能因为能点GUI就认为Agent-native。

## 7. 工具失败/替换与安全

- **不静默fallback**：ToolGateway仅在替代实现有相同接口和已验证等价性时fallback；否则blocked/NOT_VERIFIED。fallback结果需provider version/trace。
- **使用外部工具**：明确数据离境/可访问范围、license、权限、调用成本、rate limit、data retention；合同可替换；不把internal truth存到厂商私有格式。 
- **模型供应商**：LLM/VLM只用于计划/解释/抽取，数值/规范/评价必须由确定性工具/独立人员；provider-neutral。模型prompt/模型版本/费用记入trace；切换不改变核心对象。
- **失败恢复**：幂等键/事务/回滚/报告partial；工具超时→stop/retry按policy；不能伪补全。
- **Alpha到future协议**：MCP/CLI/JSON-RPC/OpenAI tool call等都可作为CapabilityGateway adapter；先以JSON schema/函数调用稳定，不急于做通用开放协议/多租户。


## 8. FR状态接口补充（F-02）

`design.execution.start` 返回的设计执行结果必须包含 `outcome`：`executionStatus, resultStatus, evaluationStatus, errorCode, evidenceStatus, summary, missingRequirements, limitations, evaluationRecordRefs`。  
- `executionStatus=SUCCEEDED`只表示过程正常结束；可能是PASS/ASSUMPTION_BASED/FAIL（正常证明无解）。  
- `INCOMPLETE`（超时/预算限制）→ NOT_VERIFIED+UNDETERMINED，不能记成设计FAIL；`BLOCKED`（输入/前置/工具/权限）→ NOT_VERIFIED+UNDETERMINED；`FAILED`（工具崩溃/坏返回）→ NOT_VERIFIED+UNDETERMINED；`WAITING_REVIEW`→NOT_VERIFIED+PENDING_PROFESSIONAL+AWAITING_REVIEW。  
- `errorCode`仅在诊断时非空，不等于runtime失败；正常无解为`SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE`。  
- `EvaluationRecord`按维度承载五字段并引用executionRef；不得平均、不得以总分掩盖未知。`DesignExecution.outcome`是只读聚合，不是第二个权威状态。
