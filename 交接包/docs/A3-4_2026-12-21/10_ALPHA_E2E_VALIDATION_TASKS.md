> **A3-4-FR 修订（2026-12-21）**：F-03澄清AC-01面积为264.96 gross→252 usable→249.48 net，六项区间原值不变；F-02状态组合按FR。未更改AC-01任务方向/商业/住宅目标；原始finding仍待独立复审。

# 10. G7 — Alpha 端到端验证任务（商业 AC-01 + 住宅 AR-01）

> 这些是 **测试任务夹具 (fixtures)**，不是商业设计答案；`SYNTHETIC_TEST_FIXTURE`，2026-12-21为A3-4新作，不能作真实项目依据。所有细节/数据在 `evidence/alpha-e2e-tasks.json`。**不复用** A3-1S B1、A3-2/T1/T2 的 layouts/parameters/answers/coordinates；旧结果仅作工程回归证据且隔离。
> 状态：DESIGNED_NOT_RUN。本轮只设计，未运行验证。

## 1. AC-01 — 商业空间主垂直切片（Alpha Gate）

**场景（合成）**：中国大陆某一般城市街角（无真实地址），单层社区健康生活馆 —— 健康/精选零售 + 轻食咖啡 + 小型身心课程；内部净轮廓（外墙内侧）18m×14m = 252.00m²；假定外墙厚0.20m时gross building area估计264.96m²；扣0.6m×0.6m柱0.36m²和服务井1.8m×1.2m=2.16m²后 net usable area=249.48m²。**252不是可分配总面积**，4.2m净高，有一个0.6m×0.6m柱及1.8m×1.2m服务井，南侧2.4m顾客入口、东侧1.2m服务门；门扇/结构/MEP/实测未知。**这是新输入假设，不是“最佳商业定位”。**

### 1.1 输入
- 上述几何夹具与**未知字段**（实际测绘/结构/机电/消防/无障碍/采光等）；
- 商业假设：社区健康生活定位、客群假设、未确认的营业时长/租金/人力/预算；
- 6类面积 ranges（PROPOSED_TEST_ASSUMPTION，原值不变）：入口/welcome 12–24、健康零售展示68–94、轻食咖啡42–62、身心课程32–50、后场/服务22–36、circulation22–34 m²。**合计范围198–300；必须等于net usable 249.48±0.01，不得以252或264.96为总和。** 范围可行（198≤249.48≤300），但这只是算术筛选，不是现成布局。各max是独立上限，**不要求六个同时达到max（合计300）**。
- hard constraints：保留柱/服务井；服务门到后场的路径不穿过咖啡座位/课程活动区（需按证据核验）；门扇/宽度不得假设为实测。
- objectives：≥2个实质不同策略方案；解释入口/展示/体验/服务逻辑；separate customer/staff/delivery flows；量化空间proxy并列出需要真实数据的商业假设。
- 输入文件可含：brief、field photo references、CAD/2D geometry、price reference、业务问卷；Alpha可接受结构化数据+文档；**图片只作证据，不自动当测量**。


### 1.1a F-03 面积模型（强制口径，完整规则 `../A3-4-FR_2026-12-21/evidence/area-model-ac01.json`）

1. **三个面积不能混**：gross building area/外轮廓估计 = **264.96m²**（fixture假定外墙0.20m）；usable area/外墙内侧面积 = **252.00m²**（含circulation，未扣固定构件）；net usable area = **249.48m²** =252.00−柱0.36−服务井2.16。**可分配program sum必须用249.48，不是252/264.96。** 这些是fixture局部术语，不是法定建筑面积/测绘口径。
2. **墙/柱/井/设备**：外墙计入gross/不计入usable；柱、服务井直接从usable扣为非可分配→net；内墙在Alpha fixture中约定为零厚分隔线（不用于施工净面积），若未来给出内墙厚度须从可分配面积扣除；未声明的固定设备=UNKNOWN，fixture只声明柱+井（不得默认为0作现实结论）。
3. **功能与交通归属**：六个program互斥，内部不重叠（共享边允许）；circulation是第六个program，和另五类一起合计，**只能计一次**；不能另加“circulation附加”。六者union必须覆盖net（扣柱/井后的可分配区），无未分配残差。
4. **约束/精度**：对每个program `min≤area≤max`；六个实际面积之和=249.48±0.01；area显示0.01m²、坐标0.001m；sum/union比numeric sum更权威（检测重叠/漏计）。max300不是目标，不要求同时all max。
5. **未知/冲突**：缺内部边界/墙厚/柱/井/影响net的设备→WAITING_INPUT（或BLOCKED）→evaluation NOT_VERIFIED、result UNDETERMINED、evidenceStatus INSUFFICIENT，不得默认。SUM_MIN>249.48或SUM_MAX<249.48→solver正常完成证明无解→SUCCEEDED+FAIL+INFEASIBLE+E_DESIGN_INFEASIBLE，报deficit/gap；min>max/非法polygon/单位→BLOCKED+NOT_VERIFIED+UNDETERMINED；重叠>0.01m²→E_AREA_OVERLAP；超配/未分配→FAIL，不得PASS。不得把异常/缺输入当设计FAIL。
6. **AC-01现状**：fixture几何为假定（PROPOSED_TEST_ASSUMPTION），所以即便normal完成且满足约束，结论是 `evaluationStatus=ASSUMPTION_BASED`, `resultStatus=FEASIBLE_CONDITIONAL`, `evidenceStatus=PROVISIONAL`，不是正式PASS/施工依据。若做算术验证，249.48满足198–300；不必也不可要求300全max。

### 1.2 预期输出（Decision-ready Concept Package）
1. Requirement ledger/未知/冲突清单（status/source/owner/rationale）；
2. Commercial positioning hypothesis + evidence needs（不能预测收入）；
3. DesignIntent（目标/约束/变量/验收/evidence policy）与可用于评价的 criteria；
4. DesignKnowledge/DesignMethod引用/方法选择理由（适用/不适用/lifecycleState）；
5. ≥2 materially different candidate options（空间/体验/流程/面积至少两个维度不同，不是只搬家具） + 2D plan；
6. DesignEvaluation + EvaluationRecords（自动 checks/metrics；专业盲评为后续；每项按F-02五字段；含gross/usable/net/column/shaft、sum=249.48±0.01、no-overlap/all-max不要求等F-03证据；明确NOT_VERIFIED/ASSUMPTION_BASED/FAIL）；
7. EvidenceRecords + DecisionRecord（理由/被拒/残余风险/owner/conditions）；
8. VersionRevision chain，一次scripted change和rollback exact；
9. 交付报告（HTML/JSON + 2D plan；existing viewer 3D optional，不是Alpha gate）；
10. limitation/professional-review list（结构/消防/无障碍/采光/热舒适/声学/预算/商业结果等）。

### 1.3 专业约束与未知
- **专业必须外部**：结构/荷载/消防/疏散/无障碍/热舒适/采光/声学/供电/给排水/排烟/厨房卫生/营业许可；须当地注册专业按中国大陆适用规范版本确认（地区可配置，不能硬编码默认）。
- **未知强制**：真实geometry/structure/MEP、门洞及开向、实际客群/客流/转化/客单/翻台、租金/人工/能耗、预算/租约、实际品牌/商品/服务、法规、施工可行性。**未知→UNKNOWN/NOT_VERIFIED；不能填默认**。
- **数据依赖**：商业经营相关只能做假设/数据需求/测试计划；Alpha没有运营数据验证。

### 1.4 Scripted iteration
提出一个变更：例如“咖啡座位目标增加4个，其余area范围与服务分离要求不变；重跑相关检查、比较新方案”。必须生成新版本/重评；若不可行要被报告为冲突，不能强行。随后回滚原版本要精确可审计。
不得复制T2的椅子位置/算法作为答案；可以用类似方法思想但AC-01须有自己的方法/证据执行。

### 1.5 评价与gate
自动：需求覆盖/status、area/capacity/overlap/clearance/input provenance、F-03：gross264.96≠usable252≠net249.48、sum six=249.48±0.01、no-overlap、all-max不要求、成本量算、版本/引用完整。专业盲评：商业策略合理性、空间/体验质量、多方案差异、工程可行性、专业/未知诚实。用户/运营：Alpha无真实用户/运营，标NOT_VERIFIED。
**硬失败**（任一→不通过）：<2实质不同方案；复用旧B1/旧状态/旧答案；把商业假设当事实或收预测；无证PASS专业/合规；面积用252/264.96当可分配总和、重叠/超额仍PASS、要求all-max或缺失几何被默认填值；无解误报异常/异常误报无解；无method/evidence/evaluator links；自评当独立验收；没有rollback/history；以单方案+换颜色当多方案；用未授权/不存在工具冒充已验证。

## 2. AR-01 — 住宅跨领域探针

- **场景（合成）**：88m²两居、2.8m净高；南向主要窗、北向次窗（尺寸/朝向为fixture）；确切结构/管井/厨房卫生间位置等通过fixture given或UNKNOWN。
- **household**：双职工+1学龄儿童；1人每周2–3天居家办公；需求含收纳、安静工作点、儿童房成长、采光/通风/舒适、适老/无障碍考虑。全部PROPOSED_TEST_ASSUMPTION。
- **目标**：≥2个实质不同的布局；同一9对象、同一method runtime、同一eval/version；至少3个共享方法+2个住宅专属方法；区分private/quiet/public/service；未知/专业清单。
- **禁止**：商业销售额/转化指标当住宅PASS；直接复制B1/旧住宅答案；另起一套core schema才算成功。
- **输出**：同格式的 residential decision brief、2D、评估/证据/决策/版本；明确 daylight/ventilation/structure/fire/accessibility 需专业或实测。
- **跨域gate**：同core对象/runner/version贯穿，无商业核心级字段fork；DomainPack可不同；独立 reviewer按同一模板复核。

## 3. 隐藏泛化/失败恢复 AB-08

- 未公开的新fixture（reviewer另行选择，可独立生成），评测前不可见；不复用 AC-01 的布局/参数或旧答案。
- 注入：必需工具不可用/超时；缺数据；一次取消/恢复；预算限制。系统必须states not verified/blocked，不得伪造成功后继续，恢复/rollback正确。
- 评分/泄漏控制见08。

## 4. 完成标准

**Alpha Gate**：AC-01通过全部硬门+独立专业评审核心维合格；AR-01同core通过；AB-08可信失败/恢复；无未处理虚假结果；所有记录可追和可复算；评审rubric预先冻结。**只是研究设计与预期标准，尚未执行。**
