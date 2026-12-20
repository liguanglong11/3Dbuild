# 05. G3 — DesignMethod 可执行契约与运行机制（A3-4-FR 修正版）

> **A3-4-FR 修订（2026-12-21）**：修复 F-01（生命周期双字段冲突）与 F-02（无解/异常状态混淆）。`lifecycleState` 是唯一权威状态；旧 `implementationState`/`active` 退役（只留兼容映射）；状态组合以 `../A3-4-FR_2026-12-21/evidence/status-model.json` 为准。原始finding/修订状态见 `../A3-4-FR_2026-12-21/README.md`；本题尚未经独立复审。**本轮仍是设计契约，不是实现。**

> DesignMethod 是 Agent 可执行契约，不是自然语言步骤/提示词/文档。Schema：`evidence/design-method.schema.json`；example：`evidence/design-method.example.json`；种子registry：`evidence/design-method-registry.json`；完整状态机：`../A3-4-FR_2026-12-21/evidence/method-lifecycle-model.json`。未实现/未验证方法绝不称为可执行。

## 1. 契约必需字段（对应G3）

|字段|要求|
|---|---|
|id / name / version|稳定 `dm.<domain>.<name>.vN`；SemVer；语义变更升版，新版本从 DRAFT 开始|
|domain / sourceRefs / evidenceGrade|适用领域、来源、证据等级；不是凭作者宣称|
|purpose / applicability / nonApplicability|专业问题、适用/不适用条件（含地区/用户群/阶段）|
|inputSchema|typed JSON Schema：unit/type/required/enum/range/source；默认缺失不自动填|
|preconditions / requiredEvidence|committed revision、单位/坐标、测量证据、权限；缺则 NOT_VERIFIED 并列清单|
|steps|可执行 DAG：每步须有 `id, op, executor, outputKey, onFailure`；调工具须 `toolCapability`；仅自然语言步骤非法|
|toolCapabilities|`capabilityId@version`、required；无实现→BLOCKED，fallback需等价验证|
|outputSchema / qualityRequirements|结构化输出、单位/精度/完整性/可重算要求|
|validationRules|确定性规则或受验证的专业评审，含 onFailure|
|failurePolicies / degradationPolicy|失败/降级按 F-02 矩阵：不得伪 PASS/FAIL；默认 fail-closed|
|confidencePolicy / evidenceRequirements|置信度按证据等级/适用性/独立审核；claim→inputs/method/tool/evidence/hash|
|reviewRequirement|gate：AUTO / PROFESSIONAL / USER / HUMAN / AUTHORITY；评价者独立于设计者|
|executionClass|AUTO_CHECK / AUTO_WITH_GATE / PROFESSIONAL_CONFIRMATION / ADVISORY_ONLY / HUMAN_APPROVAL_REQUIRED（权限类型，不是生命周期）|
|**lifecycleState**|**唯一权威生命周期字段**：DRAFT / REVIEWED / IMPLEMENTED / TESTED / VALIDATED / ACTIVE / DEPRECATED（见§3）|
|gateRecords / transitionRefs|各转换的审核/实现/测试/验证/启用证据引用；转换规则要求才允许变更 state|
|reviewerRefs / owner / validity|具名 reviewer/责任角色/scope/有效期|

**退役字段（仅为兼容输入/读取视图）**：旧 `implementationState` 与 `active` 不再是权威、不得写入新契约。旧值 `SPEC_ONLY`→DRAFT；`PROTOTYPE`→IMPLEMENTED 只在绑定完整时；`TESTED`→TESTED 只在测试记录存在；`VALIDATED`→VALIDATED 只在独立验证记录存在；旧 `active=true` 不得跳过门赋 ACTIVE。若旧字段互相矛盾 → `E_STATE_CONFLICT` 隔离待审；不得取“更高级”状态。详见FR方法生命周期模型。

**不合规例**：`steps:["analyze circulation"]`→拒绝；无 `toolCapability` 的执行步骤→拒绝；原则性论文直接标 `AUTO_CHECK`→拒绝；`lifecycleState=VALIDATED` 无独立验证报告→拒绝；`lifecycleState=ACTIVE` 无启用审批→拒绝；旧 `active=true` 直接当可执行→拒绝。

## 2. 执行权限类型：谁能自动、谁只能建议

|executionClass|可用输出|必需gate|例|
|---|---|---|---|
|AUTO_CHECK|PASS/FAIL/NOT_VERIFIED等 scope 内确定性诊断|无human；commit按策略|面积/容量算术；量价覆盖率|
|AUTO_WITH_GATE|自动预评估+candidate；gate后用于决策|具名reviewer批准/专业确认|比较评分、费用/面积选择|
|PROFESSIONAL_CONFIRMATION|筛查/待办/issue list；不得自动PASS|当地注册专业人员按版本/地区签认|无障碍、消防、结构、热舒适/采光|
|ADVISORY_ONLY|假设/问题/取舍建议；不产生硬性PASS/FAIL|用户/专业评审可采不采|商业定位假设、pattern review|
|HUMAN_APPROVAL_REQUIRED|仅提议；无授权不执行/变更|指定Owner/委员会及法务/预算|选案、真实商业策略、POE/数据采集|

**评审/责任**：reviewRequirement 含 roles、independentOfDesigner、signoffRequired、scope、expiresAt。Evidence grade与review独立性分字段，不因review自动升级。

## 3. F-01 唯一生命周期（lifecycleState）

```
DRAFT → REVIEWED → IMPLEMENTED → TESTED → VALIDATED → ACTIVE → DEPRECATED
  └────────────────────── 任一非终态可经审批 → DEPRECATED ─────────────────────┘
```
**只允许这些向前转换，不能跳级；任何契约语义变化都必须新建版本并回到 DRAFT，不能沿用旧版本已验证状态。** 转换被拒时状态留在原阶段并记录拒绝事件，不假装通过。

|状态|准确定义/进入要求|能否执行|
|---|---|---|
|DRAFT|方法契约草案，内容可能不全；无通过审核|否|
|REVIEWED|内容/适用性/来源/证据/评审要求经独立content review通过；尚未认为已实现|否|
|IMPLEMENTED|所有步骤绑定到具体实现/工具capability版本，契约/schema验证完成；未要求全部tests通过|否|
|TESTED|该版本的contract tests、负例、可重复性测试全部通过；尚未独立领域验证|否|
|VALIDATED|独立validation report接受，指明scope/fixtures/limits；验证者非实现者|否（尚未启用）|
|ACTIVE|有具名activation/allow-list记录，scope/region/validUntil，之前门均有效；对声明scope可执行|**仅在运行前置/时效都通过时**|
|DEPRECATED|退役，不再新执行；历史引用可读；本版本终态，可建新版本|否|

**不可跳过**：DRAFT→ACTIVE、REVIEWED→VALIDATED、IMPLEMENTED→ACTIVE、TESTED→ACTIVE、VALIDATED→TESTED、DEPRECATED→ACTIVE等一律非法。状态不可由旧 `active` 布尔/最新证据/UI显式覆盖。

**可执行 predicate（只读视图）**：`isExecutable(method,now) = lifecycleState==ACTIVE AND activation.valid(now) AND validation.accepted AND validation.notExpired(now) AND all required capability bindings available AND no blocking review gate`。所以“ACTIVE但过期/工具缺失”仍不可跑；`lifecycleState`仍是唯一 state 权威，predicate不是第二个状态字段。

**旧字段兼容**：只做迁移导入的hint。以证据门重算最高达到的状态，证据不足就降到低状态；不得自动 ACTIVE；新旧字段冲突→隔离。A3-4 seed registry 十项目前规范化为 **DRAFT / executable=false**（没有review、implementation、test、validation、activation证据）。T2 isolation prototype 不自动升级为 Alpha method。

## 4. MethodRunner 运行协议（目标）

```
MethodRunner.run(methodRef, inputs, context):
  0. resolve exact id+version; isExecutable? else E_METHOD_INACTIVE/E_METHOD_NOT_VALIDATED
     check domain/applicability/region/evidence/required capabilities
  1. validate input schema/unit/required evidence; missing→executionStatus WAITING_INPUT; no default fill
  2. compile step DAG; ensure toolCapability versions available; unavailable→BLOCKED/E_TOOL_UNAVAILABLE
  3. per step: VALIDATE_INPUTS | COMPUTE | CALL_TOOL | GENERATE | CHECK | REQUIRE_REVIEW
       record step input hash/output hash/tool call/evidence id/time/errorCode; failures per policy
  4. run validationRules; choose five-field outcome per FR status-model (NOT just executionStatus)
  5. return DesignExecution + candidate/EvaluationRecord refs + EvidenceRecord refs + trace
```
- execution ran normally does not mean PASS; proven no solution is `executionStatus=SUCCEEDED`, `evaluationStatus=FAIL`, `resultStatus=INFEASIBLE`, `errorCode=E_DESIGN_INFEASIBLE`.
- timeout→`INCOMPLETE/NOT_VERIFIED/UNDETERMINED/E_TIMEOUT/INSUFFICIENT`; tool crash→`FAILED/.../E_TOOL_ERROR`; missing input→`WAITING_INPUT/.../E_INPUT_INCOMPLETE`; professional→`WAITING_REVIEW/NOT_VERIFIED/PENDING_PROFESSIONAL/E_PROFESSIONAL_REVIEW_REQUIRED/AWAITING_REVIEW`。**不得把这些误报设计 FAIL**。
- **Run可重放**：pinned method/version、tool/version、input hash、seed；不可复现标nondeterministic；预算/超时/权限记录；output hash。
- **最小状态合并**：UNKNOWN/PROPOSED输入不能升正式PASS；`ASSUMPTION_BASED`→`resultStatus=FEASIBLE_CONDITIONAL`, `evidenceStatus=PROVISIONAL`；独立verifier冲突→NOT_VERIFIED/CONFLICT不取平均；无 required evidence→NOT_VERIFIED。
- **禁止**：LLM数值冒充执行；设计Agent自证PASS；post-hoc改阈值/证据；缺工具静默换默认；将 PARTIAL 当模糊结果（已移除，用 INCOMPLETE）。

## 5. F-02 五字段状态矩阵（摘要；完整表 `.json`）

**ownership**：`DesignExecution.outcome.executionStatus`（运行是否正常结束）；`EvaluationRecord.evaluationStatus`（设计/约束评价）；`EvaluationRecord.resultStatus`（可行性结果）；`errorCode`（稳定诊断码，non-null不等于runtime失败）；`evidenceStatus`（证据是否足够）。

|情形|executionStatus|evaluationStatus|resultStatus|errorCode|evidenceStatus|
|---|---|---|---|---|---|
|正常求得已验证可行|SUCCEEDED|PASS|FEASIBLE|null|SUFFICIENT|
|正常求得、仅假设条件下可行（AC-01典型）|SUCCEEDED|ASSUMPTION_BASED|FEASIBLE_CONDITIONAL|null|PROVISIONAL|
|正常完成、证明无解|**SUCCEEDED**|**FAIL**|**INFEASIBLE**|E_DESIGN_INFEASIBLE|SUFFICIENT|
|超时/资源限制，无证明|INCOMPLETE|NOT_VERIFIED|UNDETERMINED|E_TIMEOUT/E_BUDGET_EXHAUSTED|INSUFFICIENT|
|缺输入/输入非法/前置不满足|WAITING_INPUT or BLOCKED|NOT_VERIFIED|UNDETERMINED|E_INPUT_INCOMPLETE/E_INPUT_INVALID/E_PRECONDITION_FAILED|INSUFFICIENT|
|工具不可用/权限（外依）|BLOCKED|NOT_VERIFIED|UNDETERMINED|E_TOOL_UNAVAILABLE/E_PERMISSION|INSUFFICIENT|
|工具崩溃/异常/坏返回|FAILED|NOT_VERIFIED|UNDETERMINED|E_TOOL_ERROR|INSUFFICIENT|
|需专业人员判断|WAITING_REVIEW|NOT_VERIFIED|PENDING_PROFESSIONAL|E_PROFESSIONAL_REVIEW_REQUIRED|AWAITING_REVIEW|
|取消|CANCELLED|NOT_VERIFIED|UNDETERMINED|E_CANCELLED|INSUFFICIENT|
|不适用|SUCCEEDED|NOT_APPLICABLE|NOT_APPLICABLE|null|NOT_APPLICABLE|

- `evaluationStatus` 保持五值 PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED/NOT_APPLICABLE。
- **precedence**：只有 executionStatus=SUCCEEDED 才能有 PASS/FAIL/ASSUMPTION_BASED；WAITING_REVIEW 之后须另发专业 EvaluationRecord；任何执行异常/输入缺/超时不得为 FAIL。PASS需SUFFICIENT；ASSUMPTION_BASED对应PROVISIONAL；NOT_VERIFIED对应INSUFFICIENT或AWAITING_REVIEW。
- **normal no-solution** 不是 runtime failure：保留 unsat proof/conflictReasons，不给伪候选，是设计的有效结论。异常不能当无解。
- 多候选/多维度时保留 EvaluationRecord 分项，禁止平均/掩盖；aggregate outcome只在所需硬门全部有确定评价时成立，否则列出未决项。

## 6. Alpha建议方法（全部DRAFT，不可执行；只说明候选）

|ID|executionClass|lifecycleState|用途|不可宣称|
|---|---|---|---|---|
|dm.program_area_capacity.v1|AUTO_CHECK|DRAFT|AC-01/AR-01面积容量|占用法/容量合规|
|dm.circulation_clearance.v1|PROFESSIONAL_CONFIRMATION|DRAFT|路线/门洞precheck|规范/消防/无障碍通过|
|dm.option_comparison.v1|AUTO_WITH_GATE|DRAFT|预注册rubric比较|权重主观/不能一总分|
|dm.quantity_cost_coverage.v1|AUTO_CHECK|DRAFT|家具软装参考量价|工程预算/报价|
|dm.commercial_positioning_hypothesis.v1|ADVISORY_ONLY|DRAFT|商业定位/用户假设|实际收益/客流预测|
|dm.customer_journey_service_blueprint.v1|ADVISORY_ONLY|DRAFT|Journey/touchpoints|因果转化|
|dm.residential_lifestyle_requirements.v1|ADVISORY_ONLY|DRAFT|AR-01居住需求|代替住户确认|
|dm.storage_sufficiency.v1|AUTO_CHECK|DRAFT|AR-01收纳初筛|普适人体标准|
|dm.daylight_ventilation_prescreen.v1|PROFESSIONAL_CONFIRMATION|DRAFT|数据完整性/flag|日照/热舒适/采光合规|
|dm.poe_hypothesis_test.v1|HUMAN_APPROVAL_REQUIRED|DRAFT|真实项目/运营反馈|无数据预测|

**状态词精确**：十项目前均 DRAFT，没有review/test/validation/activation gate证据；T2原型不继承为Alpha method。不得将“DRAFT”当作可执行。

## 7. 验证/测试与启用门

- schema/negative fixtures: 缺输入、错单位、非法状态转换、无工具、无可行解、工具失败、timeout。
- 转换测试覆盖 F-01：逐条合法转换成功、所有跳级/逆序非法、DEPRECATED终态、旧字段冲突隔离。
- 状态测试覆盖 F-02：可行/条件可行/无解/超时/缺输入/工具异常/专业pending；execution FAIL不得design FAIL。
- 面积测试覆盖 F-03：gross 264.96≠usable252≠net249.48；column/shaft扣除；sum six=net；all-max300不要求；overlap/overalloc/unallocated/unknown冲突。
- 自动结果独立重算；重放确定；版本/证据/权限检查；专业类需注册review；advisory类盲审防伪预测。
- 每道门缺一项→不能进入下一 lifecycleState，状态留在原处，active/can-execute false；**not implemented=不能执行**。
