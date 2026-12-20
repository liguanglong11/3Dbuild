# A3-4-FR — Findings Resolution(2026-12-21)

> **范围：**仅 findings 修正、架构契约澄清、研究文档/测试设计更新。**没有产品代码/Design Core Alpha 实现，没有合并 A3-2 分支，没有生产部署、Vena数据编辑、469 dirty清除、真实项目设计修改，也没有启动 A0/A1 开发。**
> **基础：** A3-4 固定内容 commit **`b63e33b264a252ebc4949b158994461397cc96f0`** / round **`3DBUILD-20261221-04`**；本轮从当前 main `97a8b825…`（含 A3-4 发布记录，内容与 b63 相同）建 FR 分支。
> **本轮 FIXED DELIVERY round：** `3DBUILD-20261221-05`（待发布；基于 round04/b63e33b 的 findings 修正）。
> **状态：** A3-4-FR 文档与契约自审 **`SELF_REVIEW_PASS`**（仅代表修正提交）；**原始 findings 未被标 closed/accepted**，修正状态均为 **`HARNESS_RESOLUTION_SUBMITTED_PENDING_INDEPENDENT_REVIEW`**。A0/A1立项 **`BLOCKED_BY_HUMAN_DECISION`**；真实数据/专业确认 **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**；产品开发/部署 **`NOT_AUTHORIZED`**。

## 读什么

1. [00_FINDINGS_RESOLUTION_SUMMARY.md](00_FINDINGS_RESOLUTION_SUMMARY.md) — 修改清单、根因、前后对比、影响文件和结果；先看这个。
2. [01_F01_METHOD_LIFECYCLE.md](01_F01_METHOD_LIFECYCLE.md) — F-01：唯一 lifecycleState、七态、转换、审核/实现/测试/验证/启用门、兼容性。
3. [02_F02_OUTCOME_STATUS_MODEL.md](02_F02_OUTCOME_STATUS_MODEL.md) — F-02：executionStatus / evaluationStatus / resultStatus / errorCode / evidenceStatus 六类情形全表。
4. [03_F03_AC01_AREA_MODEL.md](03_F03_AC01_AREA_MODEL.md) — F-03：gross/ usable/ net、墙柱井设备、circulation、overlap、精度、全部约束、252→249.48。
5. [04_TEST_CASES.md](04_TEST_CASES.md) — 状态转换/状态组合/面积边界和冲突测试设计（设计，不是实现测试）。
6. [05_IMPACT_AND_CONSISTENCY.md](05_IMPACT_AND_CONSISTENCY.md) — 影响范围、交叉引用、自审。
7. [06_ORIGINAL_FINDINGS_REGISTER.md](06_ORIGINAL_FINDINGS_REGISTER.md) — 原始审查 finding 原文与未关闭标记（JSON：evidence/findings-register.json）。
8. 机器模型：`evidence/method-lifecycle-model.json`, `status-model.json`, `area-model-ac01.json`, `state-transition-test-cases.json`, `impact-analysis.json`, `consistency-checks-fr.json`等；合并版 `A3_4_FR_FINDINGS_RESOLUTION.md`。

## 修改了什么（一句话）

- **F-01**：`DesignMethod.lifecycleState` 是**唯一**可写权威状态，七态含 TESTED；旧 `implementationState`/`active` 退役为 legacy/派生视图。只有 ACTIVE 且 `isExecutable(method,now)` 可执行；十个 seed 统一为 **DRAFT/executable=false**，绝不因旧 SPEC_ONLY 被当作可执行。
- **F-02**：将“运行正常完成”与“设计可行/结论”彻底分开。正常证明无解 = **SUCCEEDED + FAIL + INFEASIBLE + E_DESIGN_INFEASIBLE + SUFFICIENT**；超时/缺输入/工具异常/权限 = **NOT_VERIFIED + UNDETERMINED**，不得误报设计 FAIL；专业待判 = **WAITING_REVIEW + NOT_VERIFIED + PENDING_PROFESSIONAL + AWAITING_REVIEW**。
- **F-03**：AC-01 不再把 252 当 gross，也绝不把 252/264.96当可分配总数：**gross(外轮廓含假定0.20外墙)=264.96；usable(外墙内侧)=252.00；net usable=252−0.36柱−2.16井=249.48**。六类program（circulation为独立第六类，只一次）总和=249.48±0.01；各自min–max；不重叠、不漏计；**不要求全部max300**。区间198–300保持原样。

## 状态边界

- 本轮修正**不修改** A3-4 产品方向（商业第一域/住宅泛化）、架构原则、AC-01任务目标、评估任务方向；
- A3-4 原有 A3-3 finding 回应（旧 F-01..F-05）保留在 `../A3-4_2026-12-21/13_FINDINGS_AND_SELF_REVIEW.md`；**别与 A3-4-FR 的 F-01/F-02/F-03 混淆**，新审查 label 在本目录为 `A34-FR-F-01`等。
- 不把 “ChatGPT review 提出” 的 finding 改写成已关闭；需要 ChatGPT/Human 复审后才可能 `accepted/closed`。
- 不把自审、设计测试案例当实现测试/产品通过。
