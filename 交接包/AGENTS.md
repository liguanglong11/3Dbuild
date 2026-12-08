# 交接包 · 工作约定（项目级）

> 全局约定见 `~/.dsh/AGENTS.md`；本文件只放本项目额外要求。接手先读 `docs/PROJECT.md`。

## 铁律（不可动摇）

1. 单文件离线交付：渲染器产物 `MAIBuild.html` 双击即开，零联网、零 AI 依赖。
2. **JSON 是唯一事实**：渲染器只在 UI 里写回数据，不从几何反推数据。
3. 确定性：禁止随机数（需要随机感时用固定种子 mulberry32，同数据必得同结果）。
4. 回归基线不可"顺手更新"：改视觉 → 全量重采 → 终验通过 → 才记新版本号。

## 五步落地检查表（新数据字段必须走完）

> 起因：柱/梁/墙 数据早在 `新项目/out/构件清单_柱墙校正.json` 产出，但没进规格、渲染器不画、
> 清单不出量，**回归全绿、无任何报错**，靠人想起来才发现。见 `docs/数据落地缺口_2026-12-07.md`。

| 步 | 产出物 | 验证方式 |
|---|---|---|
| ① 数据产出 | 图纸/模型 → `新项目/out/*.json` | 计数与来源对得上 |
| ② schema 定义 | `交接包/docs/规格字段_*.md` + 规格 JSON 里真有字段 | `node tools/spec_coverage.mjs <规格>` 能识别 |
| ③ 渲染器消费 | `viewer/viewer.js` 读该字段 | 场景里能看到 / 有断言计数 |
| ④ 清单或 UI 呈现 | `tools/schedule.mjs` / 面板 | 导出 CSV 里有该行 |
| ⑤ 回归固化 | 基线 + 快闸门 | `bash regression/run_all.sh --fast` PASS |

**任一步没做，就不算完成。** 只能停在 ② 的字段必须登记进 `docs/coverage_allowlist.json`（写原因 + 复核日期）。

## 提交前自检

```bash
cd 交接包
node tools/spec_coverage.mjs 维纳乐园_园区规格.json --strict   # 未登记缺口必须为 0
bash regression/run_all.sh --fast                              # 五道闸门 + 落地检查
git status --short                                              # 确认没混入并行会话的改动
```

## 并行会话与提交纪律（强制）

同一工作区可能有多条线同时改 `viewer/viewer.js`、`projects.json`、`maicut/web/`。
已发生过 3 次「别人的改动被 `git add` 顺手带走，commit message 里看不到」——功能没丢，但历史失真，
出问题时无法定位是哪次改动引入的。因此：

### 1. 只 add 自己改的文件

```bash
git status --short          # 逐个看，分不清归属的先问
git diff --stat <file>      # 确认改动内容确实是自己写的
git add 交接包/viewer/viewer.js 交接包/regression/xxx.mjs   # 明确路径
```

**禁止**：`git add -A`、`git add .`、`git commit -a`、`git add 交接包/`。

### 2. 发现混入怎么办

- 不是自己的改动**不要**提交，留在工作区（对方会提）
- 如果自己的改动被对方扫走了：不要回滚，在**本次提交信息里注明**
  「viewer 部分被并行提交 `<hash>` 扫入」，保证历史可追溯

### 3. 提交信息写清边界

一句话说明这次只包含哪些文件/子系统；动了跨文件契约（schema、构建、部署）必须点名。

### 4. 部署只走一个入口

```bash
bash tools/deploy_web.sh    # 自带公版角色断言 + 落盘复核
```

**禁止**手工 `cp 任意构建 maicut/web/MAIBuild.html`——会把公版换成项目版（已发生多次）。

### 5. 提交前必跑

```bash
bash regression/run_all.sh --fast   # 七道闸门（含规格落地 strict、残缺规格冒烟）
```
