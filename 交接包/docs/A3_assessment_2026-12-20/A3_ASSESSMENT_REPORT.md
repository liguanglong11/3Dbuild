# A3_ASSESSMENT_REPORT — MAIBuild 首个端到端建筑设计场景评估

> Round `3DBUILD-20261220-05` · 类型 **assessment** · 2026-12-20
> 授权：AUTHORIZED — ASSESSMENT ONLY。**没有改 MAIBuild 产品代码，没有启动 A2-1 MCP、A2-2 几何、viewer、furnish、工程模块。**
> 前置：`A3_SCENARIO.md` / `A3_CAPABILITY_MAP.md` / `A3_TOOL_EVALUATION.md` / `A3_ROADMAP.md`；证据：`evidence/`、`A3_EVIDENCE.md`。
> 最终状态：**HARNESS_REPORTED**。未设置 CHATGPT_REVIEWED / HUMAN_ACCEPTED。

## 0. 一句话结论

**CONDITIONAL GO —— 只建议进入一个有界的 A3-1S「B1 一层 146 m² 雨林主题亲子体验 + 轻食 + 文创零售」概念设计垂直切片**；
不建议现在开全 A3、MCP 或几何内核。最先要补的不是 3D 内核，而是 **zone/program/constraint/metrics 的领域语义、确定性测量/动线检查、可回滚的陈设变更和可信数量/成本口径**。
条件见 `A3_ROADMAP.md §2` 与本文 §9。

## 1. 状态恢复（实际核验，不依赖指令摘要）

| 项 | 实查值 |
|---|---|
| GitHub main / handoff | `6ead8b8…` / `7e7e47e…`（2026-12-20 API） |
| 本地 HEAD / branch | `6ead8b8` / `master`；469 dirty 未动 |
| A2-0 固定交付 | `4ee5ff9ade69f1746e06a09ca9a3f42265369c5f`（base `77157a6`），publication `7e7e47e…`，round `3DBUILD-20261220-04`，51/51 files verified |
| Workbench snapshot（本轮开始时） | current r10、plan r5；current_phase 仍是 **A2-0**，next action = 等 ChatGPT 独立审查 A2-0 |
| A2-0 验收 | 用户本轮指令说 Human 已接受；**state/reviews 中没有新的 A2-0 ChatGPT review 文本**。本轮把 Human 确认作为决策来源记录，不算我设置 review/accepted 状态 |
| A1 / A0 | A1 round 03 已接受；F-05..F-08 在 A2-0 addressed，本轮按 Human 确认 **closed**（closure evidence 写入）；A0 为规划基线；本轮新增 A3-F-01..06 **open** |
| A2-0 测试 | 在 worktree 重跑 **59 tests / 59 pass / 0 fail**（与 A2 发布一致） |
| 旧维纳 JSON | sha256 `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`，本轮未写 |
| 旧 A1 revision | `rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2`（A2-0 仍一致） |
| A2-0 限制 | **仍存在**：全量 validate/hash、QueryIndex 首载 29.85ms vs 26.07ms、无 shard GC、同 revision 外改 cache 盲区、无断电/多 host 实测等；本轮没有“修掉”它们 |

**隔离**：本轮在 `/Users/wang/projects/maibuild-a3-assessment`（branch `a3-assessment`，base `6ead8b8`）写文档；原工作区 469 dirty、旧 JSON、生产数据未动。产品代码零 diff。

## 2. 方法、证据与边界

实查（本轮，2026-12-20）：
- 读 Workbench L1/L2/L3/plan/current/findings；读 GitHub API 的 main/handoff/commit 状态。
- 读 `交接包/维纳乐园_园区规格.json`（原规格）→ 计算面积/数量/空间/门窗；用旧 `tools/schedule.mjs`、`tools/audit.mjs` 只读跑一次到 `/tmp`（不改原文件）。
- 用当前 A2-0 CLI 重新导入到 `/tmp/vena-a3.mbp`，读 manifest/60 秒内查询 B1 一层，确认 MBP 表示与数字；`59/59` 重跑。
- 检查本机旧 v10 handoff 的 12 张 JPG、1 个 DWG、旧 `视频核对结论.md`；确认源 113.7s 视频文件本机搜索未找到。
- 工具评估来自官方主页/文档/GitHub API（2026-12-20），未安装、未跑任何第三方工具。

**未做/不足**：没有对实际园区踏勘；没有验证旧照片/旧 DWG 的坐标、日期和内容；没有真实改造规范/预算；没有跑 Blender/Manifold/OCCT/IfcOpenShell；没有实现 zone/动线等任何功能。**所有“需要实现”的验收在 §8 中明确未验证，不冒充通过。**

## 3. 八个必须回答的问题（结论）

### Q1. 首个真实建筑设计任务究竟是什么？

**B1 栋一层（146.01 m²）雨林主题亲子自然体验 + 轻食 + 文创零售概念设计**：在固定 MBP revision 上，从一份 brief 产出两套可比较、可回滚的布局方案、面积/容量/动线检查、家具软装数量与估价、预览和未决清单。**不拆改墙体、不新开窗、不做施工图/合规/精确造价。**
（完整 brief、输入/初始状态、交付、审核节点、失败边界：`A3_SCENARIO.md`。）

### Q2. 最小可行端到端能力是什么？

一条 9 步链：`read/query → brief 结构化 → zone/program 分配 → 批量陈设 MOP → 确定性几何/动线校验 → 两方案比较 → 数量/成本口径 → 预览 → 审批/提交/回滚`。
最小**具体**成果：**B1 1F、3 个必选功能、2 个方案、3 个空间、39 件既有陈设**；交付人可核对、机器可复算。任何一环靠“截图看起来不错”都不算通过。

### Q3. AI 如何直接操控专业工具？

AI 不模拟鼠标/不点 UI。它拿到有版本的项目上下文和查询结果，输出**结构化操作意图**（zone 分配、陈设移动、约束），由确定性工具计算/验证，经 MBP `propose → preview → validate → commit/revert` 产生可审计的 revision、changeSet、previewDigest、warnings；Human 在 brief、方案选择、终审三个节点介入。
**关键**：LLM 只做理解和候选；所有面积、容量、净宽、数量、价格都由工具重算。MCP/HTTP API 目前不做——先证明操作词表和领域校验器；否则只是空壳协议。

### Q4. MAIBuild 哪些能力必须自己掌握？

**必须自研**：MBP 唯一语义来源、项目/关系/单位/版本/来源；设计领域模型 `ProgramRequirement / zone / constraint / metric`；可回滚的变更/审批/比较；空间/面积/边界/重叠/净宽/可达性检查；数量和口径；方案与审计记录；来源和不确定性表达。
不重复造：**几何内核（B-Rep/布尔）、渲染器、LLM/图像模型、IFC 标准实现、CAD 格式解析**。

### Q5. 哪些能力应该调用外部工具？

- **已有 viewer（three.js）** 做交互查看/固定机位预览——保留、不重写、不做业务状态中心。
- 未来出现真实几何需求才比较 **Manifold**（mesh 布尔，快、小、Apache-2.0）与 **OCCT**（精确 B-Rep，LGPL），当前 **都不选**。
- 未来要 IFC/图纸：**IfcOpenShell**（LGPL-3.0）或 Bonsai（Blender）做外部适配；IFC 不能变内部 truth；本轮不用。
- Blender：仅候选离线渲染/复杂几何 worker；GPL-3.0 合规需专业审查，不当底层产品逻辑。
- CAD：旧 v10 的 DWG 未注册、未验证；未来用 ezdxf（DXF, MIT）或 LibreDWG/ODA，但先解决坐标/单位/ID/provenance；首场景不用。
- VLM/LLM/图片：只做理解/候选；不能做测量真值。

### Q6. 当前技术路线中哪些选择需要推翻或调整？

**保留**：MBP 为唯一事实；MOP 变更/审批/回滚；three.js 只做 view；不把外部数据格式/Blender 当底层；A2-0 已接受语义不变。
**要调整的排序**：
1. **A2-1 MCP 不能先上**。领域操作（zone/program/约束/校验）还没有语义，先做 A3-1S vertical slice；API/MCP 后置。
2. **A2-2 几何内核不是下一件事**。B1 1F 概念设计不改墙/洞；不要因候选清单就启动 Manifold/OCCT/Blender spike。
3. **不要直接用旧 `furnish`/`schedule` 的规则当“验收真值”**：旧规则可复用，但要适配 MBP 字段/版本；`__corr` 说明旧数据有坑。旧 schedule 等结果要重新从新 revision 算。
4. **不能把“专业设计闭环”理解为“生成效果图”**：没有合规、工程、价格分层就不叫专业闭环。
5. **A0 的“Manifold 首选”有条件**：仅当有真实几何需求/授权时成立，不是全局既定事实。
6. **不能把 6–12 周 A3 全范围当已批准**：CONDITIONAL GO 只到 A3-1S。

### Q7. 下一轮最值得投入的工作是什么？

**A3-1S：B1 1F 场景的垂直切片**（建议 1–2 周 timebox，实际由 Human 定）。如果 Human 只批准一件：**做 `ProgramRequirement/zone/constraint/metrics` 语义 + 可解释的几何/动线检查 + 2 方案/回滚，先不要做 MCP 或几何内核。**
优先级：P0 领域语义+检查+批量陈设；P1 适配旧 furnish_rules 的 B1 所需部分/固定 preview；P2（暂缓）MCP、几何、IFC、观众重写、施工图。
详见 `A3_ROADMAP.md §3–5`。

### Q8. 下一轮的实施边界、风险和验收条件是什么？

- **边界**：仅 B1 1F 概念设计；不动结构/外墙/窗；不做施工图/合规/精确造价；不涉 A2-1/A2-2；只在隔离副本；不触碰 469 dirty/旧 JSON/生产。
- **风险**：`__corr` 面积误用（高危）、照片推定数据当施工真值、无结构/机电/法规资料、成本只有家具库、旧规则/旧 JSON 与 MBP 漂移、假设变事实、动线检查被误称法规合规、范围蔓延、GPL/LGPL。
- **验收**：AC-01..12；只有 AC-01 本轮已实查，AC-10 由 A2-0 已有测试间接支持；其余待 A3-1S 做后逐条 pass/fail/unknown。Exit gate 见 `A3_ROADMAP §7`。不满足时停止/不扩大。
- 条件前置（8条）见 `A3_ROADMAP §2`。

## 4. 关键发现（证据化）

| # | 发现 | 证据/影响 |
|---|---|---|
| K-01 | B1 1F：2×58.72 m² 房间 + 28.57 m² 走廊 = **146.01 m²**；39 件全是引擎陈设；南立面 1 个 1.8×2.2m 玻璃双扇门 | `evidence/b1_baseline_facts.json`，`05-造价汇总.csv`，原规格 |
| K-02 | **`__corr.面积` 是走廊矩形，不是各房间面积**；B1 1F 所有空间都写 28.566 | `furnish_engine.mjs:1297`；旧 schedule 用 width×depth；如果 AI 直接读 `__corr` 会错 2 倍 |
| K-03 | 当前 MBP domain 没有 `zone/program/capacity`；`constraint` 空、无领域求值器；Vena 48/51 空间无 `功能` | `state`/MBP import 实查；`A3_CAPABILITY_MAP` |
| K-04 | Vena MBP `wall/slab/column/beam` 实体数 0；原规格没有 `结构` 字段 | 禁止把拆墙/承重/新开窗方案交给本数据评估 |
| K-05 | 现陈设价 19,480–54,900 元只是 `asset_registry` 对旧摆件的 low-high；**无装修人工/辅材/机电/拆除单价** | `evidence/b1_audit_cost.json`；不能报施工/装修总价 |
| K-06 | B1 1F 旧 audit 5 条低（2 条走道只剩 0.02m、2 条邻接重叠、1 条窗墙比 9%）；全园 92 条低、0 高/中 | `/tmp` 本轮 audit；是启发式，不是法规合规 |
| K-07 | 旧 v10 目录有 12 JPG、1 个 36KB DWG；**不在 Git repo/未入 MBP**；113.7s 视频源文件本机未找到；旧说明也把照片当“推理参考”而不是测量真值 | `旧 v10 先读我`、`视频核对结论.md`；现 MBP `assets` 只有 2 个裸 blob，无 name/mediaType |
| K-08 | 旧规格明确 `照片推定第九版…不作为施工或下料依据`；源数据是 CAD 总平面+用户确认+照片推定 | `文件说明`；所以严格区分概念设计 vs 施工/合规 |
| K-09 | A2-0 59 tests pass/59；性能与 A2 已发布一致；A2 的已知限制仍未解决 | `evidence/a3_baseline_tests.tap`, A2 reports |
| K-10 | 旧 A0 的 Manifold/Blender 等只是候选，不是已测结论；本轮只有官方文档验证，无实测 | `A3_TOOL_EVALUATION`；不得写成“测试通过” |

## 5. 主要风险 / 未解决问题

> Workbench `state/findings.jsonl`：F-05..F-08 已按 Human 确认关闭；**新增 A3-F-01..06 共 6 条 open**（数据/语义/成本/媒体/候选工具）。原文见该 ledger。

1. **数据精度风险**：照片推定 + 未实测；不能做施工图、结构、合规、预算承诺。
2. **语义误用风险**：`__corr.面积` 陷阱；`功能` 多数缺失；`门洞`只是 room 字段，无清楚的几何/关系。
3. **能力缺口**：zone/program/约束/动线/容量/比较/重算无现成实现；只做 assessment 不补代码。
4. **成本可信度**：只有家具/软装价，无施工工程量清单/人工/辅材/设备/税费；B 未知。
5. **多模态输入未验证**：照片/DWG/视频未纳入仓库、未标定、无 ID/坐标绑定；不能用于测量或验收。
6. **视觉替代正确性**：任何 viewer 预览/图片/风格评价都不能证明几何/工程正确。
7. **范围/授权风险**：A3 只允许 assessment；推荐的条件必须获批才能开发。
8. **既有 A2 风险继续存在**：QueryIndex 首载回退、全量校验、无 GC、cache 外改盲区、无极端断电/多 host。
9. **许可证风险**：Blender GPL；OCCT/IfcOpenShell LGPL；本轮不引入；未来需法务/许可评审。
10. **实际商业/运营目标未确认**：品牌、预算、营业人数、目标容量都是假设；必须由 Human 确认。

## 6. 本轮 vs 上一轮（没有做的事）

- 没有修改文件除了 docs/state；没有产品代码 diff；`git diff 6ead8b8 -- mbp` 为空（发布前检查）。
- 没有执行 A2-1 Agent API/MCP；没有 A2-2 geometry；没有 viewer 重写；没有依赖安装。
- 没有修改维纳 JSON、未清理 469 dirty、未迁生产数据。
- 没有把任何未实现验收写成通过。

## 7. 这份评估的边界（自我限制）

- 场景选择是建议，不是 Human 已批准的设计任务；没有经过业主访谈。
- 旧数据/照片的可用性只做了文件名/文档级核实，未做图像内容或测量认证。
- 工具评估只读官方/仓库资料，未安装、未性能实测；许可证摘要不构成法律意见。
- `A3_SCENARIO.md` 中的容量阈值/风格/brief 全是 PROPOSED；B 预算数未给。
- AC-02、03–09、11–12 需在获授权的 A3-1S 中实施和测量；本轮未通过它们。

## 8. 明确建议（给 ChatGPT/Human）

**建议：CONDITIONAL GO。**

- 建议 Human 考虑批准 **A3-1S（只 B1 1F 垂直切片）**，并接受 `A3_ROADMAP §2` 的 8 项前置条件。
- **不**建议启动：A2-1 MCP/Agent API、A2-2 Manifold/OCCT/Blender/IfcOpenShell、viewer 重写、生产迁移、469 dirty 治理、全阶段 A3 扩张。
- 若 Human 不接受前置条件/场景/brief → 不要进入实现，停在 Assessment；**NO-GO for implementation**（不等于否定评估本身）。
- 决策清单：`A3_ROADMAP §8`。

## 9. 文档/证据索引

- 场景：`A3_SCENARIO.md`
- 能力图：`A3_CAPABILITY_MAP.md`
- 工具评估：`A3_TOOL_EVALUATION.md`
- 路线：`A3_ROADMAP.md`
- 证据：`A3_EVIDENCE.md`、`evidence/b1_baseline_facts.json`、`evidence/b1_audit_cost.json`、`evidence/a3_baseline_tests.tap`
- A2-0 报告：`mbp/docs/A2-0_IMPLEMENTATION_REPORT.md`
- 原始旧规格：`交接包/维纳乐园_园区规格.json`（只读；sha `69c7…7566`）
