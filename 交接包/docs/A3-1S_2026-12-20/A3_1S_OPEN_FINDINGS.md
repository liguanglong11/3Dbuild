# A3_1S_OPEN_FINDINGS — 未决问题 / 风险 / 人工决定

> 日期：2026-12-20 · 状态：**HARNESS_REPORTED**，等待 ChatGPT 独立审查与 Human 最终决定。
> `state/findings.jsonl` 是机器可读台账；本文件是给 reviewer 的可读汇总。

## 1. 本轮新 open findings

| ID | 严重度* | 问题 | 影响 | 下一步/谁决定 |
|---|---|---|---|---|
| **A3-1S-F-01** | 高 | 原数据 room `门洞.宽_m=0.9`，而本轮约束要求入口→主要功能区净宽 ≥1.2m；内部门的**位置**只有旧 viewer `roomDoorSpec` 的推导（x=-38.265，N/S），不是实测。 | `circulation_min_width` 只能 NOT_VERIFIED；按字面 0.9<1.2 无论方案都不通过；改门/墙超出本轮。 | Human 需澄清 1.2m 是否适用于内部门；若适用，需授权实测门位/改门（不能本轮自行改） |
| **A3-1S-F-02** | 中 | Program 面积/容量目标（experience 34–60、lightfood 25–40、retail 12–30、welcome 10–25、circulation 28–29；8 工位/12 座/8m 展示/4 座）是从 A3 AC-07 的 PROPOSED 假设沿用，**未经业务确认**。 | `program_area_target.*` 与 `capacity_indicators_provisional` 全是 ASSUMPTION_BASED；不能当实际需求满足/容量结论；AC-07 NOT_VERIFIED | Human/运营确认目标；确认前所有方案只是假设下的可行解 |
| **A3-1S-F-03** | 中 | 39 件现有陈设逐件记录为 `not_participating`（0 复用）。方案全部用 35 件新陈设；这是审美/功能选择，不是对旧物实际归属/可用的断言。 | 若 Human 要“最大化复用/保留旧家具”，当前方案需重排；old 39 的 dispositions 已全有但都是“不参与”。成本也没有旧物残值/搬运。 | Human 确认是否接受“全替换”；若需复用，下一轮改 plan 并重新验证 |
| **A3-1S-F-04** | 中 | 本轮没有调用独立的 LLM planner：设计 intent 是 DeepSeek Harness 自己写定的结构化 plan；没有测自然语言→plan/错误率/模型泛化。 | “AI 原生操作路径”实现并通过工具验证；但“任意模型从 NL 自动完成设计”未验证。 | 下一轮若要 LLM planner，需独立评估（成本/错误/人工复核） |
| **A3-1S-F-05** | 低-中 | Viewer 只做了 Safari 手工 smoke（页面/HUD/mini-map 正确显示；3D 画面明亮、对比度低）；没有自动 DOM/像素回归。Playwright Chromium 下载没完成；没有安装为依赖。 | 预演数据与 evidence 一致有自动测试；真实 3D 像素级/跨浏览器行为未验证；不能把截图当工程证明。 | 下一轮要不要固定截图/浏览器测试由 Human 决定；当前不要宣称“viewer 已完成验收” |

\* severity 用本轮初步判断，原台账 `severity` 是 `unclassified`（A3 的 finding ledger 没有正式 severity 字段）；以 reviewer 为准。

## 2. 继承的 A3-F（本轮状态变化）

| ID | 本轮状态 | 证据/说明 |
|---|---|---|
| A3-F-01 `__corr` 陷阱 | **addressed**（未 closed） | 本轮所有 area 用 geometry.width×depth；`evaluateDesign` 的 `area_space_basis` 检查 attrs 一致并声明 __corr 未用；test 14/15 与 preflight。建议 reviewer 复核后 closed。旧来源未改。 |
| A3-F-03 无 zone/program/capacity 等 | **addressed**（未 closed） | B1 1F 已新增 ProgramRequirement/Zone/Constraint/Metric＋checks＋operators；48/51 其他空间的功能标注问题仍在（不做通用 data cleanup）；本切片 5 program 全部有实际 zone。 |
| A3-F-02 无结构/墙/柱等 | **open** | 本轮没有补；概念设计明确不做结构/施工/合规。 |
| A3-F-04 成本/造价缺失 | **open（部分场景化）** | 本轮补了家具/软装估算与未包含清单；仍无人工/辅材/机电/拆除/税/运输、无预算 B、不能做装修总价。 |
| A3-F-05 照片/DWG/视频缺失 | **open** | 本轮未用照片/DWG/视频；没有新增测量；preview 使用规格数据。 |
| A3-F-06 工具候选未实测 | **open** | 本轮未引入/安装任何几何内核/MCP；tool eval 仍只是 reading，不是 benchmark。 |

## 3. 本轮做的边界确认（不是 finding）

- 未改维纳旧 JSON sha `69c7…7566`；未清 469 dirty；未改生产配置。
- 未改 `mbp` 的 canonical/revision/storage 核心语义；只在 `validateProject` 尾加 design 校验（无 design 时 no-op）。
- 未启动 A2-1 MCP/Agent API、A2-2 几何、viewer 重写、IfcOpenShell/Blender/Manifold/OCCT；无新增依赖（Playwright 安装未完成）。
- 所有 86 tests pass/0 fail；其中 59 原测试回归通过，新增 27 个 (14:7 +15:7 +16:9 +17:4)。
- 两方案真实提交并可 revert；commit/revert 内容 revision 一致，输入 deterministic。

## 4. Human 必须决定（本轮结束）

1. **是否接受 A3-1S 结果**（含大量 NOT_VERIFIED/ASSUMPTION_BASED；不是全绿）。
2. **1.2m 约束是否包含内部门？** 若要，是否授权改内部门/实测其位置？否则保留 NOT_VERIFIED，不能称过。
3. **Program 面积/容量假设** 是否确认；若不确认，换目标/重算。
4. 是否接受 **39 件旧陈设全部不参与** / 35 新家具全部新增的取舍；是否要求复用旧物。
5. 是否要求开启 LLM planner 的真实端到端评估；是否接受本轮“agent-authored structured plan”的结果。
6. 是否要求固定浏览器截图/视觉回归；当前只手工 smoke、无像素级验证。
7. **下一阶段**是否授权（不能由本轮自动启动）：如授权只做“体验/轻食门洞/门宽确认”的后续；或先让 Human 审核。
8. 是否/何时将 reviewer 意见作为 finding 关闭/接受；本轮不设 CHATGPT_REVIEWED/HUMAN_ACCEPTED。

## 5. 不影响本轮事实的“失败”清单

- AC-04/05/06/07/12 = NOT_VERIFIED（复合/假设/未完成审核；不是 PASS）。
- 没有 hard FAIL；所有 hard gate 均可被负向测试触发（不绕过）。

**状态：HARNESS_REPORTED。下一阶段未授权。**
