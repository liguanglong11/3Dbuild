# 02. F-02 — 执行/评价/结果/错误/证据状态分离

> 机器权威：`evidence/status-model.json`。修正 A3-4 无解写成 `SUCCEEDED/FAILED?`、`runStatus`/`PARTIAL`含混、没有resultStatus/evidenceStatus的问题。**设计模型，未实现。**

## 1. 为什么必须五字段分离

- `executionStatus`：**过程**是否正常完成（包括正常完成证明无解）。
- `evaluationStatus`：**设计结论**（通过/不通过/未验证/假设基础/不适用）。
- `resultStatus`：**可行性/求解结果**（可行/条件可行/不可行/未确定/待专业/不适用）。
- `errorCode`：诊断码；**non-null不等于执行失败**（正常无解是`SUCCEEDED`但`E_DESIGN_INFEASIBLE`）。
- `evidenceStatus`：证据充分性/审查状态（充分/暂定/不足/待审/不适用）。
五者不是单一有序等级，不得合成“runStatus”或平均分。`runStatus`和`PARTIAL`分别退化为executionStatus别名/INCOMPLETE。

## 2. 规范枚举

- **executionStatus**: PLANNED, RUNNING, WAITING_INPUT, WAITING_REVIEW, SUCCEEDED, INCOMPLETE, BLOCKED, FAILED, CANCELLED。
- **evaluationStatus**: PASS, FAIL, NOT_VERIFIED, ASSUMPTION_BASED, NOT_APPLICABLE（沿用）。
- **resultStatus**: FEASIBLE, FEASIBLE_CONDITIONAL, INFEASIBLE, UNDETERMINED, PENDING_PROFESSIONAL, NOT_APPLICABLE。
- **evidenceStatus**: SUFFICIENT, PROVISIONAL, INSUFFICIENT, AWAITING_REVIEW, NOT_APPLICABLE。
- **errorCode**: null; E_DESIGN_INFEASIBLE; E_TIMEOUT; E_BUDGET_EXHAUSTED; E_INPUT_INCOMPLETE; E_INPUT_INVALID; E_PRECONDITION_FAILED; E_TOOL_UNAVAILABLE; E_TOOL_ERROR; E_PERMISSION; E_PROFESSIONAL_REVIEW_REQUIRED; E_CANCELLED。
（`E_AREA_*`等method级detail code可以进一步细分，不改变这五点含义。）

## 3. 六类要求情形 → 状态组合（完整11行见JSON）

| 情形 | executionStatus | evaluationStatus | resultStatus | errorCode | evidenceStatus |
|---|---|---|---|---|---|
| 1a 求解器正常完成，且所有必需输入验证/可行解 | SUCCEEDED | PASS | FEASIBLE | null | SUFFICIENT |
| 1b 正常完成，可行但依赖假设（AC-01典型） | SUCCEEDED | ASSUMPTION_BASED | FEASIBLE_CONDITIONAL | null | PROVISIONAL |
| 2 正常完成并证明无解 | **SUCCEEDED** | **FAIL** | **INFEASIBLE** | E_DESIGN_INFEASIBLE | SUFFICIENT |
| 3 时间/资源限制，未证明有/无解 | INCOMPLETE | NOT_VERIFIED | UNDETERMINED | E_TIMEOUT/E_BUDGET_EXHAUSTED | INSUFFICIENT |
| 4a 输入数据不完整 | WAITING_INPUT | NOT_VERIFIED | UNDETERMINED | E_INPUT_INCOMPLETE | INSUFFICIENT |
| 4b 输入非法/前置条件违背 | BLOCKED | NOT_VERIFIED | UNDETERMINED | E_INPUT_INVALID/E_PRECONDITION_FAILED | INSUFFICIENT |
| 5a 工具外部依赖不可用/权限 | BLOCKED | NOT_VERIFIED | UNDETERMINED | E_TOOL_UNAVAILABLE/E_PERMISSION | INSUFFICIENT |
| 5b 工具崩溃/异常/坏返回 | FAILED | NOT_VERIFIED | UNDETERMINED | E_TOOL_ERROR | INSUFFICIENT |
| 6 需要专业人员判断 | WAITING_REVIEW | NOT_VERIFIED | PENDING_PROFESSIONAL | E_PROFESSIONAL_REVIEW_REQUIRED | AWAITING_REVIEW |
| 7 用户/策略取消失败/未继续 | CANCELLED | NOT_VERIFIED | UNDETERMINED | E_CANCELLED | INSUFFICIENT |
| 8 不适用 | SUCCEEDED | NOT_APPLICABLE | NOT_APPLICABLE | null | NOT_APPLICABLE |

**硬规则**：只有 executionStatus=SUCCEEDED 才可产生 PASS/FAIL/ASSUMPTION_BASED/NOT_APPLICABLE；WAITING_REVIEW 须由专业reviewer另发 EvaluationRecord 后才可形成 verdict。超时/缺输入/工具不可用/崩溃/取消/权限问题不得是设计FAIL。无解仅当有unsat proof/无可行候选 + solver正常完成；不能把“还没找到”当证明。PASS requires SUFFICIENT；ASSUMPTION_BASED→PROVISIONAL；NOT_VERIFIED→INSUFFICIENT或AWAITING_REVIEW。若多个维度/候选，保留分项，不平均；aggregate outcome只对完整的评价scope给结论，否则NOT_VERIFIED/UNDETERMINED并列出未决。

## 4. 输出结构（DesignExecution.outcome）

```
DesignExecution.outcome = {
  executionStatus, resultStatus, evaluationStatus, errorCode, evidenceStatus,
  summary, missingRequirements[], limitations[], conflictRefs[]?, proofRefs[]?,
  evaluationRecordRefs[]
}
```
- `DesignExecution.outcome`是**唯一五字段聚合视图**；`EvaluationRecord`按维度仍有自己的 `evaluationStatus/resultStatus/evidenceStatus/errorCode/executionRef`（coherence校验：不得与聚合矛盾）。
- `proofRefs`: 无解时 unsat proof/conflict reasons；`missingRequirements`: 缺输入/owner/required evidence。
- `evidenceRefs`统一来源；错误/限制不可藏在message。

## 5. F-03 联动（面积无解与异常）

- AC-01 面积输入完整、solver正常证明 Σmin>249.48 或 Σmax<249.48 → `SUCCEEDED + FAIL + INFEASIBLE + E_DESIGN_INFEASIBLE (+ detail E_AREA_MIN_EXCEEDS_NET/E_AREA_MAX_BELOW_NET) + SUFFICIENT`。
- 缺墙/柱/井几何 → `WAITING_INPUT + NOT_VERIFIED + UNDETERMINED + E_INPUT_INCOMPLETE + INSUFFICIENT`；min>max/非法polygon/单位 → `BLOCKED + NOT_VERIFIED + UNDETERMINED`，不是design FAIL。
- 面积合规但全部基于fixture假设 → `SUCCEEDED + ASSUMPTION_BASED + FEASIBLE_CONDITIONAL + PROVISIONAL`；不能作正式PASS/施工依据。
- 面积重叠/多计 → validator判`FAIL`（SUCCEEDED前提是输入合法且计算正常运行）；out-of-tolerance→FAIL；不能以纯数值sum掩盖union/overlap。

## 6. 写入/消费字段（已同步）

- `DesignExecution` 移除`runStatus`/`PARTIAL`，用 `outcome`（五字段）+ `evaluationRecordRefs`。
- `EvaluationRecord` 原来的`status`统一为`evaluationStatus`，增加`resultStatus/evidenceStatus/errorCode/executionRef`。
- `EvidenceRecord.evidenceGrade`仍是证据来源等级（A–D）；`evidenceStatus`是本次评价的证据充分性/权威状态，**两者不同**。
- Runtime错误示例：`E_METHOD_NOT_ACTIVE`、`E_METHOD_STATE_CONFLICT`、`E_TOOL_ERROR`、`E_TIMEOUT`；不得以`BLOCKED_EXTERNAL`代替 tool error。
- Benchmark：假阴性? 超时/坏工具不得计 “design fail”；应计可靠性/未验证；正常unsat算设计未通过但有证明。

## 7. 状态转换（executionStatus）

`PLANNED→RUNNING→{SUCCEEDED,INCOMPLETE,WAITING_INPUT,WAITING_REVIEW,BLOCKED,FAILED,CANCELLED}`；`WAITING_INPUT/WAITING_REVIEW→RUNNING or CANCELLED`；上述terminal状态不再转。没有PARTIAL。更细的 `errorCode`区分原因。此转换与F-01的DesignMethod生命周期无关系。
