# F. MAIBuild Capability Gap Matrix

> 33项，主要状态三类（请求的四状态亦通过 alsoNeeds 标记为 external/data/professional）。状态只根据主line与A3-2-T2隔离实验结果；不把T2自评89当通用能力。Evidence JSON: evidence/capability-matrix.json。

**汇总**：33项；部分具备 8 / 仅实验验证 7 / 缺失 18。另有 13 项标 alsoNeeds（外部工具/真实数据/专业确认）。

| ID | 能力 | 主状态 | 证据（关键） | 当前缺口 | 影响 | 优先级 | 所有权 |
|---|---|---|---|---|---|---|---|
| C01 | 需求理解 | **部分具备** | A3-2 requirements 61项 (HUMAN6/SOURCE2/PROPOSED17/UNKNOWN36); T2从冻结brief手工结构化request；change-request.mjs只识别experience工位+2一个模式 | 无通用需求澄清/冲突消解/优先级访谈；自然语言到结构化仅有1个确定性模式；无要求版本与商业目标链接 | 高 | P0 | MAIBuild核心 |
| C02 | 建筑和空间语义 | **部分具备** | A3-1S design_meta/program/zone/constraint/metric; MBP spaces/openings; T2 25 checks use space rectangles | 仅轴对齐矩形、5标准功能、无墙厚/柱/楼板/房间拓扑/空间类型；A3-1S设计schema不是通用建筑本体 | 高 | P0 | MAIBuild核心（外部几何可配合） |
| C03 | 商业空间规划 | **缺失** | A3-3只有research proposal；A3-2商业需求仍UNKNOWN/PROPOSED；T2 B1 brief仅测试假设 | 无定位/业态组合/目标客群/顾客旅程/商业适配模型，不能判断“适合经营什么” | 高 | P1 | MAIBuild核心（商业知识）+外部运营数据 |
| C04 | 设计知识和方法 | **缺失** | 产品内只有代码规则/25 checks；没有DesignMethod/知识分类/适用条件/证据等级/版本 | 无结构化专业知识库，不能把大师思想/行业经验变成可执行方法；没有失效/地区/来源 | 很高 | P0 | MAIBuild核心 |
| C05 | 设计策略生成 | **仅实验验证** | T2 solver only enumerates program↔space assignments and weighted objective for B1; 3 feasible,2 chosen | 没有多策略生成（体验/经营/成本/可持续目标冲突）、没有设计论证/取舍解释，只有面积目标最大化 | 高 | P1 | MAIBuild核心（求解器可外部） |
| C06 | 空间布局 | **仅实验验证** | T2 14 assignments→11 rejected with reasons→3 feasible→A/B; 34 furniture each; 25checks A11/0/2/11/1 B10/0/3/11/1 | 仅B1矩形、同深度x向切分、固定kits/容量最低值；不能任意多边形/多楼层/多房间/朝向；CP-SAT未实际比较 | 高 | P1 | 协同：MAIBuild约束/评价核心 +外部CP-SAT候选 |
| C07 | 几何建模 | **缺失** | MBP支持rect/polygon geometry fields但无实体建模/Solid ops；T2/A3-1S不改墙/门；现有Viewer用旧规格mesh | 不能创建/编辑墙、楼板、开洞、楼梯、曲面、精确构件；没有B-Rep/布尔/网格模型 | 很高 | P2 | 外部可替换几何内核 + MAIBuild语义适配 |
| C08 | 参数化建模 | **缺失** | T2 zones are rectangles; system uses fixed numeric coordinates; no constraint graph/parametric families | 无参数族、关联约束、变体生成和几何/参数联动；无法用“宽+2m”传播到家具/净宽/成本 | 中高 | P2 | MAIBuild核心（参数模型）+外部几何/求解 |
| C09 | 结构和工程分析 | **缺失**<br>also: 需要外部工具/需要真实项目数据/需要专业人员确认 | A3-2 site gaps: no wall/slab/column/beam/结构; T2仅几何检查;无MEP | 不能判断承重/荷载/挠度/结构可行性；没有结构工程师复核 | 极高 | P2 | 需要外部工具+专业人员确认 |
| C10 | 建筑物理（热湿/采光/声/能耗/通风） | **缺失**<br>also: 需要外部工具/需要真实项目数据/需要专业人员确认 | 无 location/orientation/window/thermal 数据；T1/A3 inventory仅旧规格照片推定；无模拟器融合 | 无法评估热舒适/自然采光/声学/能耗/通风；不能以经验代替模拟 | 高 | P2 | 外部专业模拟工具 + MAIBuild证据衔接 |
| C11 | 人因与人体工程学 | **缺失**<br>also: 需要专业人员确认 | T2 capacity counting只用椅子权重等/入口1m；无人口/人体尺度/无障碍模型 | 不能评价儿童/轮椅/老年人/乘员舒适/可达/人体尺度；不能宣称universal design | 高 | P1 | MAIBuild核心（人体工学规则）+专业人员 |
| C12 | 客流与空间行为 | **缺失**<br>also: 需要真实项目数据/需要外部工具 | 无真实客流量/停留/转化；T2仅栅格路线/间隙门洞 | 不能预测实际客流/拥堵/转化；不能把几何可达当行为预测 | 高 | P1 | 外部数据/仿真 + MAIBuild方法 |
| C13 | 家具和设备布置 | **仅实验验证** | T2 fixed家具kits：experience4桌8椅,lightfood3桌12座,retail 2展示柜+3书架,welcome2长椅；capacity met | 设备清单缺失；无自动选型/品牌/型号/参数；固定排版不是优化；无实际安装/检修/服务净距 | 中高 | P1 | MAIBuild核心（约束/评价）+外部资产库 |
| C14 | 材料和构造 | **缺失**<br>also: 需要专业人员确认/需要真实项目数据 | T2 attr only颜色; no material spec/厚度/拼接/节点/防火等级 | 不能构建可实施构造/材料性能/耐久/维护/碳排；不能做施工图 | 高 | P2 | 外部BIM/建材数据 + MAIBuild知识/证据 |
| C15 | 2D/3D可视化 | **仅实验验证** | T2 main报告不含3D但branch existing three.js HTML 6.4MB×3+HUD/zone; 2D SVG; revision synced; no browser pixel test | 没有高保真渲染/实时协同/自动截图/视口/材质/照明；3D由legacy legacy spec转换而非一般场景；viewer不是设计真值 | 中高 | P1 | 外部渲染/现有Viewer，MAIBuild语义/证据 |
| C16 | BIM / IFC | **缺失**<br>also: 需要外部工具/需要真实项目数据 | MBP proprietary JSON schema; no IFC import/export; A3-1S has no IFC; 0 walls/structure | 不能与BIM/行业ISV交换；没有构件级BIM data，IFC映射缺语义 | 中高 | P3 | 外部IfcOpenShell/web-ifc适配；IFC只是交换边界 |
| C17 | 数量和成本 | **仅实验验证** | T2 cost from state counts×asset_registry reference price; 5types, unpriced0; A/B23000–58000,A-v2 23600–59600 CNY; budget UNKNOWN | 仅家具/软装参考，不含施工人工/材料/机电/税费/运输/设备；价表日期未知、无供应商报价；不能做真实预算 | 高 | P1 | MAIBuild核心（计量/成本规则）+外部价格/造价数据 |
| C18 | 施工与可实施性 | **缺失**<br>also: 需要专业人员确认/需要真实项目数据 | A3-2：无MEP/结构/现场实测/许可；T2 conceptual only, no construction drawings | 不能判断施工性/工法/工序/现场条件/审批；不能交付施工图 | 高 | P2 | 外部专业/施工/审批 |
| C19 | 设计评价 | **部分具备**<br>also: 需要专业人员确认/需要真实项目数据 | T2 25 checks+rubric自评89；A3-2 8能力验收框架；但全是Harness自评且单一B1 | 缺少独立专业评审/多领域benchmark/用户与运营验证；现有评价指标（面积/容量/路线）仅是子集；无inter-rater reliability | 极高 | P0 | MAIBuild核心（评价/证据）+独立评审 |
| C20 | 方案迭代 | **仅实验验证** | T2 A→A-v2 natural language +2 workstations=7ops, rollback exact; change request parser one pattern | 仅增加椅子；没有通用自然语言编辑、约束放松、迭代搜索/回溯；没有成本/质量收敛保障 | 高 | P1 | MAIBuild核心（intent/change/decision） |
| C21 | Agent API | **仅实验验证** | T2 AgentToolchain 18类方法、22 e2e calls all successful、E_STALE/E_VALIDATION hints; process-internal temp project only | 未产品化网络/认证/权限；无MCP/外部Agent; API临时命名与schema；approval仅实验evaluator | 高 | P0 | MAIBuild核心 |
| C22 | 工具调度 | **部分具备** | T2 chain manually scripted: solve→compile→propose→validate→cost→preview; 22 calls; no general planner/registry | 无动态工具发现、能力/成本/权限/版本注册、重试/fallback；Agent还不能自主选工具和预算 | 高 | P0 | MAIBuild核心 |
| C23 | 外部软件集成 | **缺失**<br>also: 需要外部工具 | T2 only existing viewer adapter; no Blender/SketchUp/Rhino/Revit/Archicad API actual integration; A3-2-T1 research only | 不能从外部CAD/BIM取真实项目数据或调用成熟几何/模拟；无适配器契约/许可处理 | 高 | P1 | 外部工具 via adapters |
| C24 | 数据管理 | **部分具备** | MBP 1583 entities/1657 relations/2 assets; source sha; sharded store; A1–A2-0 tests; T2 run on copies; no full real survey | 缺少现场数据/多模态数据模型、一般工程资料/语义单位/置信度；数据准入和缺失登记已有部分；MBP主要服务legacy结构 | 高 | P0 | MAIBuild核心 |
| C25 | 版本、事务和回滚 | **部分具备** | A1/A2-0: propose/preview/approve/commit/revert/journal/lock/CAS/recovery; T2 uses real MBP transactions; A→A-v2 rollback exact; 5/5 benchmark | 设计级试验性dirty branch; 无正式main集成/多用户协作；设计变更语义与设计评价/证据未绑定完整 | 高 | P0 | MAIBuild核心 |
| C26 | 证据、来源和可信度管理 | **部分具备** | F08强制6证据字段（legacy provenance）；A3-2状态4类/缺口4级；T2 validation5状态；MBP provenance | 没有通用Evidence Graph/来源评级/时效/地区/争议/多源交叉验证；知识/方法/成本/商业预测各自证据等级不统一 | 极高 | P0 | MAIBuild核心 |
| C27 | 现场调查/数据采集 | **缺失**<br>also: 需要真实项目数据/需要专业人员确认 | A3-2 site gaps 30: 16 MISSING,6 PARTIAL; 12JPG/DWG not repo calibrated; no survey; no actual structure/MEP | 不能做真实设计/合规/采购；只能问题清单和假设 | 极高 | P0 | 外部现场/专业人员 + MAIBuild采集模板 |
| C28 | 多领域/多场景泛化 | **缺失** | A3-1S/T2 only B1 1F rainforest concept with fixed矩形/5程序/1 floor | 没有住宅/餐饮/办公/景观/多楼层/改造等域包；没有可复用的方法/评估矩阵 | 高 | P1 | MAIBuild核心 + 域专家 |
| C29 | 任务规划/多Agent协作 | **缺失** | T2 runs sequential e2e script; blind designer is subagent but no product task planner | 无任务分解/长时规划/监督/预算/并行/失败恢复/agent handoff；prompt/context治理没有系统化 | 中高 | P2 | MAIBuild核心（编排） |
| C30 | 无障碍、通用设计与安全法规 | **缺失**<br>also: 需要专业人员确认/需要真实项目数据 | A3-2 site gaps; no current building code library; T2 route rule only a test rule. No fire/egress/accessibility input | 无法做实际合规或通用设计；不能把1.2m测试规则称无障碍标准 | 极高 | P2 | 需要专业人员/地区规范 + 外部工具 |
| C31 | 商业经济与运营数据 | **缺失**<br>also: 需要真实项目数据 | A3-3 research only; no POS/客流/租金/人力/合同/ROI data; T2 cost furniture only | 不能预测经营收入/回本/坪效，不能证明设计提升商业结果；只能设计假设/测试 | 高 | P1 | 外部运营数据/研究 + MAIBuild分析 |
| C32 | 可持续、碳与环境性能 | **缺失**<br>also: 需要外部工具/需要真实项目数据/需要专业人员确认 | 无材料/能耗/寿命/碳排数据; T2 no sustainability checks; site climate absent | 不能评估隐含碳/运行碳/耐久/环境舒适；只能列为目标/数据需求 | 中高 | P2 | 外部工具/标准 + MAIBuild证据 |
| C33 | 项目治理/责任与审计 | **部分具备** | MBP transactions/provenance/approval; T2 approver explicit; no product auth/roles/audit trail for professional sign-off | 职责/责任人/资质/审查签名/决策问责未进入模型；内部approval实验不等于专业签章 | 高 | P0 | MAIBuild核心 |

完整 nextAction/dependency/risk 在 JSON。

## 关键判断

- **“部分具备”不是“已产品化”**：MBP状态/事务/证据/旧数据模型强，但设计知识/商业/评价/多模态/几何/IFC仍缺。
- **“仅实验验证”7项**：设计策略、空间布局、家具设备、2D3D、量价、方案迭代、Agent API（以及部分具备的验证/数据/版本）。T2只证明B1 1F：14 assignments→3 feasible、25 checks、169→7 ops、110 tests；不是通用。
- **“缺失”18项**是当前大多数专业能力：商业规划/知识方法/几何/参数化/工程物理/人因/客流/材料/IFC/施工/多领域/现场数据/无障碍/经济/可持续等。
- **自研/外部**：设计语义、设计知识/方法、Agent API/任务规划、评价/证据、事务/数据治理是核心；几何内核、BIM/IFC、高保真渲染、结构/环境仿真、运营数据适合外部；求解器/几何/评价/成本需协同。
- **最高风险**：把设计自评/视觉当专业能力；把无来源商业perception当预测；无真实数据却宣称合规；知识库变死文档；几何内核先行导致资源错配。
