# G. Target Architecture — MAIBuild Design Core（研究提案）

> **不是A0 11层的继续堆叠**；不是产品实现。核心主张：MAIBuild 的护城河应是“设计语义 + 可执行方法/知识 + 设计决策/证据 + 评价/事务”，几何/渲染/工程仿真/BIM 是**可替换工具面**。如果将来这个判断被实证推翻，可以用 adapter benchmark 重新评估；本报告未发现需要先自研完整几何内核的证据。

## 1. 三个平面（替代“层数越来越多”）

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Agent Runtime / Design Process Plane                      │
│    Planner → Critic → Task/Plan → Capability calls → Review  │
│    Human gates, budgets, observability, replay               │
├─────────────────────────────────────────────────────────────┤
│ 2. MAIBuild Design Core (owns the differentiation)           │
│    Project State & Ledger (MBP + provenance/version/change) │
│    Design Semantics (context/program/requirements/constraint)│
│    Design Intelligence (methods/knowledge/cases/pattern)     │
│    Evaluation & Decision (metrics/rubric/alternatives/risks) │
│    Evidence & Trust (source/authority/jurisdiction/expiry)   │
├─────────────────────────────────────────────────────────────┤
│ 3. Replaceable Specialist Tool Mesh                          │
│    Geometry/CAD · BIM/IFC · Simulation · Rendering           │
│    Layout solvers · Cost/price · Commercial/ops data         │
│    External LLM/VLM providers · Computer-use fallbacks       │
└─────────────────────────────────────────────────────────────┘
```
**数据/控制流**：user/brief→Agent runtime creates DesignIntent & task plan→retrieves/chooses **DesignMethod** + **Evidence**→calls tools through **CapabilityGateway**→tools return typed **Observation/Result**→Design Core validates/recomputes→EvaluationRecord→Candidate/DecisionRecord→propose→preview→approve→commit→versioned **ChangeSet**→report/preview/cost→iteration/re-evaluate.
**关键：** Agent submits **intent + constraints + acceptance** not UI clicks. Tool calls are traceable and versioned. Tools never write canonical state directly.

## 2. 七个核心对象（最小，不要先造全领域本体）

| 对象 | 核心字段 | 为什么必须有 |
|---|---|---|
| **ProjectState / Revision** | projectId, revision, entities, relations, constraints, units, CRS, assets, source | 唯一事实边界；已有MBP；支持事务/回滚 |
| **Requirement** | id, statement, domain, hard/soft, value/unit, status(HUMAN_CONFIRMED/SOURCE_VERIFIED/PROPOSED_TEST_ASSUMPTION/UNKNOWN), source, owner, confidence, validity | 区分需求/假设/未知；T1/A3-2的61项核心；不能丢 |
| **DesignIntent** | objective, constraints, variables, targets, tradeoff, required evidence, deliverables, allowed tools/budget | 替代“低层操作脚本”；一次提交完整意图 |
| **DesignMethod** | id/version, inputs, preconditions, steps, outputs, constraints, evaluation, verification, failure modes, applicability, region, confidence, sourceRefs, owner | 让专业方法成为可执行、可评价资产；见C |
| **EvidenceRecord** | claim, source, publisher, version/date, accessed, region, method, evidenceGrade, independence, confidence, conflict, verifiedBy, validUntil | 设计决策可追溯、可复核；不能装饰性引用 |
| **EvaluationRecord** | targetId, dimension, metric, value/unit, method, inputsVersion, status(PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE), evaluator type, evidenceRefs, threshold | 自动/专业/用户/运营评价可比较，不自评替代 |
| **DecisionRecord** | intentId, candidates considered/rejected, criteria/weights, selected, rationale, residual risks, unknowns, owner, commit/revert | 保留“为什么”；避免只有结果/无设计理由 |

补充：`CapabilityManifest`（工具/方法可调用合同）、`RunRecord`（Agent轨迹/成本/预算）、`DataSource`/`DataAsset`（测量/photo/BIM/ops）、`ChangeSet`保留在MBP。以上皆为**候选schema**，不要马上做庞大ontology。

## 3. 11层要求 → 归属映射

| 要求层 | 在目标架构的归属/说明 |
|---|---|
| 1 AI Design Agent | Runtime Plane：planner/critic/executor/reviewer；LLM可替换；预算/终止条件；不直接写canonical |
| 2 Design Intelligence Engine | Design Core：DesignMethod/Pattern/Knowledge + evidence + selection + eval；可执行而非文档 |
| 3 Domain Semantic Model | Core：建筑/空间/设备/材料/商业业态**领域包**；核心仅最小本体；以adapter扩展 |
| 4 Agent-Native Tool/API | CapabilityGateway：typed intent/action→typed result；错误/权限/预算/版本；统一ID/单位；MCP/JSON-RPC/CLI adapter |
| 5 Geometry & Modeling | Tool Mesh：Manifold/OCCT/Blender等；Core存设计意图+版本+geometry hash/links；先2D/简单rect；不在Core重复造B-Rep |
| 6 Engineering & Simulation | Tool Mesh external：结构/热/光/声/能耗/可达性；Core管理输入/结果/限制/签字流；不是LLM自己算 |
| 7 BIM/IFC & Interoperability | Tool Mesh adapter：IfcOpenShell/web-ifc/Rhino/Revit等；**交换边界**，MBP是内部真值；对象ID/单位/CRS映射 |
| 8 Visualization & Rendering | Tool Mesh：现有three.js preview→Blender/其他offline；view不承担正确性；绑定revision/evidence |
| 9 Quantity,Cost,Business Analysis | Core（rules/evidence/scope） + 外部价格/运营数据：数量/成本账、商业假设/POE；不可报无依据的ROI |
| 10 Project Data & Transaction | Core：MBP sharded/cas/journal/version；provenance、evaluation/decision link到revision |
| 11 External Tool/Agent Ecosystem | CapabilityGateway + adapters；MCP/CLI/computer-use；registry/permissions/limits；可替换；不锁定vendor |

## 4. 可执行设计与知识运行机制

1. **知识记录化**：DesignMethod + EvidenceRecord + region/version/expiry；不是长prompt/静态pdf。任何方法有validator、可接受的输入schema、失败模式。知识进入product前有source/quality/owner/review。
2. **Method runner**：Agent提出`DesignIntent`；Planner选择1–N个可适用method（根据适用/不适用/数据完整度）；调用可替换工具；tool返回Obs；Core执行确定性validators→EvaluationRecord；若缺输入→`NOT_VERIFIED/NEED_DATA` not PASS。
3. **Critic/Review**：独立verifier/LLM critic不能替代deterministic/physical; Critic只提疑点/检查清单→actual rule/simulation/human。
4. **Decision**：比较多个候选（Pareto/constraints/uncertainty），记录被拒绝/假设/风险；commit后产生DecisionRecord linked to changeSet；可revert。
5. **Knowledge feedback**：POE/运营指标/评审→更新Evidence（保留历史），新的method version；不自动把单案例变真理；需要review/适用性更新。
6. **Human gates**：源数据确认、地区/权利、专业签认、最终选案/预算/采购、external tool license。普通技术选择由Agent自主；边界/安全/商业由Human/专业人士。

## 5. Capability gateway（工具注册/替换）

```
CapabilityManifest {
  id/version, title, provider, license, versionRange,
  inputSchema, outputSchema, units, crs,
  sideEffects: read|preview|mutate_external|network,
  permissions/approval, cost/time estimates, rate/limit,
  determinism/seed, validation/evidence, failureCodes, fallback,
  sandbox/execNet, retention, owner, status(proposed|verified|deprecated)
}
```
调用返回统一 envelope：
`{ok,status(PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE/PARTIAL), data, metrics, evidenceRefs, toolVersion, inputsHash, warnings, retryable, cost/tokens/time}`
- **registry**可替换实现（同capability interface不同provider）；选择基于任务质量/延迟/成本/许可/证据；不是固定技术偏好。
- **权限/数据边界**：external tools only get minimum necessary data; project state only mutated via MBP changeSet; network/vendor permission gate; data residency.
- **fallback**：if tool missing/error→`NOT_VERIFIED`/`BLOCKED_EXTERNAL`；alternative only if configured and evidence comparable; never silently substitute.
- **no vendor lock**：internal semantics + evidence independent; export interchange formats; use adapters not leak vendor types into core.

## 6. AI-native design interaction (怎么让Agent表达设计意图)

```
DesignIntent {
  goal: "create 2–3 distinct concept options for ...",
  requirements: [refs to Requirement IDs],
  constraints: [hard/soft, thresholds, source],
  objectives: [e.g. experience area, commercial hypothesis, cost budget, natural light...],
  variables: ["program→space assignment","zone boundary","furniture kit opts","..."] 
  evidencePolicy: {required grades, required fields, missing→status}
  toolsAllowed: [capability ids], budgets: {maxCalls, maxTime, maxContext?}
  deliverables: [...]
}
```
Agent不是操作“选择工具→点3次/拖椅子”而是 `design.solve(intent)` or `design.propose(...)` with outcome contract; can drill down selectively when needed (e.g. verify a door route).
**保留Human交互**：审批/安全/预算/专业签字/设计偏好；交互用于review & decide, not as the only way to operate.

## 7. 失败、不确定、多模型、多领域、控制复杂度

- **状态**：统一五状态 + `coverage`/`evidenceGrade`/`why`；输入缺/未知不可自动PASS。在UI/API/report一致。
- **多模型**：LLM/VLM都通过provider-neutral gateway; prompts/tools versioned; eval per model; no model-specific business logic in Core; evidence/validators deterministic and reusable.
- **多领域**：Core有通用 primitives（空间/关系/约束/测量/评价/证据）；DomainPack (商业/住宅/办公/景观/结构...) provides ontology/methods/thresholds/eval；逐步加载，不把全建筑学ontologies一次建。
- **复杂度控制**：Only 7 core objects + 4 registries (methods, evidence, capabilities, requirements). No global giant KG/Ontology. Every new layer must pass: demonstrable task improvement, measurable ROI, removal/replacement path. Keep MBP independent; use event/revision not microservices explosion.
- **对抗根本性风险**：若MAIBuild仅围绕几何变更/存储优化，会变成“贵CAD数据库”而非设计智能；若知识库只堆文献会是“RAG外壳”；若评价只自评会变“demo优化器”；若过早自研几何/IFC会走多年基础设施泥潭。建议**先证 design decision quality + evaluation + knowledge adoption**。

## 8. 关键合理化/反对意见（必须保留）

- 反对“知识层/评价层是核心”：没有专业数据/真实用户，knowledge工作也可能空转。回应：knowledge需可执行+评测+专业review；先做少量真实任务；不能无限建库。
- 反对“外部工具足够，不用自研”：外部接口、许可、数据格式、Agent native不满足时可自研轻量组件（如2D checks/domain registry/format adapter）。但**核心差异化非几何**结论建立在当前证据；需用tool benchmark更新。
- 反对“统一语义/开放式本体”：领域复杂，先核心小本体+DomainPack；不要上大而全BIM本体。
- 反对“所有工作都给Agent”：安全/法规/商业/预算由人/专业责任；AI辅助+责任分离。
