> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 11. G8 — Alpha 实施路线、资源与风险

> 计划建议，不是开发授权。详细数据 `evidence/roadmap.json`。规划区间低置信度、非报价/承诺；需 Human/预算确认后重估。

## 1. 阶段（从Alpha到后续）

|阶段|目标与交付|工期/人力（规划）|关键依赖与验收|主要风险|
|---|---|---|---|---|
|A0 决策/合同冻结|scope、预算、区域/审核/法务/数据政策；冻结AC-01/AR-01/rubric hash|2–3周，1–1.5 FTE（~3–5人周）|J关键Human决策/专业reviewer；scope signed；没有它不启动|悬置/人员不具名|
|A1 Design Core 基础|9对象契约，方法注册/runner，capability gateway，evidence/eval/decision/version最小闭环；internal2D/算术|6–8周，2.5–3.5 FTE（15–28人周）|契约/负例测试、独立代码审查、rollback exact、缺数据不PASS|over-schema、早期堆功能|
|A2 商业垂直切片 AC-01|AC-01完整决策包；≥2方案；自动checks+独立专业评审；成本/量/未知；变更+rollback|6–8周，3–4 FTE（18–32人周）|AB-01..06 gates、hard failures=0、专业reviewer通过|方案差异不实质/商业假设变事实/评审档期|
|A3 住宅泛化+隐藏/失败|AR-01同core通过；AB-07/08；最终报告/独立审查|4–6周，2–3 FTE（8–18人周）|同core无域schema fork；>=3 shared+2 residential methods；失败状态诚实|临时另写schema/隐藏题泄漏|
|P1 后Alpha适配/硬化（条件）|CP-SAT/2D/IFC/Blender按实验接入；真实试点；产品UX/权限|条件性，6–12周+|Alpha accepted；E-S1/E-G1等结果；额外预算/法务|过早内核/渲染/BIM泥潭|

**总计（A0–A3，规划）**：约 **18–26 周日历、44–83 人周**；直接外部费用约 **¥50,000–250,000**（专业Review、数据/许可、模型额度；低置信度，不含内部人力）。若全负荷假设¥6,000–15,000/人周，内部人力约¥264,000–1,245,000；**必须按实际组织费率替换，不是报价**。A0-A3后可暂停重估，不自动进入P1。

## 2. 依赖/并行/资源

```
A0 decisions → A1 core contracts/runtime → A2 commercial AC-01 → A3 residential/hidden → Alpha gate
                    ↘ E-S1/E-G1 early benchmark plan (can parallel with A1)
A2 needs independent professional reviewers + AC-01 fixture (already spec v0)
P1 only after Alpha and again Human/budget/legal.
```
- **必要人力**：产品/owner（1）、设计知识/评估研究（1–2）、后端/架构（1–2）、前端/报告（0.5–1）、独立专业审阅（外部）、数据/合规（外援）。不是一人全干。
- **外部资源**：2–3位注册/资深专业人士；有运营/商业数据者；真实客户试点（后Alpha）；许可/法务。无真实现场数据不伪装验证。
- **工具预算**：Alpha首选内部2D/直写确定性；CP-SAT/Shapely/IFC/Blender全部要实验+法务后才加。软件许可/数据/模型费预算占位但在J决策。
- **运行成本**：LLM/API/工具/存储/评审；小规模Alpha不会大，但没实测不能报精确成本。应先做A1小合同验证后按数据重估。
- **不启动A4/A2-1/A2-2/Viewer重构**；P1命名非旧编号；任何实施需Human新授权。

## 3. 风险/降级/停止

|风险|影响|缓解/停止|
|---|---|---|
|scope creep到全平台/BIM/几何|浪费、延误|只以AC-01/AR-01 gate；延迟清单；新模块需value/ROI|
|自评/旧答案泄漏|虚假成绩|独立盲评/冻结rubric/新fixture/隐藏变体；T2不作golden|
|知识/方法仍只是文档|无设计能力|方法必须runtime+经过VALIDATED+ACTIVE且isExecutable；非ACTIVE不可调用|
|没有真实数据/专家|不能证实工程/商业|A0即锁人；降级为provisional且诚实，不伪造|
|工具/依赖意外|延期/锁定|E-S1/E-G1尽早；baseline无依赖；fallback仅equivalent|
|专业责任/标准版本|误用/合规风险|地区可配置；签认链；不得宣称合规；legal review|
|预算/需求变化|中断|按阶段gate，不一次买大license/不臆造持续成本|

## 4. 暂缓能力及原因

自研B-Rep/CFD/FEM；完整BIM/IFC平台/Revit/Archicad全面接入；高保真渲染引擎；全领域知识库/大本体；自动规范审查/专业签章；真实经营预测/自动ROI；多Agent swarm/多租户SaaS/mobile。原因：非Alpha gate、需真实需求/数据/许可/专业，若提前做将消耗资源且引入风险。

## 5. 下一步推荐

**先不批准大开发**。若Human接受，下一最小工作包是 **A0 + A1 契约验证**（含E-S1/E-G1预注册，不依赖外部库上Alpha），用AC-01/AR-01实测能否闭环；然后A2/A3阶段gate。**本轮不授予该授权。**
