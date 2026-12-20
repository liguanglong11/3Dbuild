# A3-2-T1 — AI 自主设计、工具发现与产品进化实验（完整报告）

> 2026-12-21 · 新的独立实验 Round：**`3DBUILD-20261221-01`** · **评估+隔离实验**
> Base: `30e220f85d3c03cf768ddb9694a8fb6af62cf8be`（A3-2 assessment 后 main）
> 首次基线（v1.1）：tag `a3-2-t1-baseline` → commit **`8d1820bb042b924db42e9c685535a1af4ff01f13`**（在任何升级代码之前固定）
> 实验代码只存在于隔离分支 **`a3-2-t1-exp`**；**未合并 main、未生产部署、不改 Vena JSON / 469 dirty / 门墙结构 / A/B**。主线上只交付本报告与 evidence。
> **Round 交付状态：`SELF_REVIEW_PASS`（实验/自评完成）；设计能力自评：84.5/100，未达到85 → 设计能力 gate NOT PASSED。**
> **实验分支/提交**：`a3-2-t1-exp` @ **`120a756e8efa4eb03f1b8b3c5acbd31addb73589`**；基线 tag/commit **`a3-2-t1-baseline` = `8d1820bb042b924db42e9c685535a1af4ff01f13`**（remote 未创建 tag；commit 可访问）。main 仅文档/证据，见 `DELIVERY_SCOPE.md`；完整 state/实验代码在分支；未合并主线。

> 下一阶段产品决定 `BLOCKED_BY_HUMAN_DECISION`；现场真实数据 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；未经授权开发 `NOT AUTHORIZED`。等待 ChatGPT 独立审查 + Human 决定。

---

## 0. 最终结论（直接回答 6 问）

1. **当前 MAIBuild 能否支持 Agent 独立完成设计？** 能独立完成**概念级、结构化、可验证的一部分**：盲测 Agent 在无旧设计答案下，独立给出两套差异化方案和一轮修改，当前 `evaluateDesign` 20 checks 可复算；但全流程仍依赖 Harness 自行编写/evaluator 适配、没有自动布局求解器、没有通用 Agent API，且真实现场/结构/MEP/预算数据缺失。**本轮设计能力 84.5/100，低于85，不认定通过。**
2. **哪些能力已具备/不足？** 已具备：理解 brief 并标注未知、建模空间约束、给两套有差异的方案、手工可用的家具布置、确定性几何/容量/路线检查、成本参考、概念迭代。不足：自动布局、需求/验收统一账本、检查报告状态粒度、通用计划编译、增量修订、可计真实成本、3D 预览。
3. **工具限制**：最高优先级是 **无自动布局候选服务**（盲测需要手工摆放；报告过 0.03m 越界后自修），其次是 **通用编译/Agent 接口**、**增量修改/版本**、**检查报告** 和 **真实数据缺失**。
4. **能通过改进工具/引入外部/替换方案解决吗？** 可以部分解决：本轮隔离实验实现一个 `bridge` 增量修订 + 数量/成本黑盒，使 A→A-v2 从 181 ops 降到 7 ops 并精确回滚；但没有证据支持马上引入 Blender/Manifold/IfcOpenShell（不会解决最高优先缺口）。OR-Tools CP-SAT 是下一项最值得做的**隔离实验**（未安装未测）。
5. **改进后有无可测量提升？** **有，但有限且未过 gate**：设计能力自评 75 → 84.5（+9.5）；修改迭代/版本 7→14/15；B 的 proposed area 目标符合度从4/5→5/5；A→A-v2 7 ops/0 error/回滚真；升级后 44/48/46 props 全过几何边界/重叠检查。仍有未改进项和回归（见 §9）。
6. **下一阶段最值得投入？** 先把 Human 需求/预算/现场资料确认到位；产品上优先 **布局候选与可行性求解（先小规模 CP-SAT 对拍）**、**统一 check/requirement 报告（含容量阈值）**、**通用 plan 编译/变更集/预览**；暂不投入几何内核/IFC/Blender/大模型入口。

> 说明：本报告的分数是 Harness 自审 rubric 的自评，非 ChatGPT/Human 独立审查。`SELF_REVIEW_PASS` 指“实验闭环、证据与失败分析交付完成”，**不是** 设计能力85分通过。

---

## 1. 独立设计的完整结果

### 1.1 盲测协议（独立性）

- 独立子 agent `blind-designer`，只有干净输入目录 `/tmp/a3-2-t1-blind/inputs/`：`blind_brief.md`、`building-facts.json`。**没有提供 A3-1S/A3-2 的布局、家具配置、方案参数、验证结果或最终结论**；明确禁止读取其他目录/网络/隐藏答案。
- 允许继承的是失败经验（门0.9m、结构缺失、旧家具尺寸/来源问题等），不是设计答案。评估 Harness 用的 `designPlan` 只提供**通用 schema 模板**；blind option 的 zones/props 全来自独立输出，未使用 A3-1S 的 zoneRects/dispositions。
- 局限：同一模型家族、同一 Harness 生态；只能称“独立上下文 + 输入隔离”，不是组织级盲法，也不能证明模型不记得训练分布；记录协议并保留输入/输出哈希。详见 `blind_protocol.md`、`inputs/SHA256SUMS.txt`、`evidence/baseline_manifest.json`。

### 1.2 首次（升级前）盲测结果 v1.1

由 `blind-designer` 在无现有工具 API 的条件下，以 brief/facts 独立完成；Harness 用现有设计 schema 编译，`evaluateDesign` 复算。输出 `evidence/baseline/blind_design.json`。

| | A | B | A-v2 |
|---|---|---|---|
| 概念 | 北厅整间雨林手作，南厅轻食/零售/迎宾三区 | 入口旁体验工坊+后厅轻食+感官小院 | A 加2把体验椅 |
| 面积 m² | exp58.719 / lf25.53 / ret20.35 / wel12.839 / circ28.566 | exp27.38 + nook21.719 / lf37 / ret18.5 / wel12.839 / circ28.566 | 同A |
| 容量 | 8工位/12座/8.2m/4座 | 8/16/8.2/4 | 10/12/8.2/4 |
| props | 36 | 44 | 38 |
| checks | 11 PASS/0 FAIL/2 NV/7 ASSUMPTION | 同 | 同 |
| 主路线 | exp NV、lf PASS、ret PASS | exp PASS、lf NV、ret PASS | 同A |
| 家具软装参考成本 | 26,900–66,900元 | 26,200–66,800元 | 27,500–68,500元 |

- 数据质量：**所有硬几何 checks PASS（面积重算、zone边界/覆盖、props边界/重叠、入口几何）**，0结构错误；0.9m内部门 → 跨房路线 **NOT_VERIFIED**，没有伪报PASS；未测门扇、结构、MEP、预算、旧陈设实物均标注 UNKNOWN；B 的 experience 27.38 低于自拟参考下限34，明确说明取舍。
- 可视化：`evidence/baseline/preview/*.html` 为 evaluator 用 `render.mjs` **事后**生成的 2D plan（zone+props+入口1m假设），不是3D、不是合规证明；盲测 Agent 运行时并没有可调用 preview。
- **测试任务缺陷更正（升级之前）**：初始 brief 忘给原始价表；未改设计，仅用原始 asset_registry 价表做 cost-only baseline v1.1 addendum（原 v1.0 保留）。原盲测自拟成本约 A51.9–116.2k、B52.9–118.9k，远高于规范参考表；v1.1 为上述 26.9–66.9k 等。此缺陷归为“测试任务/验收标准缺陷”。

### 1.3 升级后同题复测结果（第二次完整测试）

全新独立上下文 `blind-designer-r2`，**同样的 brief、同样的原始 inputs（含 unit-prices），同样 schema、同样20-check evaluator**，另可用实验黑盒 harness/bridge。结果 `evidence/after/retest/retest_design.json`。

| | A「雨林种子站·Seed & Sip」 | B「雨林茶书房·Canopy Pantry」 | A-v2 |
|---|---|---|---|
| 概念 | 体验主导；入口 welcome/lf/retail，北厅整间体验 | 轻食茶树书房主导，体验在入口西侧，北厅 lf+retail | A 加2把体验椅 |
| 面积 m² | exp58.719 / lf27.75 / ret18.019 / wel12.95 / circ28.566 | exp48.359 / lf37.74 / ret20.979 / wel10.36 / circ28.566 | 同A |
| 容量 | 8工位/12座/8.2m/6座 | 8/14/8.2/4 | 10/12/8.2/6 |
| props | 44 | 48 | 46 |
| checks | 11 PASS/0 FAIL/2 NV/7 AB | 10 PASS/0 FAIL/3 NV/7 AB | 11/0/2/7 |
| 路线 | exp NV；lf PASS；ret PASS | exp PASS；lf NV；ret NV | 同A |
| 家具软装参考成本 | 27,200–69,100元（2类/3件未定价） | 28,900–73,200元（2类/3件未定价） | 27,800–70,700元 |

- 两套方案全部5项 proposed area 区间内；B 不再有 out-of-range（基线 B 是4/5）；**A/B 概念/面积/家具差异更清晰**（function swap；详见 JSON）。
- 升级后迭代 A→A-v2 由 bridge 增量执行：**7 ops**（2 entity.create +4 relation.add +1 meta update），added2/removed0/changed0，0错误，新 revision `rev_fba0adbc…`，capacity 10，rollback 到 A exact，**不是重新编译全案**。
- 复测仍**没有**：真实现场/结构/MEP/预算、3D、完整设备表、真实法规合规、实际造价；B 的3条主路线 NV 是未测门位/0.9m真实约束，不是工具算错。

**可视化**：`evidence/after/retest/preview/`（同样 2D SVG；生成工具与基线相同；没有 3D）。`evidence/after/retest/scorecard.json` 是复测自评。

---

## 2. 首次测试基线及评分（升级前，已冻结）

- **冻结**：tag `a3-2-t1-baseline` = `8d1820bb042b924db42e9c685535a1af4ff01f13`。之后不会改动 baseline 的 `blind_design.json`、evaluated states/evaluation、scorecard、inputs；v1.1 cost addendum 在升级之前已加入。哈希：`evidence/baseline_manifest.json`。
- **评分 rubric 和最低线**（自定、非 Human-confirmed，需要独立复核）：权重按任务书（10/15/10/10/20/10/10/15），每项最低线依次 **8/12/8/8/16/6/7/12**，总分 **85**。评分只认证据，不认代码/截图数量；未测不计PASS。`evidence/baseline/rubric.json`。
- 基线得分 **75/100**：需求9；空间13；多方案8；家具8；专业检查17；可视6；量价7；迭代7。最低线只未达 **iteration_trace 7<12**；总分<85 → **设计能力 gate NOT PASSED**。
- 主要扣分：没有实际增量版本链（A-v2 独立从头重编，ops181）；可视仅2D且事后；成本/工具/需求映射依靠人工/side-script；布局靠LLM手工、无自动候选生成。
- 评分是 Harness 自评，非独立审查；分数和证据允许 reviewer 重算/重评。

---

## 3. 工具能力缺口清单（根因分类）

完整10项：`GAP_ANALYSIS.md` + `evidence/gap-analysis.json`（每项含实际发生了什么、影响、复现条件、现有工具为何不行、替代、预期收益、风险、验证）。按 8 类根因汇总：

| 编号 | 缺口 | 根因类别 | 状态 |
|---|---|---|---|
| GAP-01 | 无统一 Agent API；读数据/需求/校验/预览要自写 ad-hoc 脚本 | 3 接口不适合 Agent | 评估 harness 有部分 CLI；产品未授权 |
| GAP-02 | `compilePlan` 硬编码 A3-1S `zoneRects`/旧处置，无法编译新方案 | 2 原生能力不足 | **实验 harness 解决**（隔离分支） |
| GAP-03 | 无布局/候选生成；zones/props 全靠手工；曾0.03m越界后自修 | 2 原生能力不足 | 未做（建议 CP-SAT 实验） |
| GAP-04 | 无增量修订/版本链：基线 A-v2 从头181 ops，无parent/diff/rollback | 2 原生能力不足 | **实验 bridge 解决**（7 ops，精确rollback） |
| GAP-05 | 容量阈值无单独 PASS/FAIL check；软面积越界只写 message，summary仍 FAIL0/ASSUMPTION | 5 专业规则不足 | 新发现，未修 |
| GAP-06 | 无可复用可视化接口；2D renderer为 evaluator 自写；无3D | 3 接口不适合 Agent | 部分：2D evaluator render |
| GAP-07 | Blender/Shapely/OR-Tools/IfcOpenShell等本地不可用 | 6 外部工具不可用 | 桌面研究，不安装 |
| GAP-08 | 现场测量/结构/MEP/消防/无障碍/门位/门扇/预算缺失 | 4 建筑数据不足 | **BLOCKED_BY_EXTERNAL_DEPENDENCY** |
| GAP-09 | 初始测试 brief 漏给项目价表，导致盲测自拟价格失真 | 8 测试任务缺陷 | v1.1 前修正（未改设计） |
| GAP-10 | 增量原型 wall-clock 中位 96.92ms > 全重建54.58ms（ops7 vs181） | 7 性能/成本 | 新回归，如实报告 |

**根因归纳**：
- **设计流程层**：A3-1S 把“固定 scenario plan + compiled ops + checker”打通，却没有把 **输入→结构化需求→候选→选择→变更** 封成 Agent 可重复调用的服务；因此独立设计被迫依靠手工 JSON/临时脚本。暴露得最明显的是 **布局候选** 和 **增量修订**。
- **数据层**：现场/结构/机电/许可/预算缺失是第一位真实阻塞，工具升级不能补造。对门0.9m和1.2m主路线的矛盾只能用 NOT_VERIFIED 如实表达，不能靠算法“通过”。
- **测试层**：初始价格表遗漏说明需要 evaluator 自审；已作为缺陷记录，未把低分归咎Agent。
- **理解/规划层**：Agent 曾写出重复 zoneKey、B experience 超界等问题；这些通过工具/自检发现并改好，不应错误归类成工具缺陷。盲测设计师也成功识别所有UNKNOWN，没有伪造PASS/PASS率。

---

## 4. 根因和影响分析

- **为何工具没有阻止手工？** 当前仓库是库/测试函数，不是端到端Agent工具面；A2-1/A4不授权。盲测被隔离后只能返回 JSON，由 Harness 事后编译——这既证明核心模型可复用，也说明产品接口缺位（GAP-01/02）。
- **为何 layout 是最高优先？** 面积、容量、出入口、通行、门洞约束耦合；手工放置后才用自写栅格/边界检查，迭代成本高（GAP-03）。这直接限制设计质量，而不是本地几何布尔能力。
- **为何必须做增量：** 基线A-v2 181 ops/新IDs、没有父版关系，无法证明“加2工位、其他不降”；bridge 的7 ops+精确回滚修复了“可追溯的修改”，但仍只是实验脚本，不是产品事务API。
- **检查层不足**：2020 checks 里容量只作为 `capacity_indicators_provisional` 指标，未给阈值 check；软目标失败状态和 summary 不一致会误导。尚需 Human 确认阈值，再把它变成显性 check；不能把假设门槛当正式法规。
- **外部工具结论**：Blender/Manifold/IfcOpenShell 不解决当前最高缺口；CP-SAT 可能在布局搜索有收益，但未安装未验证；Shapely 若将来做非矩形/旋转碰撞是候选。见 §5。

---

## 5. 外部工具及替代技术研究

完整：`EXTERNAL_TOOL_RESEARCH.md`，本地可用性 `evidence/tool-availability.json`（本地缺 Blender、Shapely、OR-Tools、IfcOpenShell、trimesh、ezdxf、numpy、PIL；node present但实验worktree无 node_modules）。未作安装/性能实测。

| 候选 | 官方资料 | 是否适合本轮 | 结论 |
|---|---|---|---|
| OR-Tools CP-SAT | https://developers.google.cn/optimization/cp/cp_solver?hl=en | 离散功能分区/容量/约束搜索 | **下一项值得做的小实验**；未安装、未试，不先接主线 |
| Shapely | https://shapely.readthedocs.io/en/stable/manual.html | 2D polygon/距离/缓冲 | 现在矩形 checks够用；未来非矩形/门扇/精确净距时再试 |
| Blender Python | https://docs.blender.org/api/current/bpy.types.Object.html | 3D预览/资产/材质 | 非本轮主问题；重，暂不接为主线；3D预览候选 |
| IfcOpenShell | https://docs.ifcopenshell.org/autoapi/ifcopenshell/index.html | IFC/BIM 构件语义 | 当前无结构/IFC/施工资料，先补数据；现在不接 |
| Manifold | https://manifoldcad.org/docs/jsapi/interfaces/manifold.ManifoldToplevel.html | 稳健3D布尔 | 本轮无新墙/开洞/布尔需求；不需要 |
| three.js 现有 viewer | https://threejs.org/docs/ | 3D表达 | 不重构不改viewer；视觉不代替验证 |

**结论**：没有证据支持替换技术主线；本轮不做几何内核。先补“布局搜索/检查反馈/可追溯增量/数据缺口接入模型”。 若Human批准，下一实验是 CP-SAT 在隔离环境小规模对拍；不是马上开发A4。

---

## 6. 实际实施的实验性升级

只进入隔离分支 `a3-2-t1-exp`（基于 main30e220f；**未合 main**），未改正式产品代码路径。新增：

1. `mbp/examples/a3-2-t1/harness.mjs`（baseline评估infrastructure）：把独立盲测JSON编译到当前 design schema，用当前 `evaluateDesign` 复核；不读旧布局（旧 plan 仅用于 schema模板）。属于评估工具，不计“升级”。
2. `mbp/examples/a3-2-t1/render.mjs`：通用确定性 2D SVG/HTML plan（zones+props+入口假设+20check表），不是3D/不是合规证明。
3. **升级 `mbp/examples/a3-2-t1/bridge.mjs`**：
   - `incrementalRevision(prevState, blind, prevIdx, nextIdx)`：按 zoneKey/name 匹配，新增2把椅子 → **7 ops**，验证、保留 A revision 为 parent lineage，生成 rollbackOps 并证明回到 exact previous rev；
   - `quantityCost(state, prices)`：按 `state` 计数 × 原始 asset_registry 静态价表；列每类数量/低高/未定价/排除项/预算UNKNOWN；
   - `compareValidation`：结构化对比（后续可拆）。
4. **4个实验测试** `mbp/test/20_a32t1_bridge.test.mjs`：增量为7 ops、确定性/不变性、成本=official prices（A26900–66900/B26200–66800/A-v227500–68500）、rollback exact。4/4 pass。
5. `evidence/after/*`：基准换后指标、cost、benchmark、TAP。

**升级范围限制**：bridge 只支持本轮的同zone几何增量+新增/移动；遇到 zone几何变化会 throw，不悄改；不是产品API。增量 prototyp 因为 validate+rollback+multiple candidate revision 计算，wall-clock 中位 96.92ms > 全重建54.58ms（7 runs），**性能不更好**；如实记为回归。

---

## 7. 升级前后对比

同一任务、同一 brief、同一 inputs、同一验收 evaluator；基线 tag=8d1820b，升级后是全新 `blind-designer-r2` 输出。详见 `evidence/before_after_metrics.json`。

| 项 | 基线 v1.1 | 升级后复测 |
|---|---:|---:|
| 设计能力总分（自评） | **75.0** | **84.5**（+9.5） |
| 每项最低线 | 仅 iteration 7<12 | **全部达标** |
| 总分 gates | **NOT PASS** | **NOT PASS**（84.5<85，差0.5） |
| A/B 面积在proposed区间 | A 5/5；B 4/5 | A 5/5；B 5/5 |
| A/B capacities | 8/12/8.2/4; 8/16/8.2/4 | 8/12/8.2/6; 8/14/8.2/4 |
| A/B/A-v2 props | 36/44/38 | 44/48/46 |
| checks | 11 PASS/0/2NV/7AB（A,B） | A 11/0/2/7; B 10/0/3/7 |
| A→A-v2 修改 | 独立重编181 ops，无父版关系 | **7 ops 增量**，0 error，rollback exact |
| A-v2 capacity | 10/12/8.2/4 | 10/12/8.2/6 |
| 2D可视化 | evaluator事后渲染 | evaluator事后渲染（同水平） |
| cost basis | v1.1 official prices | official prices（有些 type 未定价） |

**能力单项变化**：需求9→9；空间13→14；多方案8→9；家具8→8.5；检查17→17；可视6→6；量价7→7；迭代7→**14**。
**真实进步**：可追溯增量/回滚（+7）与 area范围合规（+1）；retest设计更丰富。**没有原因宣称工具已让所有能力提升**：可视、检查、量价未变；部分设计分数因不同方案质量（B全部在区间）而非只由工具产生。分数差仅0.5，不自由改 rubric 来凑过线。

**可复现场景**：`baseline/scorecard` + `after/retest/retest_scorecard` + before_after_metrics。A→A-v2 baseline bridge evidence `evidence/after/increment` (7 ops) 和 retest `evidence/after/retest/increment/inc`. 注意：基线 evaluated files 与 after 使用同样 evaluator；baseline design 的 A-v2 没有用 bridge（bridge 是后来升级），after 的 A-v2 使用 bridge。

---

## 8. 第二次完整测试结果

- 见 §1.3；2选项+A-v2 完整，结构错误0，20checks各；所有几何硬check PASS，0 FAIL；未验证路线明确；容量/面积/成本数值如上。
- A-v2 via bridge: `incremental-result.json` → `prevRevision=rev_04564753…`, `newRevision=rev_fba0adbc…`, `opCount7`, `added2`, `removed0`, `changed0`, `rollbackEqualsPrev:true`; checks summary 11 PASS/0 FAIL/2 NV/7 AB; capacity 10; 46 props。
- 复测并未改基线：baseline commit/tag 8d1820b 保持不变；after 的 JSON/state/evaluation 在另一个目录/commit。
- **没有新 3D**；2D preview 有；**没有现场实测**；**没有正式接受**。

---

## 9. 新发现的缺陷及回归问题

1. **GAP-05 检查状态表达**：容量阈值无专门 PASS/FAIL check；只 `capacity_indicators_provisional` metric；软面积 targets 越界时 message 说“超出proposed区间”，但 status `ASSUMPTION_BASED` 且 summary FAIL0；只读汇总会漏掉。需把“非正式assumption”和“proposed目标未达”分别展示，不可乱改正式PASS/FAIL。
2. **GAP-10 性能回归**：bridge增量包括验证/回滚/双revision哈希，7次中位96.92ms > full 54.58ms；ops数量减少96.1%但 latency未改善。不可宣传性能提升。
3. **retest B 的路线风险上升**：B 10 PASS/3 NV（baseline B11/2），因为含两个跨门区；这是设计选择，不是工具 bug；但说明“全 area在区间”可能牺牲路线可验证性。没有隐藏。
4. **cost coverage**：retest使用额外家具类型（边几、扶手椅、落地灯）无资产价表 → 每方案2类型/3件 unpriced；未定价列明。baseline v1.1价表全覆盖；升级后价格覆盖不升反降。
5. **增量工具范围窄**：只支持同 zone geometry/add/move；对 zone geometry/type changes 主动 throw；是实验原型，不能当产品版变更引擎。
6. **测试输入的盲法**：不同 subagent 上下文，输入文件隔离；但同模型家族、工具日志非加密隔离，不声称绝对盲法。 评分是 Harness 自评，待独立审查。

---

## 10. 当前 MAIBuild 能力边界

**可以做（有证据）**
- 从结构化需求（非自然语言自动）得到两套有实质差异 scheme；以当前 MBP domain APIs 编译（经 evaluator harness）。
- 在轴对齐矩形/已给 geometry 上确定性重算 area、zone/prop within、non-overlap、入口投影/1m假设、路线网络和容量 indicators（20check）。
- 对未知门洞/结构/预算如实 NOT_VERIFIED/UNKNOWN；不把0.9m报1.2m PASS。
- 基于官方静态价表算 家具/软装 quantity/cost range，列排除项/未定价/预算UNKNOWN。
- 在本轮实验路径里，A→A-v2 7 ops 增量变更并 exact rollback；2D plan HTML。

**不能做/边界**
- 不能自动从自然语言→structured plan/布局（必须Agent推理/手工写JSON）。无自动候选生成/优化。
- 不能在真实建筑上断言结构/消防/无障碍/规范合规、实际1.2m路线、真实容量/成本、实际家具复用；因为 source data missing/照片推定。
- 无通用产品级 Agent API/MCP、无真实3D preview、无通用plan compiler（只有实验harness）、无生产事务rollback。
- 不支持非矩形zones/复杂门扇几何/真实机电/结构；不接几何内核/IFC/Blender。

---

## 11. 下一阶段产品能力优先级建议

**P0（先做，不额外开发）**：Human确认真实需求、预算、门0.9/1.2规则取舍、现场测绘/结构/MEP/验收标准；否则85分以上也无真实项目意义。

**P1（产品能力，需另授权）**
1. **布局候选服务**：从 capacity/area/adjacency/clearance 候选 → 输出 feasible schemes；先隔离 experiment（OR-Tools CP-SAT 小实例 + 现有 evaluateDesign 对拍，含不可行证明）；不接几何内核。
2. **统一需求→检查→报告**：把 `ProgramRequirement`/capacity/area target/assumption status连成可读覆盖账本；容量阈值显式 PASS/FAIL（可能以 ASSUMPTION_BASED 分类），软目标别藏在 summary。
3. **通用 plan编译器 + 变更集/回滚接口**：把本轮 harness/bridge 的隔离实验产品化评估；先加固支持zone变化/移动/删除，性能优化，测试。
4. **通用2D/3D preview与artifact**：generic 2D SVG now; 3D adapter later (viewer)不重构 viewer。
5. **成本数据治理**：统一家具/设备价目、未定价清单、来源/日期/置信度，缺预算不做符合性判断。
6. **后再考虑**：CP-SAT/Shapely 试后决定；Blender/IfcOpenShell/Manifold不先接。

**优先级理由**：最高影响设计质量的是布局可行性；其次是检查可读性与迭代。不要先扩技术栈或大模型入口。

---

## 12. 尚未解决的问题及原因

- **现场/结构/MEP/消防/无障碍/实测/门位门扇/旧家具实物/预算**：来源缺失，需现场+专业+Human；属于 `BLOCKED_BY_EXTERNAL_DEPENDENCY`。
- **真实经营需求、目标客群、面积/容量、品牌、功能优先级、是否 A/B**：UNKNOWN/ PROPOSED，无 Human 确认；属于 `BLOCKED_BY_HUMAN_DECISION`。
- **自动布局 solver、统一检查报告、通用产品API、3D**：本轮未完成（未授权范围之外），已记录建议，无产品主线合并。
- **bridge prototype**：仅增量 add/move同zone；性能未改善；尚未成为正式产品工具。
- **预算/成本**：价表是静态且类型覆盖不全；非报价；无施工人工/机电/税费/运输。
- **评估自评 + 独立审查**：分数由Harness自审 rubric，不是宣称独立验证；等待ChatGPT + Human；没有修改 review/accept 状态。
- **授权边界**：实验代码仅 `a3-2-t1-exp`；不合并 main、不部署、不改Vena JSON/469 dirty/门墙/旧家具/A-B；没启动A4/A2-1/A2-2/Viewer重构。
- **旧 findings**：A3-1S-F-01/02/03/04/05/07等、A3-F-02/04/05/06仍open；本轮未关闭。

---

## 13. 证据/复现索引

- `blind_protocol.md` — 盲测协议、允许/禁止输入、已知限制
- `inputs/blind_brief.md`, `inputs/building-facts.json`, `inputs/unit-prices.json`, `inputs/SHA256SUMS.txt`
- `evidence/baseline_manifest.json` — 基线冻结hash/清单；`evidence/baseline/` — blind_design, evaluated(3 states+ops+eval), cost addendum, preview, scorecard, rubric
- `GAP_ANALYSIS.md` + `evidence/gap-analysis.json`
- `EXTERNAL_TOOL_RESEARCH.md` + `evidence/tool-availability.json`
- `evidence/after/bridge-tests.tap`, `benchmark.json`, `before_after_metrics.json`, `tool-evolution-assessment.json`
- `evidence/after/retest/` — retest_design, evaluated, cost, increment, preview, scorecard
- `evidence/after/increment/` — baseline A→A-v2 bridge increment evidence
- `evidence/after/cost/` — quantity/cost output for baseline states
- 实验分支代码：`mbp/examples/a3-2-t1/{harness,render,bridge}.mjs`, `mbp/test/20_a32t1_bridge.test.mjs`（**只在 a3-2-t1-exp**）
- 本报告：`A3_2_T1_AI_DESIGN_AND_TOOL_EVOLUTION_REPORT.md`；`README.md`

**复算命令**（在实验分支）：
```
node mbp/examples/a3-2-t1/harness.mjs 交接包/docs/A3-2-T1_2026-12-21/evidence/baseline/blind_design.json <tmp evaluated>
node mbp/examples/a3-2-t1/bridge.mjs increment .../evidence/baseline/evaluated/state-A.json .../blind_design.json <tmp increment>
node --test mbp/test/20_a32t1_bridge.test.mjs
```
**授权**：本轮仅隔离实验；未合并主线；实验后由ChatGPT独立审查，再由Human决定哪些成果进入正式 MAIBuild 路线。

**最终 Round 状态**：`SELF_REVIEW_PASS`（实验完成/自审）；**设计能力 gate: NOT PASSED（84.5<85）**；下一阶段 **BLOCKED_BY_HUMAN_DECISION** + 现场 **BLOCKED_BY_EXTERNAL_DEPENDENCY**；未授权开发 **NOT AUTHORIZED**。
