# A2-0 Preflight — MBP 内核强化（2026-12-20，实施前状态）

> 本文件记录 A2-0 实施前的真实状态与基线重测。其后才做 A2-0 代码（见后续 commit / A2-0 报告）。
> 本文件不修改旧数据，不把旧报告数字当成本轮实测。

## 1. 状态恢复（实测）

- 本地 workspace：`/Users/wang/projects/3D建模`，branch `master`，HEAD=`77157a6aeb5443b5178782a7306554330fcbd9f7`。
- GitHub API（2026-12-20 本轮读取）：`main=77157a6…`，`handoff=65611dc58f07b0e57c6e89abc6bba5513ec25f40`。
- A1 固定交付：`ad259af784a12f9bad1a724090c224b1a2a5a4d3`，base=`9e8ec95`，round `3DBUILD-20261220-03`，publication=|handoff 65611dc（38/38 文件验证）。
- A1 之后 `ad259af..77157a6` 的改动只有 `state/`、`handoff/`、`handoff/rounds/3DBUILD-20261220-03/**`（round 记录与发布记录）——**没有新代码/数据变更**。
- 原工作区 469 项 dirty = 469（11 M + 458 ??），**未清理、未提交**。未用 `git clean` / `git reset --hard`。
- A1 worktree（`/Users/wang/projects/maibuild-a1`，branch `a1/kernel-seed`）仍在；A2-0 使用新 worktree：**`/Users/wang/projects/maibuild-a2-0`，branch `a2-0/mbp-hardening`，base=`77157a6`**。
- Workbench 状态（实施前）：plan revision 3，current revision 7；context revision `365698e2…`。
- `state/findings.jsonl`：**0 行**；`state/reviews/` 无文件。也就是说，A1 的 ChatGPT review 原文/自动 findings 没有落盘在 state。本次把 Human 2026-12-20 指令中列出的 **F-05…F-08** 手工转记为 open findings（明确标注来源为人类转述，不伪造 ChatGPT 原文）。
- A1 验收结论：User 给出 **PASS_WITH_FINDINGS**，Human 已接受 A1；本文件不自行设置 CHATGPT_REVIEWED / HUMAN_ACCEPTED。

## 2. A1 基线重测（在 A2 worktree 的未改动 A1 代码上）

测试：`node --test mbp/test/*.test.mjs` → **30 tests / 30 pass / 0 fail**（2026-12-20，约 7.7s）。
F-Bench（先重跑再作对照）：`node mbp/bench/fbench.mjs --out /tmp/a2_0_a1_baseline.json`（原始结果已复制为 `mbp/bench/results/a1-baseline-2026-12-20.json`）。

| 项 | 用户给的 A1 基线 | 本轮实测 | 偏差 |
|---|---:|---:|---|
| entities / relations / assets | 1583 / 1657 / 2 | 1583 / 1657 / 2 | 相同 |
| 旧维纳 JSON SHA-256 | 69c7f89b…7566 | 69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566 | 相同 |
| propose median | 106.2 ms | 111.974 ms | +5.4% |
| commit median | 184.7 ms | 190.268 ms | +3.0% |
| 一次小修改新写/改文件字节 | 760,587 B | 760,591 B | +4 B |
| QueryIndex 首次加载 | 20.9 ms | 26.073 ms | +24.7% |
| AI 任务 payload | 3,598 B | 3,598 B | 相同 |

其它量（本轮）：`L0 warm p95 0.221ms`；`first query 0.385ms`；`new-process first queryable total median 33.881ms`；`local query p95 0.038ms`。主机 `Apple M1 / 8 GB / macOS 27.0.0 / Node 20.19.5`。
**偏差解释**：两次测量间没有改过 A1 代码（见 §1 diff）；差异属于单机测量噪声/冷热状态；不静默把旧数字当新测。后续 A2 对比用同一主机、同一方法并记录原始 samples。

## 3. A2-0 计划（Human 2026-12-20 正式授权，仅此范围；A2-1/A2-2 不启动）

| ID | 任务 | 依赖 | 验收主线 |
|---|---|---|---|
| A2-0-1 | 增量存储架构 | — | 方案比较→选定分片方案；单实体小改不再重写整 entities part；稳定 ID；跨分片 relations；revision 确定性；分片增删/分裂/合并；CAS/revert；局部读取；全量 verify；A1 兼容/升级 |
| A2-0-2 | 状态缓存与局部加载 | A2-0-1 | revision 级缓存；hash 验证复用；多进程失效一致性；单实体局部读取；按需索引/ L0；完整 verify 可绕过缓存独立核实 |
| A2-0-3 | 事务一致性与故障恢复 | A2-0-1 | F-06：preview 生命周期与 commit 同锁、状态机、并发 approve/cancel/commit；F-07：post-switch 结果语义；WAL/恢复分类（auto/UNRESOLVED）；kill -9 + 文件大小限制实测 |
| A2-0-4 | 跨语言 Canonicalization（F-05） | 基础 | 冻结 MBP-Canon 0.1 规范（保持 A1 语义）；non-BMP keys、数字、转义、非法值；JS+Python 两实现交叉一致；旧 A1 revision 不变 |
| A2-0-5 | Schema/Validator 可靠性（F-08） | 基础 | 支持关键字清单；未知关键字必须报错；评估成熟 JSON Schema 实现；正/负/边界测试；保留语义校验 |
| A2-0-6 | 维纳真实数据回归 | A2-0-1..5 | 1583/1657/2、703 重复 legacy id、15 未匹配 opening、legacy.path/legacyId/sourceHash/pathToIdDigest、旧 A1 revision、分片完整性、编辑/移动/关系/revert；**不修歧义** |

**不授权**（本文件不实施）：MCP/Agent API 正式接入（A2-1）；Manifold/Blender/OCCT（A2-2）；viewer 重写；生产 JSON 迁移/覆盖；469 dirty 治理；生产配置；A2-1/2 或 A3+。

## 4. 计划中的对照目标（PROPOSED，待实现后实测判定）

先不做“已完成”声明。候选验收目标（A2-0 报告会逐项标 达成/未达成/不可测）：

- 小改（单实体属性）新写**字节**：从 A1 的 760,587 B 降到 **< 100 KB**；
- 小改 commit 的 **entities part 重写**：从 751,830 B 降至 **≤ 1 个 entity shard ~≤60KB**（不得重写全量 part）；
- small-change propose/commit 较重测 A1 **明显下降**（目标：propose ≤70ms，commit ≤150ms，同一主机/方法）；
- 单实体读取：**1 个 shard + manifest**（不是 751,830 B；报告实际字节）；
- 完整 `loadStateFromDisk` 仍独立验证（不能只靠 cache）；
- 崩溃/fault 分类：base → aborted、target → committed(finalized)、其他 → UNRESOLVED；**不自动覆盖**；
- 旧 A1 revision：同 content 在新旧布局下 hash **完全一致**（`rev_5bf43b0d…`）；
- 全部 A1 回归测试仍过，新增测试覆盖 shard/cache/F-05/F-06/F-07/F-08/故障。

这些目标是 **A2-0 的起始门**，不是已达成成绩；若未达成将在报告里注明。
