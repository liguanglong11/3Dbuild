# A3_1S_IMPLEMENTATION_REPORT — B1 1F 概念设计垂直切片（2026-12-20）

> **2026-12-20 A3-1S-FINDINGS-RESOLUTION（round 08）更正**：本文件是 round07 的初始实现报告。四项审查后的修正与证据见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_FINDINGS_RESOLUTION_REPORT.md`：op 数 172 不应把 39 个 cascade relation removals 加进去（211 是误加）；circulation 改为逐主要路线、门/通道分离（A 10/0/3/7，B 11/0/2/7）；面积区间是 A3-1S 自拟、AC-07 只含容量下限；39 旧陈设已逐件分类。以下旧数字保留为历史；关键处已加更正。

> Round `3DBUILD-20261220-07`（round07 初始 implementation；round06 是未发布首次 build）· 状态 **HARNESS_REPORTED**
> base commit：`6b73f8577012ae82c5fc7c43230dc3467871cb7e`；固定交付 commit 见 round 06 记录（含本文件的 commit）。
> 授权：仅 A3-1S — B1 栋一层 146.01 m² 概念设计垂直切片。**不是 A2-1 MCP/Agent API、不是 A2-2 几何、不是施工设计。**
> **没有**改维纳生产 JSON、469 dirty、旧数据；没有引入 Blender/Manifold/OCCT/IfcOpenShell/Bonsai/MCP/新依赖。

## 0. 结论先行

**A3-1S 的垂直切片实现完成并通过全部功能/事务测试（86 tests / 0 fail，A2-0 原 59 全过）。**
但 **不是“全部 AC PASS”**：**7 PASS / 5 NOT_VERIFIED / 0 FAIL / 0 BLOCKED**。主要未验证来自数据本身：

- 内部门宽度 0.9m < 本轮 1.2m 通行约束（门位置还是旧 viewer 的推导假设）→ 动线只能 NOT_VERIFIED；
- 入口门扇摆向未知 → 入口 1m 净空是 ASSUMPTION_BASED；
- 容量下限来自 A3 AC-07；**面积区间是 A3-1S 自拟**（不在AC-07）；均未 Human 确认（round08 更正）；
- 人工最终验收尚未发生（本轮只能 HARNESS_REPORTED）。

**建议**：请 ChatGPT 独立审查 + Human 决定是否接受本轮、是否允许下一轮处理门/需求确认。**不能把这个结果当作已自动进入下一阶段。**

## 1. 实际实现（代码 + 数据 + 视觉入口）

### 1.1 代码 diff 摘要（相对 base `6b73f85`）

新增：
- `mbp/src/design.mjs` — 最小 design domain：`designView`, `validateDesignStructure`, `evaluateDesign`, `validateDesignProject`,
  几何 helper, `entranceGeometry`, `assumedRoomDoors`, `circulationModel`。
- `mbp/src/design-ops.mjs` — 结构化领域操作 builder（zone/program/constraint/prop/meta，全走 MOP op）。
- `mbp/design/a3-1s-rules.json` — 规则快照（sizes、阈值、allowed adjacency、B1 南立面表、来源 SHA）。
- `mbp/examples/a3-1s/scenario.mjs` — 结构化 intent（A/B program/zone/props + dispositions）和 `compilePlan`。
- `mbp/examples/a3-1s/build-a3-1s.mjs` — 隔离 import→两个副本→propose/approve/commit→evaluate→rollback probe→cost/compare/evidence。
- `mbp/examples/a3-1s/build-previews.mjs` — 用现有 viewer 生成 A/B HTML，追加 overlay HUD/zone 薄片/2D mini-map/compare 页。
- `mbp/test/14_design_model.test.mjs`(7)、`15_design_checks.test.mjs`(7)、`16_design_e2e.test.mjs`(9)、`17_preview_consistency.test.mjs`(4)。

修改：
- `mbp/src/validate.mjs` — 在 `validateProject` 尾部调用 `validateDesignProject`。**没有 design_meta 时 no-op**；design hard FAIL→`E_VALIDATION`，
  因此 `propose`/`commit` 不能绕过。**A2-0 canonical/revision/shard/cache/tx 语义未改。**
- docs/evidence（本目录）与 Workbench state。

**没有**：改动 viewer.js（只在构建产物追加 overlay 脚本/数据）、没有变更旧 spec、没有 provider/MCP 服务器、没有安装几何内核。

### 1.2 实现的大圆环（只 B1 1F）

1. **plan → provenance**：`designPlan(state,'A'/'B')` = 结构化计划（5 programs、5 zones、7 constraints、35 new props，39 dispositions）。
2. **compile → ops**：每方案 **172 input ops** = 39 entity.delete + 46 entity.create（1 meta/5 program/5 zone/35 prop） + 7 constraint.add + 80 relation.add。**`changed.relationsRemoved=39` 是 cascade effect，不是 input op**。
3. **propose → preview**：在隔离副本上 `applyOps` + `validateProject`；preview 有 previewDigest、scope、ops、predictedRevision。
4. **approve**：因为 39 deletes 且 >100 ops，preview.requiresApproval=true；build 调 `approve`（actor=self）——**程序审批，不是 Human**。
5. **commit**：A2 journal/atomic manifest switch/finalize 原机制；A rev=`rev_5e0453…`，B rev=`rev_177a20…`。
6. **evaluate**：20 checks。round07 初始：9 PASS/0 FAIL/4 NOT_VERIFIED/7 ASSUMPTION_BASED。**round08 逐路线重算：A 10 PASS/0 FAIL/3 NOT_VERIFIED/7 ASSUMPTION_BASED；B 11/0/2/7**；metrics 派生。
7. **rollback**：副本中 revert 当前 changeset → 精确回 base rev；审计 changeset kind=revert + reverts。
8. **preview**：用现有 viewer 生成 A/B HTML（6.4MB each）+ HUD + zone 3D 薄片 + 2D mini-map + compare.html。
9. **tests**：86 pass（原 59 + 新 27）；`buildA31s` 重跑同 base 得同 revisions/eval。

### 1.3 两套方案的实质差异

| | A · 亲子体验优先 | B · 复合经营 |
|---|---:|---:|
| experience | **45.140 m²**（房间1 西部） | **58.719 m²**（房间2 全部） |
| lightfood | 30.340 m²（房间2 西） | 30.340 m²（房间1 西） |
| retail | 28.379 m²（房间2 东） | 17.760 m²（房间1 中） |
| welcome | 13.579 m²（房间1 东） | 10.619 m²（房间1 东） |
| circulation | 28.566 m²（走廊） | 28.566 m²（走廊） |
| display 指标 | 8.4m | 9.2m |
| 条件动线（假设门） | experience 3.6 / lightfood .9 / retail .9 | experience .7 / lightfood 1.4 / retail 1.4 |
| 家具/软装估算 | 31,400–78,000 元 | 28,000–70,000 元 |

不同：功能分配、场地分配、入口次序、家具布置都不同；不是换色/换 logo。详细见 `A3_1S_DESIGN_A.md` / `A3_1S_DESIGN_B.md`。

**两方案都删除 39 个旧陈设、新增 35 件新陈设；旧陈设 39/39 逐件 `not_participating`（0 复用）**，逐件记录在
`evidence/option-{a,b}/dispositions.json`。这是设计选择，**不等于“不能复用”**。round08 逐件分类：REUSABLE 23 / NOT_REUSABLE 0 / INSUFFICIENT_DATA 16（见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F04_OLD_ASSET_REUSE.md`）；是否复用需 Human。

## 2. 关键数据/真实性核对

- 权威原规格：`交接包/维纳乐园_园区规格.json` sha `69c7f89b…7566` 未变；B1 1F: 58.719+28.566+58.719=**146.004 m²**。
- `__corr` 是走廊矩形；A2 import 已跳过；A3-1S **所有面积=geometry.width_m×depth_m**；从未读 `__corr.面积`。
- 入口 `vena.opening.0067`：1.8×2.2m 玻璃双扇门，南立面水平定位14.72 → center(-31.7771,56.417)，在 room1 内；门扇摆向数据没有。
- 内部门：只有 room `门洞` 0.9×2.05；位置是 viewer roomDoorSpec 推导 x=-38.265，N/S。**0.9<1.2 → 不满足；本轮不修门/墙。**
- 没有 wall/slab/column/beam / `结构` 数据；旧文件声明“不作为施工或下料依据”；**不是施工/合规设计**。
- 原 Vena MBP 1583 ent/1657 rel/2 assets 未改；新设计副本 1590 ent/1698 rel/7 constraints。
- 照片/DWG/视频未用；没有引入它们。缺的照片/DWG/视频/预算仍是 open（见 findings）。

## 3. 验收状态（AC-01..12，只使用允许的 5 种状态）

| AC | 状态 | 一句话 |
|---|---|---|
| AC-01 基线 | **PASS** | 旧 rev、146.004 m²、旧 JSON sha 一致 |
| AC-02 brief 完整 | **PASS** | 5 programs/5 zones/7 constraints、assumptions 显式、无静默假设 |
| AC-03 分区 | **PASS** | 100% 覆盖、无重叠/越界、未分配=0 |
| AC-04 多方案 | **NOT_VERIFIED** | 两方案实质不同/可比较 PASS；但复合标准要求各过 AC-05~07，尚未满足 |
| AC-05 几何自检 | **NOT_VERIFIED** | 边界/重叠0；门前1m依赖门扇内摆假设（ASSUMPTION_BASED） |
| AC-06 动线 ×1.2m | **NOT_VERIFIED** | 内部门位置为 viewer 假设；0.9m<1.2m；条件模型见上 |
| AC-07 容量 | **NOT_VERIFIED** | 指标 8/12/8.4或9.2/4，但目标/计数是假设未确认 |
| AC-08 数量追溯 | **PASS** | metrics formula+inputs；每个 prop ID/关系；可重算 |
| AC-09 成本口径 | **PASS** | 家具/软装 low-high、来源、未含清单、预算B未提供；没有装修总价 |
| AC-10 回滚 | **PASS** | commit/revert base 精确；stale/expired/invalid 不污染；审计正确 |
| AC-11 可复现 | **PASS** | 重跑同 revisions/eval；纯函数确定性 |
| AC-12 人工审核 | **NOT_VERIFIED** | ChatGPT/Human 未发生；仅 HARNESS_REPORTED |

**7 PASS / 5 NOT_VERIFIED / 0 FAIL / 0 BLOCKED / 0 NOT_APPLICABLE**。完整逐条说明与证据见 `A3_1S_E2E_TEST_REPORT.md`。
没有把未实施/未测标成 PASS；`verified_pass_rate=1` 只指 PASS/(PASS+FAIL)。round07 初始 9 PASS/4 NOTVER/7 AS；round08 重算 A 10/3/7、B 11/2/7。

## 4. 测试与原始输出

- `node --test mbp/test/*.test.mjs` → **86 tests / 86 pass / 0 fail**（exit 0，~14s）。
- 原来 A2-0 的 59 tests **全部通过**；新增 27：14=7,15=7,16=9,17=4。
- raw TAP：`evidence/a31s-tests-2026-12-20.tap`
- `build-result.json`：revisions/changeset/preview/approval/rollback/cost/comparison；
- `evidence/option-{a,b}/validation.json`：全部 20 check details + metrics+formulas；
- `evidence/option-{a,b}/plan.json`：结构化 intent；`dispositions.json`：39 逐件；`changeset.json`：全 172 ops；`preview.json`/`approval.json`。

验证不是只靠测试数量：真 OS 进程事务（super/persist journal etc）已由 A2 59 复用；本轮的负向 case 会实际触发 hard FAIL 并阻止
propose；propose→commit→revert 实际跑过临时副本；viewer 生成后由 Safari 打开截图。未做像素自动对比、未做现场/合规验证。

## 5. 八个必答问题

1. **AI 是否真正通过原生领域操作完成了设计？**
   **机制上是**：全部设计状态通过 `compilePlan` 的结构化 ops → MBP propose/preview/approval/commit 写入；没有 UI 点击、没有直接改 JSON。
   **但**没有调用独立 LLM 做 NL→plan（plan 由 DeepSeek Harness 亲自写作/写定）→ 不能声称“任意 LLM 端到端自动设计”。此点已列 A3-1S-F-04。
2. **哪些步骤仍需人工输入？**
   Human 需确认：brief/用途、面积容量目标（当前都是 PROPOSED）、预算 B、1.2m 是否包含内部门、是否接受 39 旧陈设全替换、
   最终接受哪种方案、ChatGPT 独立审查；`approve` 的 actor 只是 agent 记录不是 Human 审批。
3. **哪些数据不足导致无法完成？**
   真实门洞位置（只有 viewer 推导）、门扇摆向、结构/墙/柱/机电/消防/无障碍、实测尺寸、装修人工/辅材/机电单价、预算 B、照片/DWG/视频标定。
   这些导致 AC-05/06/07 不能 PASS（以及 open A3-F-02/04/05）。
4. **两套方案是否具有真实可比较性？**
   是：同 base、同规则、同算法；A/B 的 program 面积、空间归属、入口次序、零售展示指标和家具布局实质不同；
   `comparison.json`/preview compare 页可复算。但两者都未通过未验证的门/容量假设 → 还不能说“最终可交付”。
5. **确定性验证是否可靠？**
   对于实现的 2D geometry/area/overlap/entrance 投影：是，纯函数、负向测试能 FAIL、hard FAIL 会阻止提交；对动线和门位：
   **不是已验证的可靠结论**，只能 NOT_VERIFIED（0.9m门 conflict）；且 grid 0.05m 只是条件模型近似，不是精确测量。没有任何
   法规/合规声明。
6. **MBP 事务和回滚是否有效？**
   是：A/B 的 preview→approve→commit 成功，状态 revision 不同；副本中 revert 精确回 base 并产生审计 revert changeset；
   invalid design/stale/expired 均不改 HEAD；A2 59 tests 保持；原 59+新 27=86 全过。但这是概念设计副本，不是生产数据。
7. **现有 Viewer 是否足够？**
   对“B1 1F 空间 + 分区 + 陈设 + 检查 HUD + A/B 对比”的**预览**足够：直接复用旧 three.js viewer + 轻量 overlay，没重写；
   HUD 显示 9/0/4/7、zone 面积/2D mini-map、20 条 checks、差异表；Safari screenshot 已留。**不足**：没有自动化像素/浏览器回归，
   3D 对比度一般，不能把 viewer 视觉当工程验证；若要求更丰富的样式/剖面等，需要另立范围（本轮未做）。
8. **下一阶段最值得投入什么？**
   先补 **真实数据确认与门/净宽问题**（内部门位置/宽度语义、Human 确认 program/capacity/预算）；之后才做
   A3-1S 垂直切片的增强（真人可用的 planner/评审、可重用的 program 编辑、更完整 checker）；**不建议**先开 MCP/Manifold/Blender/OCCT。
   下一轮是否授权由 Human 决定；本轮未自动开启任何后续。

## 6. 未做/限制（必须读）

- **未实现/未授权**：A2-1 MCP/公开 API、A2-2 几何内核、viewer 重写、完整 structure/MEP/合规、现场测量、真实装修造价、生产数据迁移。
- 数据：旧 `__corr` 陷阱存在（未改源）；内部门位/门扇摆向无数据；合同无预算 B；照片/DWG/视频未纳入。
- 所有面积目标/容量数字为暂定假设；没有 Human 确认；不应当作真实经营容量。
- 成本：仅家具/软装估算（A 31,400–78,000，B 28,000–70,000）；旧 39 价 19,480–54,900 只是旧数据参考；无装修总价/预算判断。
- Viewer：Safari 手工截图（screen not pixel regression）；Playwright 安装没完成，无自动浏览器测试；预览页面 6.4MB×2 因内联 viewer+spec。
- 没有在线/运行时 LLM planner；“AI intent”由本 Harness 写定；不测试模型泛化/正确率。
- 原 A2-0 限制仍存在（QueryIndex、full validate、无 GC、cache 等）；本轮没有修。

## 7. 文件/证据索引

- 本文件：`交接包/docs/A3-1S_2026-12-20/A3_1S_IMPLEMENTATION_REPORT.md`
- Domain：`A3_1S_DOMAIN_MODEL.md` · Operations：`A3_1S_OPERATIONS.md` · Validation：`A3_1S_VALIDATION_RULES.md`
- 方案：`A3_1S_DESIGN_A.md` · `A3_1S_DESIGN_B.md` · `A3_1S_COST_AND_QUANTITY.md`
- E2E：`A3_1S_E2E_TEST_REPORT.md` · Open findings：`A3_1S_OPEN_FINDINGS.md` · Preflight：`A3_1S_PREFLIGHT.md`
- 预览入口：`evidence/preview/index.html`; A/B HTML & screenshot & compare。
- Raw：`evidence/build-result.json`, `comparison.json`, `a31s-tests-2026-12-20.tap`, `option-a/*`, `option-b/*`.
- Workbench：round 06（L1/L2/L3、plan/current/findings、publication SHA）。
