# C. Executable Design Methods — 从知识到可执行能力

> 目的：不是静态资料库，而是给 Agent 可发现、可调用、可检查、可版本化、可追责的方法。10个结构化方法见 `evidence/design-methods.json`；每个含适用/不适用、输入/前置条件/步骤/约束/输出/评价/验证/失败模式/可信度/版本/地区。**研发建议，不是已实现产品。**

## 1. DesignMethod 最小结构（建议正式schema）

```json
{
  "id":"DM-01","name":"...","version":"1.0","domain":"...",
  "purpose":"...", "sourceRefs":["S-xx"], "evidenceGrade":"A|B|C|D",
  "applicability":"...", "nonApplicability":"...",
  "inputs":[{"name":"...","unit":"m|m²|count|...","source":"measured|brief|field|derived","required":true}],
  "preconditions":["..."], "steps":[{"id":"...","operation":"...","tool":"...","explain":"..."}],
  "constraints":["..."], "outputs":[{"name":"...","schema":"..."}],
  "evaluation":["..."], "verification":["independent recompute|expert review|site data|..."],
  "failureModes":["..."], "confidence":"high|medium|low + why",
  "region":"global|CN|US|EU|project-specific", "validFrom":"...", "reviewBy":"...",
  "commissioning":"who may sign off", "allowedAutoUse":true,
  "provenance":"author/reviewer/change history"
}
```
**运行机制**：Method 是**可执行元数据+验证器契约**，并非一段Prompt；Agent Plan选择method→工具按schema执行→EvaluationRecord带evidence→DecisionRecord选/弃。每个method必须能：
- 检查输入是否齐全/单位/地区/版本；缺失→`NOT_VERIFIED`或`BLOCKED_PENDING_DATA`，不得补造；
- 输出中间值与公式/输入版本；独立工具复算；差异记录；
- 对确认/假设/专业结论区分；定义失败模式与“非适用范围”；
- 由独立 reviewer/版本化评测验证，不仅由生成答案的同一Agent评。

**证据/可信度不是method的一个模糊标签**：source evidence grade、confidence（证据 strength）、applicability、review status分列。需要领域专家 & 真实数据；失效/过期标记。

## 2. 10个研究示例（摘要；完整字段见JSON）

| ID | 方法 | 可执行要点 | 硬边界 |
|---|---|---|---|
| DM-01 | Program area/capacity feasibility screen | 输入area[min,max]/count规则；算feasibility、area slack、candidate；隐藏/显式status | 假设门槛不当正式必需；容量计数规则明确 |
| DM-02 | Primary circulation/door clearance | Entrance→每个主功能路线；passage和door分开；栅格/图模型；0.9m<1.2→NOT_VERIFIED | 门位/门扇未知不猜；不是法规 |
| DM-03 | Customer journey/service blueprint | arrive→orient→explore→engage→transact→exit；前台/后台/服务touchpoints；hypotheses | 无真实数据只作假设；不能报转化预测 |
| DM-04 | Daylight/thermal comfort pre-screening | 数据完整性→orientation/window pre-screen→validated simulation→specialist | 标准必须地区/版本；无数据不判合规 |
| DM-05 | Accessibility/universal design screen | 选适用ISO/ADA/GB版本→路径/门/使用force→issue list | 一个标准非全球；不得自动认证 |
| DM-06 | Occupant load/egress pre-check | 用途分类→occupant load/exit width/travel distance→licensed review | 仅筛查；由当地注册专业人员签认 |
| DM-07 | Option comparison with constraint hierarchy | Hard constraints→Pareto/dominance→weights/sensitivity→decision record | 权重主观/须owner；不掩UNKNOWN |
| DM-08 | Pattern-language design review | 按context选pattern→可验证问题→evidence/tradeoffs→qual review | 启发式，不是规范；不风格模仿 |
| DM-09 | Post-occupancy evaluation (POE) | baseline/hypothesis→operational indicators→before/after/control→effect/CIs→decision | 需运营数据/伦理；不能从设计模型推因果 |
| DM-10 | Quantity/cost traceability register | state count/area→source rate grade/date→unpriced/subtotal→budget UNKNOWN | 家具软装≠工程预算；不编费率 |

## 3. 方法样例：商业空间顾客动线（DM-02+DM-03组合，研究级）

**适用**：已测入口/门/通道/主功能/目标节点；**不适用**：没有真实客流数据却要求预测转化。
**输入**：入口/门洞净宽/门位与开合状态；space geometry; zones/program; 目标节点（体验/陈列/收银/服务）；期望最小净宽（来源/地区）；已确认的运营限制；**客流数据为optional，真实required用于预测**。
**步骤**：
1. 区分confirmed/proposed；门位未知标NOT_VERIFIED；不要用 viewer heuristic当实测。
2. Build graph/raster：entrances→primary access programs→service/transaction nodes；记录几何/障碍/宽度。
3. Compute reachability, bottleneck widths, route length, visibility (if geometry/eye points available; space syntax/visibility graph research - S-09)。
4. 标记交叉/瓶颈/无通路；考虑顾客/员工/物流三线（如果人员/服务计划缺→UNKNOWN）。
5. 生成候选动线/布局策略；比较visibility/detour/等待区/展示面；解释取舍。
6. 结合运营目标评估（若经营数据缺只列hypotheses）；需要POE/客流实验验证（DM-09）。
**输出**：route map、per-route PASS/FAIL/NOT_VERIFIED、bottleneck/visibility metrics、hypotheses/data needs。
**验证**：独立重新计算；现场测量/观察；专业安全评审；A/B/POE。
**失败模式**：门位假设当真实；用0.9m门报1.2m PASS；用几何可达推转化；忽略无障碍/员工流。
**置信度**：几何路线=medium（依赖数据）；商业转化=low/unknown until data。

## 4. 验证 / 可信度治理

- **知识maturity**：Draft→Reviewed by domain expert→Pilot validated→Validated within scope→Deprecated。每个状态有reviewer/date/refs；不能以Git提交代替专家审。
- **Conflict**：多条来源冲突→不选边，列版本/地区/条件；发布**conflict record**；必须选择时由专业/Human。
- **Region/version**：法规/standard必须记录jurisdiction+edition；检测过期/修订。
- **Evaluation**：方法需在至少1个受控样本与1个不同context复现，记录失败率/局限；来自某方法的结论必须绑定输入/工具版本。
- **数据保护**：商业运营数据、客户PII需授权/脱敏；知识来源版权不可整本抄。
- **未验证清单**：这些方法未经A3-3产品化/实测；只作为下一阶段候选。不能声称“10方法都已验证”。
