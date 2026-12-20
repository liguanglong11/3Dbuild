# H. Evaluation and Benchmark Framework — 证明“会设计”，而非“会生成几何”

> 不能靠B1一个案例、测试数量或设计Agent自评分证明能力。评价必须独立、分层、预先固定、可复算、多域；本报告给研究提案，未执行全量benchmark。机器可读任务目录：`evidence/benchmark-tasks.json`（12类任务、16维度、4层）。

## 1. 多类型任务（12个拟议类；状态=PROPOSED NOT RUN）

|ID|类型|尺度/数据|主要难点（详见JSON）|
|---|---|---|---|
|BT-01|住宅两居改造|~70–100m²|住户需求、采光、构造、家庭行为|
|BT-02|零售旗舰|150–300m²|入口可见性、陈列/转化、后场/库存|
|BT-03|咖啡馆/轻食|80–150m²|设备/排烟/给排水、座位翻台、服务动线|
|BT-04|复合商业(B1 1F)|146m²|体验/轻食/零售多目标、未知门位/0.9m规则|
|BT-05|小办公室|200–400m²|工位灵活、会议声学、隐私/采光|
|BT-06|社区图书馆/公共文化|300–800m²|可达/疏散/公共参与/可访问|
|BT-07|口袋公园/景观节点|室外|季节/地形/排水/维护/生态|
|BT-08|既有建筑改造|多尺度|实测/结构/规范/历史与可逆性|
|BT-09|不规则/斜墙/柱网|异形|多边形几何、柱/斜墙/开口、非AABB|
|BT-10|两层/多层空间|2–3层|竖向交通/楼板/消防/运营|
|BT-11|强结构+机电约束|100–300m²|结构柱网/管井/机电容量约束|
|BT-12|真实客户预算咨询|真实|利益相关者/现场/法规/真实交付；必须Human/合同|

**任务级公平**：同一类参数/输入/地区/交付要求；每个任务有“golden facts”仅评测方持有（hidden），设计Agent不得见；旧答案（A3-1S/A3-2-T1/T2）不可混入测试上下文；版本化存储/不可随测试变。

## 2. 16个评价维度（不要只总分）

`D01 需求理解/歧义`（自动+blind专家），`D02 功能合理/邻接`（auto+expert+user），`D03 面积容量平衡`（automatic），`D04 空间设计质量/尺度/秩序`（专业盲评+用户），`D05 创意/方案实质差异`（专业配对盲评），`D06 商业目标适配`（专业+operational），`D07 人因/可达/无障碍体验`（auto+专业+用户），`D08 工程可行`（专业），`D09 规范符合`（only licensed professional/authority），`D10 几何正确/一致性`（auto/independent recompute），`D11 可视化质量/问题展示`（user+artifact check），`D12 成本经济`（auto+professional/data），`D13 可实施性/施工维护`（专业/承包商），`D14 修改迭代`（scripted change requests+auto），`D15 Agent操作效率/context/latency/tool calls`（instrumented），`D16 可追溯/证据/可信度`（artifact audit）。
详见JSON `evaluationDimensions`。**不是所有维度都能同一把尺子量**：商业结果→运营数据；规范→专业/部门；审美/偏好→用户/评审；不要把它们混成可计算总分。

## 3. 评价层次（四层）

- **B0 Sanity/Micro**：单方法/单规则（如面积算术、门洞≤1.2）；自动check+负例；目标：可复算、无泄漏。
- **B1 Vertical Slice**：一个概念场景（B1 1F）；自动checks+独立blind专业review+用户偏好（可选）；**不可声称real world/ops验证**。
- **B2 Cross-domain Generalization**：≥4 domains，包括住宅+零售+异形+多层；专业panel，预注册rubric；未见过任务；目标：泛化。
- **B3 Real Project/Outcome**：真实客户/现场/预算/许可；专业签认+用户评价+运营POE；可独立审计；目标：专业结果与真实价值。
每个任务记录：输入版本/地区/任务目标、rubric预注册版本、评测者、raw evaluation、争议/不确定性、可重跑证据。

## 4. 评价记录与计分（机制建议）

`EvaluationRecord {id,taskId,optionId,evaluatorType(auto|professional|user|operational|blind),dimension,metric,value,unit,method,version,threshold,status,evidenceRefs,confidence,limitations,reviewer,date}`。
- 自动维度：确定性/可重算；所有指标带formula/inputs/tolerance；单测/负例；失败可用。
- 专业/用户：盲评、预注册rubric、多评审、报告inter-rater agreement/disagreement；避免设计师自评自证；审美偏好与专业正确分开。
- 真实运营：定义KPI、基线/前后或对照、季节/客流/价格等混杂；预注册分析；POE后用证据改方法。
- **Gate**：硬安全/数据/几何 violations一票否决；各维度最低线；不声称“总分高=满足规范”。总体报告展示门槛+置信度，不只一个平均分。

## 5. 防泄漏/防迎合/防过拟合

- Agent运行前清理历史设计答案（A3-1S老方案/T1/T2等）；干净context；测试brief标明假设/未知；不给golden。
- 评分rubric/threshold在生成前固定并带hash；不可事后改权重。
- 选项匿名随机顺序；盲评；多个独立评审；记录分歧；对评审者/任务/模型结果分层。
- 隐藏任务/负例：不可能area、冲突门宽、0.9m门、缺数据；必须显示NOT_VERIFIED/FAIL而非编造。
- 防 leakage：测试样例不与训练/旧答案重合；agent操作日志/工具记录审计；不向评审暴露设计者身份；防止只对B1调参。
- 统计：多seed/多任务；报median/distribution；失败case也报；不要只挑最好的。
- **自我评分只是开发诊断**，不能作为唯一证据；独立评审/运营数据才能对外声称。

## 6. T2 自评89怎么用

T2在B1固定T1输入/固定rubric上自评89；可作为B1 regression基线或方法原型测试，不是独立验证也不是全局能力。A3-3建议保留T1/T2测试作为历史回归，加入B2和BT-01/03/09/10的未见任务；不把89当产品市场声明。需要专业评审/真实客户时另建B3。
