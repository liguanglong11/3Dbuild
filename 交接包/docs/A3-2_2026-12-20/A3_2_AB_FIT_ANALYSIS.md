# A3-2 A/B 需求符合性分析（只读；不选赢家）

> 数据来自 round08 A/B revisions 和 round09 F08 分类；**没有修改方案**。
> 本文件只做需求符合性；不给出最终推荐，不将自拟阈值当正式需求。
> 机器数据：`evidence/ab-fit-matrix.json`；完整需求：`evidence/requirements-register.json`。

**一句结论**：两方案都只在“未经确认的 A3-1S 假设”（面积/容量）下数字达标，且各有不同主路线 NOT_VERIFIED；**不存在基于当前证据可选的唯一优胜方案**。
A/B 的 revisions：A `rev_5a0613cd…`，B `rev_423a3404…`（与 round08 相同）。

| ID | 需求主题 | A | B |
|---|---|---|---|
| FIT-01 | 雨林主题/亲子体验+轻食+文创零售场景（REQ-06） | **SUPPORTS_AS_PROPOSED** — 方案A概念上覆盖3功能；无品牌/目标客群证据，不证明经营适配 | **SUPPORTS_AS_PROPOSED** — 方案B同；均只概念提案 |
| FIT-02 | 体验空间与体验优先假设（REQ-16/25/28） | **PARTIAL / depends** — experience45.14m²=30.9% floor；自拟34–60内；同入口房间，条件路线PASS | **PARTIAL / depends** — experience58.719m²=40.2%；整间房（接近自拟上限60）；需跨房路线NOT_VERIFIED |
| FIT-03 | 文创零售配置（REQ-17/28） | **PARTIAL / depends** — retail28.379=19.4%，display8.4m；自拟12–30内 | **PARTIAL / depends** — retail17.76=12.2%，display9.2m；自拟12–30内；展示面略高 |
| FIT-04 | 轻食（REQ-17/28） | **EQUAL** — lightfood30.34m²,12座；自拟25–40内 | **EQUAL** — 同A（30.34m²,12座） |
| FIT-05 | 入口接待/等候（REQ-18/28） | **PARTIAL / depends** — welcome13.579m²,4座；较大入口配比 | **PARTIAL / depends** — welcome10.619m²,4座；较小 |
| FIT-06 | 1.2m主路线：入口→experience（REQ-05） | **PASS** — 同房间，无内部门，通道3.6m；entrance swing另为假设 | **NOT_VERIFIED** — 经走廊+2内部门，0.9m<1.2；门位为viewer假设 |
| FIT-07 | 1.2m主路线：入口→lightfood/retail（REQ-05） | **NOT_VERIFIED** — 经走廊+2内部门，0.9m<1.2；门位为viewer假设 | **PASS** — 同房间，无内部门，通道1.4m；entrance swing另为假设 |
| FIT-08 | program area targets（REQ-28，自拟假设） | **IN_PROPOSED_RANGE** — experience45.14, retail28.379, welcome13.579, lightfood30.34, circulation28.566 均在自拟范围 | **IN_PROPOSED_RANGE** — experience58.719, retail17.76, welcome10.619 均在内；自拟范围，未确认 |
| FIT-09 | capacity minima（REQ-29，PROPOSED） | **MEETS_PROPOSED_COUNT** — 8工位/12座/8.4m展示/4等候座（按假设计数） | **MEETS_PROPOSED_COUNT** — 8/12/9.2/4；display略高 |
| FIT-10 | 家具/软装成本区间（REQ-51，仅家具） | **LOWER_BOUND_HIGHER** — 31,400–78,000元（range 上界较高） | **LOWER_BOUND_LOWER** — 28,000–70,000元（range 下界较低）；均不能判断预算符合性 |
| FIT-11 | 设备/员工/服务/清洁/无障碍/消防/结构/实际尺寸（REQ-11..15,21..26,32..40,43..46,54..58） | **CANNOT_ASSESS** — 资料缺失；不能判断合规或运营可行性 | **CANNOT_ASSESS** — 同A，资料缺失 |
| FIT-12 | 旧39陈设复用（REQ-42） | **NO_REUSE_BY_DESIGN** — 0复用；REUSABLE23只是记录级候选；未自动处置 | **NO_REUSE_BY_DESIGN** — 同A，未自动处置 |
| FIT-13 | 可调整/不可调整与预算/品牌偏好（REQ-10/12/59..61） | **CANNOT_ASSESS** — 品牌/实际可调整清单未知 | **CANNOT_ASSESS** — 同A，未知 |
