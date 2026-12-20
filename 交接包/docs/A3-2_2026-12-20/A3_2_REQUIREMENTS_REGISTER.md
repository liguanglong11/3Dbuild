# A3-2 需求台账（61 项）

> 状态只用：`HUMAN_CONFIRMED` / `SOURCE_VERIFIED` / `PROPOSED_ASSUMPTION` / `UNKNOWN`。
> 逐项 JSON：`evidence/requirements-register.json`。本台账的历史来源并不自动升级；`HUMAN_CONFIRMED` 仅限指令原文范围。
> **重要：A3_SCENARIO 的 brief 自己在开头标明是 PROPOSED 试验任务，不是园区批准项目。**

**汇总**：共 61 项 — HUMAN_CONFIRMED **6**、SOURCE_VERIFIED **2**、PROPOSED_ASSUMPTION **17**、UNKNOWN **36**。

- HUMAN_CONFIRMED 只有：范围限定、A3-2 仅评估、不得修改清单、接受只限工程原型、1.2m 主路线规则、雨林主题场景。
- 所有面积/容量阈值仍 PROPOSED；没有任何历史假设被升级成 Human 真实需求。
- `SOURCE_VERIFIED` 的 2 项是可用空间146.004m²和旧价表存在；不是现场实测。

| ID | 类别 | 要求 | 状态 | 来源/说明 | 待决策 |
|---|---|---|---|---|---|
| REQ-01 | scope | 本轮只对 B1 栋一层 146.01 m² 概念设计做评估；不得扩展到其他楼层、其他建筑、施工设计或结构设计。 | **HUMAN_CONFIRMED** | A3-2 指令 + A3-1S 授权范围 | 无 |
| REQ-02 | scope | A3-2 是评估任务，不是开发任务；本轮不得开始下一阶段开发。 | **HUMAN_CONFIRMED** | A3-2 指令 §二/§四 | 无 |
| REQ-03 | scope | 不得修改 A/B 方案、Vena 原始 JSON、墙/柱/梁/门洞等结构、旧家具自动复用/处置、原工作区469 dirty；不得关闭其他 findings；不得实现 A4/A2-1/A2-2/Viewer 重构。 | **HUMAN_CONFIRMED** | A3-2 指令 §四 | 无 |
| REQ-04 | scope | Round07/08 的 acceptance 只针对概念设计工程原型，不代表接受 A/B 经营方案或未经确认的业务假设；Round09 F-08 已 Human 接受，本轮仍未授权下一阶段。 | **HUMAN_CONFIRMED** | A3-2 指令 §一 | Human 若未来接受某个经营方案需单独决策 |
| REQ-05 | circulation | 1.2m 净宽适用于入口→各主要功能区的指定主要路线（包括这些路线经过的内部门洞）；不自动要求所有房间之间的所有门洞达到1.2m；这是概念设计约束，不是建筑规范。 | **HUMAN_CONFIRMED** | A3-1S-FINDINGS-RESOLUTION F-02 指令（2026-12-20） | 门位/0.9m冲突仍待现场 or Human 决策 |
| REQ-06 | positioning | B1 1F 场景主题为雨林主题的亲子体验 + 轻食 + 文创零售概念；仅作为本次概念场景。 | **HUMAN_CONFIRMED** | A3-1S 正式实施指令；A3-2 §三 | — |
| REQ-07 | positioning | “园区首个自然教育主题的配套商业首店”作为经营定位。 | **PROPOSED_ASSUMPTION** | A3 Assessment A3_SCENARIO §2 brief | Human 确认是否采用此定位 |
| REQ-08 | positioning | 目标客户为“亲子家庭与园区游客”。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief | Human 确认客户优先级与画像 |
| REQ-09 | positioning | 典型停留时长 30–60 分钟。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief | Human/运营确认停留、翻台与客流 |
| REQ-10 | positioning | 风格“温润雨林、浅色木、绿植与自然材料；不要高饱和游乐场”。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief | Human/品牌确认 |
| REQ-11 | positioning | 实际目标客群优先级、年/高峰客流、转化与消费力数据。 | **UNKNOWN** | 无资料 | 需 Human/调研 |
| REQ-12 | positioning | 品牌名称、视觉识别、导视内容与品牌规则。 | **UNKNOWN** | 无资料 | 需 Human/品牌 |
| REQ-13 | positioning | 营业日/营业时间、季节性、峰谷。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-14 | positioning | 商业模式、定价、收入目标与回报期。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-15 | positioning | 实际经营方/团队、服务标准与人员配置。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-16 | program | 功能应包含亲子自然教育/手作体验区。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief; A3-1S 方案计划 | 需 Human 确认实际用途与强度 |
| REQ-17 | program | 功能应包含轻食咖啡 + 文创零售。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief; A3-1S 方案计划 | 需 Human 确认具体业态 |
| REQ-18 | program | 功能应包含入口接待/导览/等候。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief; A3-1S 方案计划 | 需 Human 确认是否有此需求 |
| REQ-19 | program | A3-1S 的 requiredProgramKeys 为 experience/lightfood/retail/welcome/circulation（welcome、circulation 为自加辅助规划）。 | **PROPOSED_ASSUMPTION** | A3-1S scenario.mjs (meta.programSetBasis) | Human 确认 program set |
| REQ-20 | program | 主要 accessProgramKeys = experience/lightfood/retail，逐条从入口检查主路线。 | **PROPOSED_ASSUMPTION** | A3-1S scenario.mjs | 可与 Human 确认主要功能优先级 |
| REQ-21 | program | 实际活动内容、年龄范围、成组人数、单场时长、是否工作人员带领/自由活动。 | **UNKNOWN** | 无资料 | 需 Human/运营/教育负责人 |
| REQ-22 | program | 实际菜单/轻食制作方式、座位服务模型、峰值翻台。 | **UNKNOWN** | 无资料 | 需 Human/餐饮运营 |
| REQ-23 | program | 实际文创品类、供应商、库存、展示与储藏需求。 | **UNKNOWN** | 无资料 | 需 Human/零售运营 |
| REQ-24 | program | 是否需要后台、员工休息、储物、收货/垃圾区；是否需要与顾客流线分离。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-25 | program | experience/lightfood/retail 的优先级、比例与冲突取舍。 | **UNKNOWN** | 无资料 | 需 Human |
| REQ-26 | program | B1 该空间是否被允许用于上述经营用途（租赁/许可/规划/消防使用性质）。 | **UNKNOWN** | 无资料 | 需 Human/法务/许可 |
| REQ-27 | area | 可用空间基数：B1 1F 三个 space 合计宽×深为 58.719+28.566+58.719=146.004 m²。 | **SOURCE_VERIFIED** | 维纳旧规格 JSON 的 geometry.width×depth；A3-1S preflight | 若现场测量不同需重新计算 |
| REQ-28 | area | A3-1S 的 program area range：experience34–60(45)、lightfood25–40(31)、retail12–30(20)、welcome10–25(15)、circulation28–29(28.57) m²。 | **PROPOSED_ASSUMPTION** | A3-1S self-authored；**不在 A3 AC-07** | Human 逐项确认/替换，不能当正式需求 |
| REQ-29 | area | 4 项 capacity minima：体验8工位、轻食12座、文创展示8m、入口等候4座。 | **PROPOSED_ASSUMPTION** | A3 Assessment AC-07 (假设值，待确认) | Human 确认阈值与计数 |
| REQ-30 | capacity | capacity 计数假设：椅子/吧椅/扶手椅/凳子=1座，长椅/沙发=2，展示柜/书架宽度求和，工作椅=工位。 | **PROPOSED_ASSUMPTION** | A3-1S scenario.mjs / validation rules | 需 Human 确认计法 |
| REQ-31 | area | Human 最后确认的面积、容量目标和可接受区间。 | **UNKNOWN** | 尚待确认 | 需 Human |
| REQ-32 | area | 真实可经营容量、舒适度/客流容量、法定人员荷载或最大容纳人数。 | **UNKNOWN** | 无资料 | 需现场/消防/运营确认 |
| REQ-33 | area | 扣除墙厚、柱、井道、机电末端后的实际净使用面积。 | **UNKNOWN** | 无资料；墙柱结构数据缺失 | 需测绘/结构/MEP |
| REQ-34 | area | 未来扩展需求、可接受的面积弹性。 | **UNKNOWN** | 无资料 | 需 Human |
| REQ-35 | circulation | A3-1S 的主路线以房间1→走廊→房间2的空间邻接假设（experience/lightfood/retail 三个 accessProgramKeys）。 | **PROPOSED_ASSUMPTION** | A3-1S scenario.mjs / evaluation | 需 Human 确认主路线与优先级 |
| REQ-36 | circulation | 内部门洞实际位置、宽/高、门扇形式/开启方向、走廊净宽和可用净空。 | **UNKNOWN** | 旧 data 仅 room.attrs.门洞 0.9×2.05；门位由 viewer.roomDoorSpec 假设推导，无实测 | 需现场测量；门位不确定则 NOT_VERIFIED |
| REQ-37 | circulation | 顾客峰值动线、排队、入口缓冲与避开陈列/座位的实际行为。 | **UNKNOWN** | 无资料 | 需运营调研/人流模拟 |
| REQ-38 | circulation | 员工/服务/上菜/清洁/收货动线及与顾客分离要求。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-39 | circulation | 无障碍通行与使用要求。 | **UNKNOWN** | 无资料 | 需 Human/法规专业 |
| REQ-40 | circulation | 消防疏散路线、出口和安全出口要求、占用人数/疏散距离。 | **UNKNOWN** | 无资料 | 需消防专业 |
| REQ-41 | furniture | A/B 各新增35件家具；具体数量与尺寸假设见 round08 计划与 evidence。 | **PROPOSED_ASSUMPTION** | A3-1S design plan | 需 Human 确认实际需求与样式 |
| REQ-42 | furniture | A3-1S 中39件旧陈设逐件 not_participating（0复用）；F08分类为 REUSABLE23/NOT_REUSABLE0/INSUFFICIENT16（均为记录级）。 | **PROPOSED_ASSUMPTION** | A3-1S design choice; round09 F08 evidence | Human 未决定是否复用/处置；不得自动改变 |
| REQ-43 | furniture | 实际设备清单（咖啡机、水槽、冰箱、收银、消毒、储物等）及规格/尺寸。 | **UNKNOWN** | 无资料 | 需 Human/设备供应 |
| REQ-44 | furniture | 设备所需的电、水、排水、通风、排烟、声学、照明条件与设备维护空间。 | **UNKNOWN** | 无资料 | 需 MEP 专业 |
| REQ-45 | furniture | 实际员工人数、工作位置、服务点位与培训/安全要求。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-46 | furniture | 清洁、维护、储物、垃圾清运、补货等运营条件。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-47 | furniture | 39件旧陈设的实物存在/尺寸/状态/产权需要现场或人工确认。 | **UNKNOWN** | F08 evidence: physical baseline NOT_VERIFIED | 需清点/产权确认 |
| REQ-48 | budget | 预算 B 金额 / 可接受总投入上限。 | **UNKNOWN** | A3_SCENARIO 明示本轮未提供 | 需 Human 提供 |
| REQ-49 | budget | 预算范围（仅家具/软装，还是含装修/设备/运营/税费等）与审批流程。 | **UNKNOWN** | 无资料 | 需 Human |
| REQ-50 | cost | asset_registry 存在旧家具/软装参考价表；B1 1F 旧39估算19,480–54,900元（仅旧家具软装、非项目总价）。 | **SOURCE_VERIFIED** | asset_registry 单价表；旧 05-造价汇总 | 不是报价或预算确认；不能当总造价 |
| REQ-51 | cost | A/B 新增家具/软装估算：A 31,400–78,000元，B 28,000–70,000元（仅asset_registry家具/软装）。 | **PROPOSED_ASSUMPTION** | A3-1S build cost computation | Human 确认适用范围；预算B未提供 |
| REQ-52 | budget | 装修人工、辅材、机电、拆除、运输、税、设计费、不可预见费、运营成本单价。 | **UNKNOWN** | 无数据 | 需造价专业/供应商 |
| REQ-53 | budget | 收入、毛利、回报/回本期目标。 | **UNKNOWN** | 无资料 | 需 Human/运营 |
| REQ-54 | building_safety | 实际承重墙、柱梁板、结构体系、可开洞/不可动部位与荷载信息。 | **UNKNOWN** | 旧规格无 wall/slab/column/beam 和结构字段 | 需结构测量/专业确认 |
| REQ-55 | building_safety | 消防、无障碍、卫生、节能、暖通、电气等适用法规和审批要求。 | **UNKNOWN** | 无资料 | 需专业顾问/主管部门 |
| REQ-56 | building_safety | 实际层高、吊顶净高、机电管线与末端、消防喷淋等；现有层高2.65m仅是旧规格照片推定。 | **UNKNOWN** | 旧规格有层高但未实测；MEP资料缺失 | 需现场实测/图纸 |
| REQ-57 | building_safety | 业主/租户是否允许改造、是否允许设置这些经营功能、装修限制。 | **UNKNOWN** | 无资料 | 需 Human/业主 |
| REQ-58 | building_safety | 现场是否存在结构/消防/无障碍等硬约束，必须据此调整方案。 | **UNKNOWN** | 无资料 | 需专业评估 |
| REQ-59 | flexibility | A3 brief 允许的概念调整范围：家具、软装、可移动展陈与导视；不得拆改承重/外墙，不新开窗，不新增夹层。 | **PROPOSED_ASSUMPTION** | A3_SCENARIO §2 brief; A3-1S no structural change constraint | 其中“不拆改结构”与当前HUMAN禁止相符；“可调整范围”待 Human确认 |
| REQ-60 | flexibility | 实际可接受调整/不可调整/需审批的事项清单（资产、品牌、标识、租约、机电、开放时间）。 | **UNKNOWN** | 无资料 | 需 Human |
| REQ-61 | flexibility | 发生冲突时的优先级（安全 > 法规 > 运营？体验/容量/成本/预算/工期？）。 | **UNKNOWN** | 无资料 | 需 Human |
