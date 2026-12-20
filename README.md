# 3Dbuild · 维纳乐园陈设工具链（MAIBuild）

> 一个「JSON 即真相」的园区 / 建筑 3D 规格与陈设工具。
> 单文件离线 `MAIBuild.html` 把《园区规格 JSON》秒开成可交互 3D；可编辑（写回 JSON）、自动陈设、
> 体检、出清单/造价、导出 GLB；`furnish` 引擎由规则与风格包驱动；另有 Playwright 像素 / 朝向回归。

**公开仓库**：<https://github.com/liguanglong11/3Dbuild>（默认分支 `main`）
**知识恢复包（2026-12-20）**：[`交接包/docs/项目恢复_2026-12-20/README.md`](交接包/docs/项目恢复_2026-12-20/README.md)
**下一代架构规划（2026-12-20，PROPOSED）**：[`交接包/docs/下一代架构_2026-12-20/README.md`](交接包/docs/下一代架构_2026-12-20/README.md)
**A1 试点（2026-12-20，implemented prototype）**：[`mbp/docs/A1_IMPLEMENTATION_REPORT.md`](mbp/docs/A1_IMPLEMENTATION_REPORT.md)

## 先读这些

| 入口 | 内容 |
|---|---|
| [`交接包/交付说明.md`](交接包/交付说明.md) | 一页纸：产品是什么、怎么用、数据快照、边界 |
| [`交接包/docs/PROJECT.md`](交接包/docs/PROJECT.md) | 运行手册：环境、命令、决策、坑 |
| [`交接包/docs/项目恢复_2026-12-20/06_CHATGPT_HANDOFF.md`](交接包/docs/项目恢复_2026-12-20/06_CHATGPT_HANDOFF.md) | **给 ChatGPT 的 L1 交接报告**（产品/技术/决策/路线） |
| [`交接包/docs/项目恢复_2026-12-20/00_MASTER_CONTEXT.md`](交接包/docs/项目恢复_2026-12-20/00_MASTER_CONTEXT.md) | 项目身份、完整背景、演进史 |
| [`交接包/docs/项目恢复_2026-12-20/02_CURRENT_TECHNICAL_STATE.md`](交接包/docs/项目恢复_2026-12-20/02_CURRENT_TECHNICAL_STATE.md) | 代码级真实技术状态 + 测试证据 |
| [`交接包/docs/项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md`](交接包/docs/项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md) | 技术路线与替换评估（PROPOSED） |
| [`交接包/docs/项目恢复_2026-12-20/04_DECISION_LOG.md`](交接包/docs/项目恢复_2026-12-20/04_DECISION_LOG.md) | 已确认 / 待确认 / 否决 / 暂缓 |
| [`交接包/待办.md`](交接包/待办.md) | P1–P91 迭代史与踩坑沉淀 |
| [`交接包/regression/README.md`](交接包/regression/README.md) | 回归体系 + 基线全史 |

## 仓库里有什么

```
交接包/  主产品：MAIBuild.html 渲染器（正源 viewer/viewer.js）+ furnish 引擎/规则 +
         asset_registry + tools/ + regression/ + 维纳乐园_园区规格.json（3.70 MB，1337 摆件）
新项目/  马丁的生命岛屿：图纸 → 落位 → 建筑构件（柱梁墙板）→ 改造/造价/比选数据包
砚坪乐/  YEPLO 室外：图纸 → 场地/平台/楼梯 → 渲染器规格 → 照片 1:1 立面还原
state/ · handoff/  Project Workbench 项目记忆与固定 commit 交接（见下）
```

三个子项目共用同一套五级 schema（园区→建筑→楼层→房间→摆件）与渲染器，但内容互相独立。

## 快速验证

```bash
source .venv/bin/activate          # Python venv（回归需要 Pillow）
cd 交接包
bash regression/run_all.sh --fast  # 引擎 14 层应用 → 重建 → 8 项快闸门，约 1–2 分钟
```

- 本机（macOS 27 / Apple M1）像素基线：`REG_BASELINE=mac-arm64 bash regression/run_all.sh`（26 机位 + orient 14/108）。
- Linux/SwiftShader 基线：`bash regression/run_all.sh`（默认 `baseline/`）。
- 旧的 `regression/baseline-mac/` 是 v24 时代存档，只作历史参照。

> **当前快照**：`main @ e0fe061`（审计快照 `ffd5a82` + 恢复包文档 + 合并 GitHub 初始 README）；
> 审计时 205 commits。更细的审计结论与已知问题见恢复包 02/05。

## Project Workbench

本仓库已接入 Project Workbench（DSH 插件）：
- 项目记忆：`state/project.json`、`state/plan.json`、`state/current.json`、`state/rounds/…`
- 固定 commit 的交接页：**<https://github.com/liguanglong11/3Dbuild/blob/handoff/handoff/current.md>**
- 本地入口：[`handoff/current.md`](handoff/current.md) · [`state/current.json`](state/current.json)
- 只读复核：`workbench_status` / `workbench_context` / `workbench_report`（DSH 工具）

> Workbench 写入只由 Harness 执行；本轮只建立交接与链接，未改业务代码。
