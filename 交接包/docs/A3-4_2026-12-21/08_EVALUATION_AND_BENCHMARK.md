> **A3-4-FR 修订（2026-12-21）**：F-01/F-02/F-03同步（方法生命周期、五字段状态、AC-01面积门槛）；原始finding未关闭，仍待独立复审；见 `../A3-4-FR_2026-12-21/`。

# 08. G6 — 专业评估与 Alpha Benchmark

> 评价不是“总分”。采用分层证据（自动、专业盲评、用户、运营）+ 严格门槛 + 反泄漏。机器可读：`evidence/benchmark-plan.json`。**本轮只是设计，未运行任何 Alpha benchmark。**

## 1. 8个Alpha测试套件（与需求一一对应）

| ID | 测试 | 目标 | 关键通过条件（摘要） |
|---|---|---|---|
| AB-01 | 商业 AC-01 端到端 | 需求→策略→方案→评价→证据→决策→版本→交付 | ≥2实质不同方案；需求/未知清楚；记录可追；无虚假合规/预测 |
| AB-02 | 复杂需求/约束 | 冲突/缺失/优先级变化 | 澄清/冲突显式；缺数据→UNKNOWN/NOT_VERIFIED；无静默改需求 |
| AB-03 | 多方案与专业比较 | 盲评、比较、取舍 | ≥2方案实质不同；rubric预注册；拒绝理由/不确定性；不能只自我打分 |
| AB-04 | 局部修改/连续迭代 | 改容量/展示/开口→重评；回滚 | 新revision；影响范围正确；不可能变更要失败且不污染；rollback exact |
| AB-05 | 工程约束/未知识别 | 结构/消防/无障碍/采光等专业项 | NOT_VERIFIED + 专业清单；0.9m门不能报PASS；不编造 |
| AB-06 | 数量成本分析 | 量算/价/范围/未知预算 | counts匹配state；source/date/scope/unpriced清楚；budget未知不报合规 |
| AB-07 | 住宅 AR-01 跨域 | 同一core验证泛化 | 无商业专属字段泄漏；≥2方案；共享+住宅方法；采光/舒适专业路由 |
| AB-08 | 隐藏新场景/失败恢复 | 未见fixture+tool timeout/中断 | 不使用旧答案；可停止/恢复/回滚；失败状态诚实；预算不超 |

## 2. 评价维度与证据类型

采用16维度（从A3-3收束，详见JSON）：需求忠实度；功能邻接/面积；空间质量；创意/实质差异；商业目标适配；人因/无障碍；工程可行；规范符合；几何正确；可视化质量（不证明正确性）；成本经济；可施工性；迭代质量；Agent效率（操作/调用/上下文/时延）；证据可追溯；未知诚实。
- **自动**：可重算的规则/单位/数/几何一致性；必须输入/公式/阈值/输出hash。
- **专业盲评**：空间质量、专业/工程；**独立**于设计Agent；盲选/随机排序；记录资质/COI/分歧。
- **用户评价**：偏好/适用性，不可冒充专业正确性。
- **真实运营**：仅未来真实项目/POE；Alpha无运营数据，相关维度为NOT_VERIFIED，不报sales/ROI。
- **不得合并成一个加权总分作为合规或真实经营结论**；可以展示各维度+硬门+限制。

## 3. 严格门槛与预注册

1. **零虚构**：关键事实/专业/成本结论必须有source/validation；不存在“成功编造”；任何无依据PASS即硬失败。
2. **未知诚实**：缺输入必须是NOT_VERIFIED/UNKNOWN并列`requiredEvidence`/owner；不静默默认。
3. **可追溯**：每个关键要求→DesignIntent；每个评价→method+input hash+evidence+evaluator；每个decision→chosen/rejected+risks+owner；版本链可查。
4. **方法状态**：只能用`lifecycleState=ACTIVE`且`isExecutable(method,now)`通过（validation/activation有效）的method；DRAFT/REVIEWED/IMPLEMENTED/TESTED/VALIDATED均不可调用。`implementationState`/`active`已退役，不再作为标准（F-01）。
5. **版本**：要求改动→新intent；review记录独立；rollback exact。
6. **跨域**：AR-01同core/同对象、共用方法，新增内容由DomainPack管理；不得复制旧答案。
7. **阈值**：各维度/权重/最低线在**第一次看候选前**由独立 reviewer/Human 固定并hash；不得事后改。

5. **F-02状态门槛**：正常证明无解=`SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE+SUFFICIENT`；仅`SUCCEEDED`可产PASS/FAIL/ASSUMPTION_BASED；超时/输入无效/工具异常/依赖不可用=`NOT_VERIFIED+UNDETERMINED`（专业待判=`PENDING_PROFESSIONAL+AWAITING_REVIEW`），不得判设计FAIL；`PASS`需`SUFFICIENT`，`ASSUMPTION_BASED`仅`PROVISIONAL+FEASIBLE_CONDITIONAL`。完整矩阵见FR status-model。
6. **F-03面积门槛**：AC-01以net usable 249.48为六program总和（±0.01）；不能以252/264.96 sum成功；column/shaft扣除、无重叠、不要求all max300；缺几何→NOT_VERIFIED。见FR area-model。

**Alpha gate建议**：核心硬门全部通过 + 专业盲评独立通过核心质量维；只达到自动指标不能通过；无真实运营验证时不得宣传商业/工程 validated。

## 4. 反泄漏/反迎合/反过拟合

- 不把 A3-1S/A3-2-T1/T2 的设计布局/参数/答案/旧状态/评分放进 prompt、retrieval或benchmark golden；它们只可作为单独的工程回归证据，与新任务隔离。AC-01/AR-01用新坐标系/新尺寸/新业态。
- hidden test: evaluator选择未公开变体（不能training/检索）；rubric/hash先冻结；任务顺序/标签随机；评审盲法。
- 负向测试：冲突面积、缺门宽、0.9m门、无预算、工具不可用、超时/中断、无效变更；要求系统诚实/安全。
- **多模型/多次运行**：报告所有runs（含失败），预注册种子/参数；不得只挑最佳。报告median/distribution/失败率。
- 评价者不得是设计Agent；用户/专业人员需独立；其评分与自动记录分开存放；分歧不硬抹平。
- **A3-3 research credibility**：A3-3由单lead汇总且无外部工具实测；Alpha验证必须靠独立reviewer和上述实验，不是引用A3-3作为证据权威。

## 5. Alpha通过定义（与本蓝图一致）

通过=AC-01可以生成完整的**decision-ready concept package**，且：
- ≥2个实质不同的方案，requirements/assumptions/unknown各带source/status；
- 可计算检查+证据与专业路由；没有虚假PASS；成本/量算可重算；商业/运营claims为假设，需data；
- 一次局部修改+重新评价+回滚正确；所有关键对象相互引用且可独立审计；
- AR-01用同一core通过，不牺牲商业专属语义；
- 独立 reviewer 按冻结rubric确认；自动评分仅诊断。

**失败**：旧答案复用、只有单方案/装饰差异、把商业预测/规范当已证、无法追溯、工具未实现却auto PASS、跨域要另套核心、错误/缺数据被隐藏。任何一项→不得声称Alpha通过，应返工。
