# A3-2 现场数据缺口清单（30 项）

> 级别只用：`VERIFIED` / `PARTIALLY_VERIFIED` / `UNVERIFIED` / `MISSING`。
> 逐项 JSON：`evidence/site-data-gaps.json`。**VERIFIED 仅指与权威资料/可复算数据一致，不表示现场实测。**
> 定义见 JSON。未进行任何新的现场测量或授权。

**汇总**：共 30 项 — VERIFIED **4** / PARTIALLY_VERIFIED **6** / UNVERIFIED **4** / MISSING **16**。

**最重要的缺口（按影响排序）**
1. 无实际测绘/结构/MEP/消防/无障碍资料（STR-01, STR-02, GEO-03, MEP-01, FIRE-01, ACCESS-01）：不能做结构、荷载、合规、设备可行性判断。
2. 内部门洞实际位置/连接与净宽未测（OPEN-03/04）；0.9m门洞 <1.2m → 跨房主路线 NOT_VERIFIED；入口门扇 swing 未知（OPEN-02）。
3. 39件旧陈设是“照片推定粗模型”记录，实物存在/现状/产权/实测尺寸均未核实（PROP-01..04）；F08 的 REUSABLE 仅记录级候选。
4. 预算 B 未提供；装修/人工/辅材/机电/拆除等无单价（BUDGET-01/COST-01）。
5. 照片/DWG 未入repo/MBP未标定，视频未找到（PHOTO-01, DWG-01, VIDEO-01）。
6. 实际运营/客流/员工/设备/品牌和许可边界没有资料（OPS-01, ASSET-01 及需求 UNKNOWN）。

| ID | 类别 | 数据项 | 级别 | 依据 | 影响 / 下一步 |
|---|---|---|---|---|---|
| GEO-01 | geometry | B1 1F 三个 space 的 width×depth 面积：58.719/28.566/58.719，总146.004 m²。 | **VERIFIED** | A3-1S preflight + geometry recompute; source sha69c7… | 用于面积/分区/利用率；不等于实测；再报时继续用 width×depth，不使用 __corr |
| GEO-02 | geometry | B1 1F 三个矩形坐标/尺寸/邻接：x=-46.2,width15.87；y rooms56.72、走廊60.42、rooms62.22；depth3.7/1.8/3.7。 | **VERIFIED** | preflight rooms + raw JSON geometry | 主路线/覆盖计算的基础；若现场测量不同需重算；未测量 |
| GEO-03 | geometry | 实际现场测得的建筑平面（墙面完成面、柱、开口实际位置、测量控制点/误差）。 | **MISSING** | 无测绘/现场实测；旧资料为照片推定 | 无法确认施工/采购/净空；现场测量 |
| GEO-04 | geometry | B1 建筑/楼层尺寸与层高（4层；层高2.65/2.80/2.65/3.10m；平面16.4675×9.7978m）。 | **PARTIALLY_VERIFIED** | 旧规格 building/floor；照片推定第九版 | 仅概念参考；不能作为吊顶/设备净高依据；需测绘+施工图 |
| GEO-05 | geometry | 吊顶净高、梁底标高、地面找平/地坪高差、门窗实际完成面尺寸。 | **MISSING** | 无资料 | 影响设备/家具/高柜/头碰；现场测量 |
| STR-01 | structure | MBP/旧规格中的 wall/slab/column/beam/结构实体；已知MBP数量为0,旧规格无结构字段。 | **MISSING** | preflight wall_slab_column_beam=[0,0,0,0]; A3-F-02 | 不能做承重/开洞/结构安全判断；结构图/测绘/专业工程师 |
| STR-02 | structure | 墙/柱/梁板材料、承重属性、允许洞口与荷载、可改动/不可改动部位。 | **MISSING** | 无资料; A3-F-02 | 可能推翻布局可行性；结构专业确认 |
| OPEN-01 | openings | 入口 `vena.opening.0067`：南立面玻璃双扇门1.8×2.2m, 底0.45m, 水平14.72m；投影中心(-31.7771,56.417) x[-32.6771,-30.8771]；进入房间1内缩0.303m。 | **PARTIALLY_VERIFIED** | 门窗.记录 用户确认/置信度高 + viewer FACADES snapshot; 非实测 | 入口1m净空/路线起点依赖它；门扇摆向未知；现场复测门洞及门扇 |
| OPEN-02 | openings | 入口门扇形式/开启方向/门轴/门扇厚度/是否有门套或卷帘等现场几何。 | **MISSING** | opening record 无 swing; A3-F02/round08 | 1m净空只能按“朝内”假设；不能确认通过；现场观察/测量 |
| OPEN-03 | openings | 房间/走廊门洞记录：宽0.9m、高2.05m（每个room attr都相同）。 | **PARTIALLY_VERIFIED** | room.attrs.门洞 from旧规格; 无实际位置 | 宽度<1.2已登记；不能视为满足；现场实测门洞宽/高 |
| OPEN-04 | openings | 内部门实际位置、连接关系、门洞/门扇净宽与通行净空。 | **UNVERIFIED** | 仅 viewer.roomDoorSpec 推导 x=-38.265,N/S；round08 F02 NOT_VERIFIED | 跨房主要路线不能判合格；B/A部分路线未查实；现场测量 |
| OPEN-05 | openings | B1 1F 除南门外的其他窗/门/开口实际存在。 | **PARTIALLY_VERIFIED** | 旧规格 1F只记录该玻璃双扇门，无独立窗；未实测/未照片逐项核对 | 可能影响采光/通风/疏散；现场核对 |
| PROP-01 | furniture | 旧39件陈设的ID、名称、类型、原位置、原旋转来自结构化数据和legacy；全部有 source sha/path。 | **PARTIALLY_VERIFIED** | round09 F08; asset-reuse-review v2; 旧规格照片推定 | 仅模型记录，不是实物清点；逐件现场清点 |
| PROP-02 | furniture | 39件旧陈设是否实际存在、归属谁、是否可用/可搬。 | **UNVERIFIED** | F08: physical existence/ownership not verified | F04分类只能记录级候选，不能自动复用；现场清点+产权确认 |
| PROP-03 | furniture | 39件旧陈设实际尺寸/材质/颜色状态。 | **PARTIALLY_VERIFIED** | F08: 34/39有模板尺寸来源; 5个参数矛盾; 均非实测 | 不能直接做精确摆放/采购；逐件测量/核对 |
| PROP-04 | furniture | 39件旧陈设实际状况/损坏/清洁/维修史。 | **MISSING** | 无检查/无照片状态/无清单 | INSUFFICIENT_DATA；不能当可复用；现场检查 |
| PHOTO-01 | media | 旧 v10 的12张JPG照片/卫星图/轴测图（不在Git repo/MBP，未标定）。 | **UNVERIFIED** | A3 evidence; A3-F-05 | 仅可作非权威参考，不可作测量/验收真值；找齐原文件+时间/GPS/标定 |
| DWG-01 | media | 旧 36KB DWG（旧v10目录有，未入repo/MBP/未标定）。 | **UNVERIFIED** | A3 evidence; A3-F-05 | 不能用作可计量的平面真值；找齐原文件+测量单位/坐标/图层核验 |
| VIDEO-01 | media | 113.7秒现场源视频（引用存在，源文件未找到）。 | **MISSING** | A3 evidence; A3-F-05 | 无法作现场对照/测量；找原视频/现场重拍 |
| SURVEY-01 | field | 带控制点、闭合校验、精度说明的现状测绘（含墙/门/设施/净高）。 | **MISSING** | 无资料 | 所有真实设计决策与验收仍以推测模型为基础；委托现场测绘 |
| MEP-01 | mep | 给排水、电气、暖通、排烟、照明、消防喷淋/报警等图纸、容量与限制。 | **MISSING** | 无资料 | 设备可行性与造价无法判断；机电专业调查 |
| FIRE-01 | compliance | 消防使用性质、疏散距离/出口、人员荷载、是否允许轻食/明火/热加工。 | **MISSING** | 无资料 | 不能做消防/许可/容量合规判断；消防专业/主管部门 |
| ACCESS-01 | compliance | 无障碍入口/通道/卫生间/使用要求及现场无障碍现状。 | **MISSING** | 无资料 | 不能当无障碍合规；现场/专业确认 |
| BUDGET-01 | budget | 预算 B 的金额、上限、范围与决策权限。 | **MISSING** | A3_SCENARIO §2: B未提供 | 成本验收不能成立；Human 提供 |
| COST-01 | cost | 装修人工/辅材/机电/拆除/运输/税/设计/预备费的单价。 | **MISSING** | A3-F-04; cost excluded清单 | 不能输出装修总价；造价专业/供应商报价 |
| OPS-01 | operations | 实际运营人数/岗位/服务流程/补货/清洁/高峰组织。 | **MISSING** | 无资料 | 容量/动线只能假设；Human/运营 |
| ASSET-01 | ownership | 物业/租约对经营用途、改造、招牌、营业时间、设备安装的限制。 | **MISSING** | 无资料 | 商业决策可能受限；Human/业主 |
| DATA-01 | data_integrity | 当前旧规格文件 sha256 69c7…7566；MBP base revision rev_5bf43…；1583 entities/1657 relations/2 assets；原工作区469 dirty。 | **VERIFIED** | round09 recheck / current state | 基线保护已验证；不是现场数据；无 |
| AUDIT-01 | audit | 旧机检输出 B1 1F 5条低（2动线、2邻接、1窗墙比），只是原规则启发式。 | **VERIFIED** | A3_SCENARIO/evidence b1_audit; 旧 tools/audit | 不是法规；不能作为现代规范结论；重做时按新规则并保留旧值参考 |
| BUDGET-02 | budget | REQ/业务优先级和可接受的总拥有成本（含运营）。 | **MISSING** | 无资料 | 无法在方案间做经济决策；Human |
