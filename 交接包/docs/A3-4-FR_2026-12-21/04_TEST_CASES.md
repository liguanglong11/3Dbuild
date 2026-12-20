# 04. A3-4-FR 状态转换、状态组合与面积边界测试设计

> **这些是设计级测试案例，不是已经实现的unit tests或通过的product test。** 机器可读：`state-transition-test-cases.json`（合法11/非法10/gate+legacy12）、`status-model.json#cases`（11）、`area-model-ac01.json#boundaryCases`（12）。将来实现时须转成测试；本文不能声称代码通过。

## 1. F-01 DesignMethod lifecycle 转换 test cases

|类别|ID例|输入/前提|预期|
|---|---|---|---|
|合法forward|T-L01..T-L05|逐门证据齐：审核→实现绑定→contract/negative tests→独立validation→activation|每次只能成功到下一 state；未到ACTIVE不可执行|
|合法退役|…deprecation transitions|任一非终态+deprecation record/reason|→DEPRECATED；终态；不能再ACTIVE|
|跳级/逆序非法|T-I01 DRAFT→ACTIVE；T-I02 REVIEWED→VALIDATED；T-I03 IMPLEMENTED→ACTIVE；T-I04 TESTED→ACTIVE；T-I05 VALIDATED→TESTED；T-I06 DEPRECATED→ACTIVE；+DRAFT→IMPLEMENTED、REVIEWED→TESTED、IMPLEMENTED→VALIDATED、ACTIVE→DRAFT|只有源状态无门证据/转换表无该edge|REJECT `E_METHOD_STATE_TRANSITION`; state不变；不通过|
|缺门|T-G01 DRAFT→REVIEWED无独立review；T-G02 REVIEWED→IMPL无binding；T-G03 test fail；T-G04 no independent validation；T-G05 no activation|门缺/失败|state仍原地；记录拒绝；绝不自动升/执行|
|过期/工具缺失|T-G06 ACTIVE + expired validation或capability unavailable|—|lifecycle仍旧ACTIVE但`isExecutable=false`; block `E_VALIDATION_EXPIRED/E_TOOL_UNAVAILABLE`; 不报PASS|
|legacy|T-L01 old implementationState=SPEC_ONLY/active=false/lifecycle DRAFT|无任何门证据|规范化DRAFT；executable=false|
|legacy冲突|T-L03 old implementationState=PROTOTYPE/active=true/lifecycle DRAFT|字段冲突|`E_STATE_CONFLICT` quarantine; 不取高状态|
|legacy伪已验|T-L02 old validationState=VALIDATED/active=true no validation report|无gate evidence|不得auto ACTIVE/VALIDATED；落到有证据状态（若无→DRAFT）并审计|
|语义改动|T-N01 ACTIVE contract changed|语义不可兼容|新version从DRAFT；不能继承旧验证/ACTIVE|
|重复转换|T-N02 REVIEWED→REVIEWED|not an allowed edge|reject；不得记为成功事件|
|退役|T-N03 ACTIVE→DEPRECATED|record存在|成功；禁止新运行；历史可读|
**任一非法/缺门后，必须 state unchanged + 记录失败; 不允许 log succeeded/executable。**

## 2. F-02 五字段状态组合 test cases（完整见 status-model.json）

必测：
1. **FEASIBLE_VERIFIED**（S1a）：SUCCEEDED/PASS/FEASIBLE/null/SUFFICIENT。
2. **FEASIBLE_CONDITIONAL**（S1b）：AC-01 fixture假设→SUCCEEDED/ASSUMPTION_BASED/FEASIBLE_CONDITIONAL/null/PROVISIONAL。
3. **PROVEN_INFEASIBLE**（S2）：**必须SUCCEEDED、FAIL、INFEASIBLE、E_DESIGN_INFEASIBLE、SUFFICIENT**；保留proof/conflictReasons；无伪候选。
4. **TIMEOUT**（S3）：INCOMPLETE/NOT_VERIFIED/UNDETERMINED/E_TIMEOUT/INSUFFICIENT；不能FAIL。
5. **MISSING_INPUT**（S4a）：WAITING_INPUT/NOT_VERIFIED/UNDETERMINED/E_INPUT_INCOMPLETE/INSUFFICIENT；不填默认。
6. **INVALID_PRECONDITION**（S4b）：BLOCKED/NOT_VERIFIED/UNDETERMINED/E_INPUT_INVALID或E_PRECONDITION_FAILED/INSUFFICIENT。
7. **TOOL_UNAVAILABLE**（S5a）：BLOCKED/NOT_VERIFIED/UNDETERMINED/E_TOOL_UNAVAILABLE或E_PERMISSION/INSUFFICIENT。
8. **TOOL_ERROR**（S5b）：FAILED/NOT_VERIFIED/UNDETERMINED/E_TOOL_ERROR/INSUFFICIENT。
9. **PROFESSIONAL_REQUIRED**（S6）：WAITING_REVIEW/NOT_VERIFIED/PENDING_PROFESSIONAL/E_PROFESSIONAL_REVIEW_REQUIRED/AWAITING_REVIEW。
10. **CANCELLED**（S7）：CANCELLED/NOT_VERIFIED/UNDETERMINED/E_CANCELLED/INSUFFICIENT。
11. **NOT_APPLICABLE**（S8）：SUCCEEDED/NOT_APPLICABLE/NOT_APPLICABLE/null/NOT_APPLICABLE。
Negative assertions: non-SUCCEEDED不得PASS/FAIL; normal infeasible不得runtime FAILED/BLOCKED; timeout不得FAIL; PASS需SUFFICIENT; ASSUMPTION_BASED不得被当作正式PASS; `errorCode`non-null≠runtime fail; no PARTIAL; `runStatus` not authority.

## 3. F-03 AC-01 面积边界/冲突 test cases

|ID|case|数字/预期|
|---|---|---|
|AREA-01|baseline fixture|net249.48; ranges198–300; within range; result conditional due fixture assumptions; NOT all-max|
|AREA-02|use gross264.96 as program sum|excess15.48 >net → invalid E_AREA_OVER_ALLOCATION; cannot PASS|
|AREA-03|use usable252 before column/shaft|excess2.52 → reject; must use net249.48|
|AREA-04|over-demand: retail min140 (total min270)|deficit20.52 → normal proof SUCCEEDED+FAIL+INFEASIBLE|
|AREA-05|all-max lower total217<249.48|gap32.48 → infeasible; cannot allocate full net without exceeding max|
|AREA-06|require all six max300|INCORRECT requirement; 300>net; not a target; baseline not fail for not reaching all max|
|AREA-07|two zones overlap5m², numeric sum249.48|union244.48; E_AREA_OVERLAP → FAIL; sum alone can't PASS|
|AREA-08|sum246.48,3m² unassigned|E_AREA_UNALLOCATED; no PASS|
|AREA-09|sum249.47 (diff0.01) vs249.469(diff0.011)|0.01 within tolerance; 0.011 fail|
|AREA-10|missing wall thickness/column/shaft geometry|WAITING_INPUT/BLOCKED+NOT_VERIFIED+UNDETERMINED+INSUFFICIENT; no defaults|
|AREA-11|min>max / invalid polygon/unit|BLOCKED+NOT_VERIFIED+UNDETERMINED+E_INPUT_INVALID; not design FAIL|
|AREA-12|unknown equipment affecting net|UNKNOWN/NOT_VERIFIED; no claim complete|
Additional shape: allowed shared boundary = 0 area; no interior overlap; six sum exact; all zone in interior; union covers net; blocked by column/shaft not assignable. Area precision coordinates0.001m, area0.01m²; tolerance0.01m².

## 4. 执行/测试状态

当前：`DESIGNED_NOT_IMPLEMENTED_UNIT_TESTS`；**未运行任何 product unit test**；这与`SELF_REVIEW_PASS`（文档一致性检查）不同。若后续实现需：contract unit tests + transition table property tests + area example compute + independent review。此处无代码/无实现。
