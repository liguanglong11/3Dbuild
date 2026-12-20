# J. Decision Register

> 不是把问题都推回Human：先给研究结论/推荐；仅真正商业/地区/数据/专业权限才留Human。20项：证据-ready建议 7 / Human选择 5 / 需要真实数据 3 / 需要专业确认 3 / 暂无法判断 2。JSON: evidence/decision-register.json。

| ID | 类别 | 问题 | 建议/默认（如无另行选择） | Owner |
|---|---|---|---|---|
| D-01 | evidence_ready_recommendation | MAIBuild 的核心护城河应围绕什么？ | 把核心定为「设计决策与证据系统」：设计语义、知识/方法、Agent-native操作、评价、数据治理与事务；几何/渲染/专业求解作可替换工具。 | Product leadership |
| D-02 | evidence_ready_recommendation | 是否先自研/内置完整几何B-Rep内核或高保真渲染？ | 不做。先以适配层接成熟工具（当真实几何任务出现时再选Manifold/OCCT/Blender）；保持内部语义/版本独立。 | CTO/Product |
| D-03 | evidence_ready_recommendation | 设计知识如何进入产品，避免变成静态PDF库？ | 以versioned DesignMethod + EvidenceRecord + 适用条件/验证器/失败模式为核心；每条知识必须有来源、地区、有效期、置信度；方法需可执行可评价。 | Product/Research |
| D-04 | evidence_ready_recommendation | 质量评价是否继续由设计Agent自评/单一rubric？ | 不。采用分层：自动硬性检查+隐藏负例→独立专业盲评→用户偏好→真实运营POE；设计Agent自评只作诊断；rubric在执行前冻结。 | Product/QA |
| D-05 | evidence_ready_recommendation | 是否继续只做B1 1F雨林案例？ | 保留为回归，但不要用更多B1 polish 代替泛化；下一步至少加入另一个不同域（住宅或小型办公/零售）与不规则/多房间实例。 | Product/Research |
| D-06 | evidence_ready_recommendation | 工具调用的目标应是更像传统UI还是更像结构化意图？ | Agent-native: 一次提交DesignIntent/约束/证据需求，工具返回metrics/status/evidence；界面仅给Human审阅/决策。 | Product/Engineering |
| D-07 | evidence_ready_recommendation | 是否把IFC/Blender直接定为产品持久化真相？ | 否：MBP/Design Core为唯一内部事实，IFC/外部模型是可追溯的交换适配；先有真实IFC交付需求再投入。 | CTO |
| D-08 | human_choice | 第一/第二重点设计域选哪个：商业空间、住宅、公共/其他？ | 建议商业空间（已有B1积累）+一个对比域（住宅或小型办公）；这是客户/市场选择，不可由技术自定。 | Human/Product |
| D-09 | human_choice | 目标地区/法规与单位体系（中国/美国/欧盟/多地区）？ | 建议先明确一个主地区（如中国大陆GB体系）并把其他地区作为adapter；模型/评价不能混用。 | Human/Legal |
| D-10 | human_choice | 预算是否用于真实现场测量、专业工程师评审、用户研究、外部工具许可？ | 建议优先预算真实数据/专业评审，而非更多功能开发；没有预算则真实任务仍是BLOCKED。 | Human |
| D-11 | human_choice | 是否授权先把T2实验成果的哪一部分产品化（不自动合并）？ | 先考虑G2编译器/G4 validator/G6 cost/G7事务的可审慎产品化；G3 solver/API/3D先作experiment，因性能/通用性未证。 | Human |
| D-12 | needs_real_data | B1真实面积/墙/门洞/门扇/MEP/预算/旧资产实态是什么？ | 做现场测绘/结构MEP/产权调查，用带日期的证据绑定MBP；在此之前 ALL real compliance blocked. | Site team/Human |
| D-13 | needs_real_data | 商业KPI（客流、停留、转化、客单价、坪效、翻台、人工、租金、回本）如何实测？ | 定义hypotheses then collect POS/传感器/观察/访谈/对照试点；设计模型不能预测 true revenue. | Operations/Finance |
| D-14 | needs_real_data | 真实客户需求/目标客群/品牌定位/经营模式是什么？ | 由Business owner确认 requirements ledger 的 HUMAN_CONFIRMED；本报告给出的B1假设不可当事实。 | Human/Business |
| D-15 | needs_professional_confirmation | 结构安全、消防疏散、无障碍、热舒适/采光等专业判断？ | 必须由当地注册专业人士按项目所在规范签认；Agent仅作数据完整性/筛查/问题清单，不得给compliance.  | Licensed architect/engineer |
| D-16 | needs_professional_confirmation | 评价rubric的专业最低线、权重与可接受错误阈值？ | 由独立专业评审与Human在测试前fix；不能用Harness自评分当门槛。 | Professional board/Human |
| D-17 | needs_professional_confirmation | Blender/GPL、IfcOpenShell/LGPL、OCCT/LGPL、商业SDK等许可与合规？ | 采用前做法律/采购审查；只通过适配层、保持独立；不要凭旧研究直接打包. | Legal/CTO |
| D-18 | unknown_cannot_judge | 外部CAD/BIM/AI设计工具开放API在目标客户的真实环境中长期可用性与价格？ | Mark unknown; run small adapter pilot and contract review; no vendor lock. | Partnership/Procurement |
| D-19 | unknown_cannot_judge | 用户愿意为AI独立设计结果付多少、责任如何界定？ | Don’t decide now; use research/pilot with professional gate; assume liability requires human signoff. | Human/Business |
| D-20 | human_choice | 客户/现场数据、图像与模型输入的数据驻留/隐私/第三方Provider政策？ | 默认本地/匿名化优先，外发须明确 consent与DPA；模型provider可换。 | Human/Legal/DPO |

**不要误读**：这不是开发授权。所有Human选择/真实数据/专业确认仍是下一阶段进入条件；研究完成≠批准开发。
