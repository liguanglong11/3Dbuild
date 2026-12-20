# 3D 建模项目 · 知识恢复与技术路线重建（2026-12-20）

> **这是给 ChatGPT 总体负责人的正式交接包。**
> 冻结快照：`master @ ffd5a82184fd078b310936d8dc42deb972c1de6f`
> 审计日期：2026-12-20（Asia/Shanghai）· 只读审计 + 文档整理；本轮**没有**改业务代码、没有开发新功能。
> 注：`ffd5a82` 是**审计所依据的代码快照**；本包作为追加的 docs commit 入库，不改变业务/数据/基线
>（可 `git diff ffd5a82..HEAD --stat` 核对只动了 docs 与两份文档顶部的指引）。
>
> **2026-12-20 晚追加**：公开仓库已建立 → **<https://github.com/liguanglong11/3Dbuild>**（main）。
> 仓库根 README：<https://github.com/liguanglong11/3Dbuild/blob/main/README.md> 。

## 读哪一份

| 文件 | 内容 | 先看它，如果…… |
|---|---|---|
| [`00_MASTER_CONTEXT.md`](00_MASTER_CONTEXT.md) | 项目身份、产品定位、演进史、全局结论 | 第一份 |
| [`01_PRODUCT_SPEC.md`](01_PRODUCT_SPEC.md) | 产品需求、功能地图、用户流程、AI 协作边界 | 要判产品方向 |
| [`02_CURRENT_TECHNICAL_STATE.md`](02_CURRENT_TECHNICAL_STATE.md) | 真实技术栈、模块实现状态、测试与运行证据 | 要判技术可行性 |
| [`03_TECHNICAL_ROADMAP.md`](03_TECHNICAL_ROADMAP.md) | 从最终目标反推的技术路线与选型评估（多为 PROPOSED） | 要排优先级 |
| [`04_DECISION_LOG.md`](04_DECISION_LOG.md) | 已确认 / 待确认 / 已否决 / 暂缓 / 风险 / 未解决 | 要知边界与来路 |
| [`05_DEVELOPMENT_STATUS.md`](05_DEVELOPMENT_STATUS.md) | 当前进度、完成度、遗留问题、风险 | 要看现在做到哪 |
| [`06_CHATGPT_HANDOFF.md`](06_CHATGPT_HANDOFF.md) | 给 ChatGPT 的 L1 交接报告（简版）+ 待裁决问题 | 赶时间只看这份 |
| [`90_HISTORICAL_USER_QUOTES.md`](90_HISTORICAL_USER_QUOTES.md) | 历史用户原话摘录（旧 Kimi 会话，恢复“未写入文档的规划”） | 要核“是不是用户说的” |
| [`99_EVIDENCE_INDEX.md`](99_EVIDENCE_INDEX.md) | 证据索引：每条结论的出处、命令与数值 | 要复核 |

## 证据等级（全文统一用语）

| 标签 | 含义 |
|---|---|
| **VERIFIED** | 本轮实际读过 / 跑过 / 量过（命令或文件为证） |
| **HISTORICALLY_CONFIRMED** | 有历史用户决策记录支持（用户原话、已确认的交付决定） |
| **HARNESS_REPORTED** | 过去 Agent 在文档/提交里报告，但本轮没有独立复验 |
| **PROPOSED** | 本轮新提出的建议 / 评估，**不是**已批准决策 |
| **UNKNOWN** | 没有足够信息 |

> 不要把 **PROPOSED** 当作用户已批准；不要把 **HARNESS_REPORTED** 当作本轮已复验；
> 不要把“文档里写了”直接等同于“代码里有”或“测试通过”。

## 这个包与现有文档的关系

- 现有运行手册仍是权威操作入口：[`../PROJECT.md`](../PROJECT.md)、[`../交付说明.md`](../../交付说明.md)、
  [`../../regression/README.md`](../../regression/README.md)、[`../../待办.md`](../../待办.md)。
- 本包**不重复搬运**操作手册；它负责**知识恢复、现状审计、决策清单、技术路线评估**。
- 现有文档里的数字 **已经部分过期**（例：`docs/能力总览_三期方向.md` 仍写 v43 / 26 机位 / 46 生成器；
  `交付说明.md` 仍写基线 v43、提交 47）。以本包 `02`/`05` 的数字为准（均为 2026-12-20 于 HEAD 实测）。
- 本轮只在 `../PROJECT.md`、`../交付说明.md` 顶部加了指向本包的提示，**没有重写原文档**。

## 一分钟结论

1. 这不是一个通用 3D 建模软件（不是 Blender/SketchUp 的克隆），而是一个**数据驱动的园区/建筑 3D 规格工具**：
   一份 `园区规格 JSON` 是唯一事实；`MAIBuild.html` 单文件离线把 JSON 变成可交互 3D；
   自动陈设引擎按风格包布置；还能体检、出清单造价、导出 GLB 与回归截图。
2. 仓库里共址三条线：`交接包/`（主工具 `MAIBuild` + 维纳乐园数据，主产品）、
   `新项目/`（马丁的生命岛屿：图纸→建筑构件→改造推演数据包）、
   `砚坪乐/`（YEPLO：DWG→室外规格→照片 1:1 立面还原）。
3. 当前是**内部可用的成熟原型**：205 个提交、`v56`（Linux 基线）+ `v56-mac`（macOS arm64 基线）；
   `bash regression/run_all.sh --fast` 于 2026-12-20 重跑 PASS（本轮 VERIFIED）。
4. **审计当时**未接 Project Workbench、未配置 GitHub remote；2026-12-20 晚已补建公开仓库
   <https://github.com/liguanglong11/3Dbuild> 与 Workbench（handoff/current.md）。工作区仍是脏的
   （11 个已修改 + 458 个未跟踪，来自并行/更早会话，本轮未纳入审计结论）。
5. 最大技术风险不是“渲染”，而是**数据/几何内核与工程化**：没有真正的几何内核（手写几何）、
   没有单元测试/CI、单文件 7102 行、Mac 上原 Python 建模链依赖缺失、一次 dirty worktree。
   详见 `03` 的替换建议与 `05` 的风险表。
