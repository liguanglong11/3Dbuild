# 05. G3 — DesignMethod 可执行契约与运行机制

> 目标：DesignMethod 是从知识到 Agent 能力的**可执行契约**，不是自然语言步骤/提示词/文档。正式 schema：`evidence/design-method.schema.json`；完整示例：`evidence/design-method.example.json`；种子registry：`evidence/design-method-registry.json`。**没有方法已进入 active/validated。** F-02的核心回复。

## 1. 契约必需字段（对应G3）

|字段|要求|
|---|---|
|id / name / version|稳定 `dm.<domain>.<name>.vN`；SemVer；变更语义兼容需升版|
|domain / sourceRefs / evidenceGrade|适用领域、来源（EvidenceRecord/knowledgeRefs）、证据等级；不是凭作者宣称|
|purpose / applicability / nonApplicability|专业问题、适用/不适用条件（含地区/用户群/阶段）|
|inputSchema|typed参数 JSON Schema：unit、type、required、enum、range、source; 默认缺失不自动填充|
|preconditions / requiredEvidence|版本已commit、单位/坐标、测量证据、权限；缺则NOT_VERIFIED并列出|
|steps|可执行步骤DAG。每步必须有 `id, op, executor, outputKey, onFailure`；如调用工具必须有 `toolCapability`；不得只写自然语言|
|toolCapabilities|`capabilityId@version`、required；无可用实现→blocked/alternate需通过等价测试|
|outputSchema + qualityRequirements|结构化输出、单位/精度/完整性/可重算性验收|
|validationRules|确定性核查（或受验证的专业评审）；每条`onFailure`状态|
|failurePolicies|错误码/条件/状态/是否可重试/阻断；不允许静默填默认|
|degradationPolicy|是否可降级：默认fail-closed；无法替代时NOT_VERIFIED；advisory标明|
|confidencePolicy|初值/继承规则/最小证据要求/独立review；不能用语义自评|
|evidenceRequirements|输出claim→输入/方法/工具版本/evidence id/hash|
|reviewRequirement|执行gate：auto/ professional/ user/ human/ authority; 谁可批准|
|executionClass|AUTO_CHECK / AUTO_WITH_GATE / PROFESSIONAL_CONFIRMATION / ADVISORY_ONLY / HUMAN_APPROVAL_REQUIRED|
|implementationState|SPEC_ONLY / PROTOTYPE / TESTED / VALIDATED（注意“有代码”不是“已验证”）|
|active / lifecycleState|DRAFT→REVIEWED→IMPLEMENTED→VALIDATED→ACTIVE→DEPRECATED；只有active且TESTED/VALIDATED才能自动调用|
|reviewerRefs / owner / validity|审核人、责任角色、有效期/版本|

**不合规例**：`steps:["analyze circulation"]` → 拒绝；没有 `toolCapability` 的执行步骤 → 拒绝；把source paper中的原则直接列为 `AUTO_CHECK` → 拒绝；`implementationState:VALIDATED` 却没有验证记录 → 拒绝。

## 2. 执行分类：谁能自动、谁只能建议

|executionClass|可用输出|必需gate|例|
|---|---|---|---|
|**AUTO_CHECK**|PASS/FAIL/NOT_VERIFIED等确定性诊断（scope内）|无human（可能commit需策略）；不得输出专业签章|面积/容量算术；量价覆盖率|
|**AUTO_WITH_GATE**|自动预评估+candidate；待gate后用作决策|具名reviewer批准/专业确认|比较评分、费用/面积选择进入决策|
|**PROFESSIONAL_CONFIRMATION**|输入复核/筛查/待办/初步清单；不得自动PASS|当地注册专业人员按版本/地区签认|无障碍、消防疏散、结构、热舒适/采光|
|**ADVISORY_ONLY**|假设/问题/取舍建议；不产生硬性PASS/FAIL|用户/专业评审可采不采|商业定位假设、pattern review、部分体验假设|
|**HUMAN_APPROVAL_REQUIRED**|仅提议；无授权不执行/变更|指定人类Owner/委员会及法务/预算|选案、真实商业策略、POE实验/数据采集|

**评审/责任**：reviewRequirement含 `requiredRoles`, `independentOfDesigner`, `signoffRequired`, `scope`, `expiresAt`。Evidence grade不因review升高，review是独立字段。

## 3. 执行生命周期与方法启用

```
DRAFT → REVIEWED → IMPLEMENTED → TESTED → VALIDATED → ACTIVE → DEPRECATED
(结构/source审查) (实现绑定) (contract tests) (独立review+fixture)
```
- **SPEC_ONLY**永不执行。`active=true`仅当：schema valid、工具绑定全部存在、实现状态TESTED/VALIDATED、测试/验证记录、审核人、地区范围明确。
- 一个method可以 `SPEC_ONLY` 作为研究说明，但绝不能自动执行或出现在“已具备”能力。种子 registry 十项均 `SPEC_ONLY`/active=false；T2实现不自动升级为Alpha方法；必须重新绑定契约、验收。

## 4. MethodRunner 运行协议（目标）

```
MethodRunner.run(methodRef, inputs, context):
  0. resolve exact id+version; check active/domain/applicability/region/evidence rules
  1. validate input schema/unit/required evidence; missing→Execution WAITING_INPUT + missing list
  2. compile steps DAG; check tool capability versions available
  3. per step: VALIDATE_INPUTS | COMPUTE | CALL_TOOL | GENERATE | CHECK | REQUIRE_REVIEW
       - record step input hash/output hash/tool call/evidence id/status/time
       - errors call failurePolicy; no silent retries; no fallback without tested equivalence
  4. run validationRules over outputs; compute status via explicit rule merge (min/any policy)
  5. output {output, evaluationCandidate, EvidenceRecord refs, trace}
```
- **Run 可重放**：pinned method/version, tool/version, input hash, seed；不可复现标nondeterministic并记录。
- **最小状态合并**：某必需输入UNKNOWN/PROPOSED等不能升为正式PASS。`ASSUMPTION_BASED`保留。两个独立verifier不一致→`CONFLICT`/`NOT_VERIFIED`，不取平均。
- **预算/超时/权限**：每步记录；工具失败用failurePolicy，不自动绕权。无tool/权限→`BLOCKED_EXTERNAL` executionStatus + `NOT_VERIFIED` eval；替代工具须有等价性验证。
- **可追溯**：EvaluationRecord.methodRef/inputsHash/trace/evidenceRefs/evaluator必填；AUTO结果也用独立校验器复算，不直接信LLM。
- **禁止**：LLM生成数值冒充执行；由设计Agent自证PASS；post-hoc修改阈值；在方法外手写“特殊分数”。

## 5. 失败与降级策略（统一码）

|触发|executionStatus|evaluationStatus|行为|
|---|---|---|---|
|必需输入缺失/冲突|WAITING_INPUT or CANCELLED|NOT_VERIFIED|列缺失和owner；不填值|
|输入格式/单位不合法|FAILED|FAIL|拒绝，requires correction|
|无可行解|SUCCEEDED/FAILED?（明确）|FAIL|保留冲突/无解理由，不生成伪方案|
|工具不可用/未授权|BLOCKED|NOT_VERIFIED|记录blocked capability; alternate only if validated|
|工具输出解析/校验失败|FAILED|NOT_VERIFIED|provenance; retry policy（最多N次）|
|假设/经验性方法|SUCCEEDED|ASSUMPTION_BASED|标advisory;不得决策硬门|
|不适用|—|NOT_APPLICABLE|需带原因，不能当0分/PASS|
|review未签|WAITING_REVIEW|NOT_VERIFIED|保持provisional；不能commit为决定|

## 6. Alpha建议方法（只证明可行性，不是清单）

|ID|类|实现状态|Alpha用途|不可宣称|
|---|---|---|---|---|
|dm.program_area_capacity.v1|AUTO_CHECK|SPEC_ONLY|AC-01/AR-01面积容量|占用法/容量合规|
|dm.circulation_clearance.v1|PROFESSIONAL_CONFIRMATION（几何初级筛查可自动，最终需专业）|SPEC_ONLY|路线/门洞 precheck|达不到规范/消防/无障碍通过|
|dm.option_comparison.v1|AUTO_WITH_GATE|SPEC_ONLY|预注册rubric比较|权重主观/不能一总分|
|dm.quantity_cost_coverage.v1|AUTO_CHECK|SPEC_ONLY|家具软装参考量价|工程预算/报价|
|dm.commercial_positioning_hypothesis.v1|ADVISORY_ONLY|SPEC_ONLY|商业定位/用户假设|实际收益/客流预测|
|dm.customer_journey_service_blueprint.v1|ADVISORY_ONLY|SPEC_ONLY|Customer journey/touchpoints|因果转化|
|dm.residential_lifestyle_requirements.v1|ADVISORY_ONLY|SPEC_ONLY|AR-01居住需求|代替住户确认|
|dm.storage_sufficiency.v1|AUTO_CHECK（规则需验证）|SPEC_ONLY|AR-01收纳初筛|普适人体标准|
|dm.daylight_ventilation_prescreen.v1|PROFESSIONAL_CONFIRMATION|SPEC_ONLY|数据完整性/flag|日照/热舒适合规|
|dm.poe_hypothesis_test.v1|HUMAN_APPROVAL_REQUIRED|SPEC_ONLY|真实项目/运营反馈|可无数据预测|

**状态词精确**：上述均未实现 Alpha runtime；"有无 T2 prototype"只作研究证据（A3-2-T2 25checks等），不继承method active。

## 7. 验证方法（每个method启用前）

- contract schema/negative fixtures; 缺输入/错单位/非法状态/无工具/无可行解/工具失败。
- golden not from prior design answer；用独立评测的受控 fixture（AC-01/AR-01）及隐藏变体。
- 自动结果独立重算（至少两个实现或人工核验）；重放确定；版本/证据/权限检查。
- 专业类方法必须有注册专业review；advisory类必须盲审评估是否混淆预测/建议。
- 缺一项→VALIDATED不通过、active=false。
