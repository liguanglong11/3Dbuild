> **A3-4-FR 修订（2026-12-21）**：本文件按独立审查F-01/F-02/F-03同步；基础内容版本 b63e33b264a252ebc4949b158994461397cc96f0。原始finding、变更清单、状态机/面积模型与测试案例见 `../A3-4-FR_2026-12-21/`。**更正仍待独立复审，不标记closed或accepted。**

# 12. 关键产品决策登记表

> 已固定（本轮不可改）：
- 商业空间设计是第一专业领域
- 住宅是第二专业领域/跨领域泛化
- 初期市场为中国大陆，规则地区/版本可配置
- 不改变：本轮只研究/定义，不开发/不合main/不部署/不启动A4/A2-1/A2-2/Viewer重构

**分类摘要**：evidence_ready_recommendation=10, human_choice=5, needs_real_data=2, needs_professional_confirmation=3, unknown_cannot_judge=2。重点：不要把所有问题推给Human；多数有默认建议，只有方向/预算/地域/责任要人确定。

|ID|类别|问题|建议/默认（无另行决策时）|Owner/时点|
|---|---|---|---|---|
| D-01 | evidence_ready_recommendation | Alpha的最小完整产品切片是什么？ | 采用本蓝图：新合成商业 AC-01 端到端决策包 + AR-01住宅泛化探针；不做知识平台/全BIM/几何内核。 | Product owner · A0 |
| D-02 | evidence_ready_recommendation | Design Core的九对象与边界是否采用？ | 采用：DesignKnowledge/Method/Intent/Execution/Evaluation/EvidenceRecord/EvaluationRecord/DecisionRecord/VersionRevision；DesignEvaluation=计划、EvaluationRecord=结果，不能混。 | Architecture/Product · A0 |
| D-03 | evidence_ready_recommendation | 哪些能力自研，哪些外调？ | 自研语义/知识/方法/意图/评价/证据/决策/版本/权限；外调几何内核/BIM/仿真/渲染/运营数据；布局/测量/预检协同且需实测验证。 | CTO/Product · A0 |
| D-04 | evidence_ready_recommendation | 版本/事务底层是否继续用已有MBP？ | Alpha继续以MBP为ProjectState/Revision/事务底座，Design Core外包设计对象，不重写MBP；旧实验代码不合main。 | Architecture · A0 |
| D-05 | evidence_ready_recommendation | Alpha是否立即接 CP-SAT/Shapely/IfcOpenShell/Blender？ | 不立即。Alpha只以内部2D/枚举/确定性validator为baseline；先按09 E-S1/E-G1等实测，无需求/无许可/无对照结果不引入。 | TechLead · A1/A2 |
| D-06 | evidence_ready_recommendation | Alpha是否做高保真渲染/BIM/IFC/几何B-Rep？ | 不做。2D+optional existing viewer；IFC/Blender/OCCT/Manifold/Rhino/Revit/ArchiCAD后置，真实需求+许可+E-01后再议。 | Product/Tech · A0 |
| D-07 | evidence_ready_recommendation | Agent Runtime是否上多Agent swarm？ | Alpha用单 Orchestrator + 独立validator/critic + 外部独立专业reviewer；多agent/multi-tenant后置。 | Architecture · A0 |
| D-08 | evidence_ready_recommendation | Alpha用真实项目数据吗？ | Alpha只用新合成fixtures AC-01/AR-01，非真实施工/营业；真实客户/运营作为后续B3条件；所有fixture不是旧B1答案。 | Product/Legal · A0 |
| D-09 | evidence_ready_recommendation | 商业“fit”/体验判断如何表达？ | 只作ADVISORY假设/问题+data need；不输出收入/转化预测，不把自评分当专业验收；任何商业选择Human/owner。 | Product · A0 |
| D-10 | evidence_ready_recommendation | 知识/方法如何避免变成死文档？ | 每个Knowledge/Method必须驱动AC-01/AR-01并具备执行契约/验证记录；未达到lifecycleState=ACTIVE且isExecutable的method不得运行或计为能力（F-01）。 | Research/Architecture · A0 |
| D-11 | human_choice | 是否批准 Alpha A0–A1 的立项、预算和人员？ | 建议只批准A0+ A1合同验证小包；A2/A3按阶段gate再放款；不许自动启动。 | Human/Sponsor · A0 |
| D-12 | human_choice | 目标地区/法律与标准版本的优先配置？ | 建议先中国大陆 + `jurisdiction=CN` domainpack，所有规则带region/version可配置；其他地区不硬编码。 | Human/legal · A0 |
| D-13 | human_choice | 是否给真实现场/运营数据与专业评审预算？ | 建议A0就锁定至少2–3位独立专业reviewer；真实测量/POS/租金数据后Alpha阶段再议；无预算则限制在合成fixture不能验证真实。 | Human · A0 |
| D-14 | human_choice | 数据隐私/模型供应商/知识版权政策？ | 默认本地/脱敏、最小外发；LLM/VLM provider需合同/数据协议；来源版权不可复制全文；用户数据/儿童信息特别保护。 | Human/Legal/DPO · A0 |
| D-15 | human_choice | 最终产品形态/首个客户与商业责任如何界定？ | 建议先专业reviewer-in-the-loop的决策支持，不用作签章/自动合规/收費承诺；具体客户/合同由Human决定。 | Human/Professional · A0 |
| D-16 | needs_real_data | AC-01/AR-01的fixture是否需要换成真实项目数据？ | Alpha保持合成fixture；真实现场测量/产权/结构/MEP/预算/运营数据另建B3，不把合成当真实；要用真数据需授权/测绘/专业。 | Site owner/Human · PostAlpha |
| D-17 | needs_real_data | 商业KPI（客流、停留、转化、客单、坪效、租金、人力、回本）如何测？ | 定义hypotheses + baseline + 数据采集/POS/观察/POE/对照，不能从设计几何推断；用真实数据验证后更新证据。 | Operations/Finance · PostAlpha |
| D-18 | needs_professional_confirmation | 结构/消防/疏散/无障碍/热舒适/采光/声学的结论谁签？ | 必须当地注册工程师/建筑师/技术审批按适用版本；Agent只做数据完整性/预检/问题清单，NOT_VERIFIED，不签。 | Licensed professionals/Authority · A1 onward |
| D-19 | needs_professional_confirmation | Alpha质量门槛/权重、专业盲评和验收协议谁定？ | 在A0由独立专业panel+Human与rubric pre-register（hash）；设计Agent/self-score不能定/替代；threshold是治理决定。 | Professional board/Human · A0 |
| D-20 | needs_professional_confirmation | 外部工具许可（Blender GPL/IfcOpenShell LGPL/OCCT/商业CAD等）？ | 采用前法务检查；adapter boundary，禁止将外部code/数据不经审查打包；本报告不法律意见。 | Legal/Procurement · A1+ |
| D-21 | unknown_cannot_judge | 外部软件真实API质量/价格/长期支持/接口稳定性？ | 未知；按09 E-S1/E-G1/E-IFC等实际验证；不凭宣传；保持替换能力。 | Partnership/Tech · A1+ |
| D-22 | unknown_cannot_judge | Alpha/未来客户愿意为专业设计决策付多少、责任边界？ | 现在无法判断；先做带专业review的pilot/访谈，不把生成能力当商业验证；按结果决定d4路线。 | Human/Business · PostAlpha |

**证据-ready推荐**并非已决：D-01..D-10应作为Alpha方案被审阅，Human是否批准见D-11。没有一项是开发授权。研究完成≠开发许可。
