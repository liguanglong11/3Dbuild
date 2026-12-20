# A2-0 实施报告 · MBP 内核强化（2026-12-20）

> 状态：**HARNESS_REPORTED / 等待 ChatGPT 独立审查与 Human 再确认**。A2-0 是限时试点的第二阶段；**不是 A2-1/A2-2 授权，不是生产级承诺**。
> 独立 worktree：`/Users/wang/projects/maibuild-a2-0`，branch `a2-0/mbp-hardening`，base=`77157a6`（当前 main 起点）。
> 原工作区 `/Users/wang/projects/3D建模` 的 469 项 dirty 未动；旧维纳 JSON 未改。
> 前置：`mbp/docs/A2-0_PREFLIGHT.md`（preflight commit 758e97a）。

## 1. 实际做了什么（A2-0 任务全部完成）

| ID | 任务 | 结果 |
|---|---|---|
| A2-0-1 | 增量存储架构 | **hash-bucket 分片**（entities by id；relations by from；constraints by id）；16 桶；逻辑 part hash/revision 语义不变；只写改变的那一个 shard；`upgradeStorage` A1→sharded 兼容；`repartitionStorage` 分裂/合并；局部读；全量 verify；损坏检测 |
| A2-0-2 | 状态缓存与局部加载 | revision 级 state cache（仅内存、key=manifest.revision、LRU 8）；`loadStateFromDisk` 绕过；单实体仅读 manifest+1 shard；QueryIndex 按需构造；多进程失效测试 |
| A2-0-3 | 事务一致性与恢复 | F-06：preview 状态机（open/approved/consumed/cancelled/expired）+ approve/cancel 与 commit **同锁**；F-07：commit/revert 统一 journal/结果语义，post-switch 不抛异常；tx journal；stale lock 检测；kill -9 前后 / EFBIG 磁盘满 / event fail / UNRESOLVED 测试 |
| A2-0-4 | 跨语言 Canonicalization（F-05） | 冻结 **MBP-Canon 0.1**：明确 code point 排序（有意不同于 RFC 8785 UTF-16）、non-BMP、数字、转义、非法值、hash 输入；JS + Python 独立实现交叉一致；旧 A1 revision 不变 |
| A2-0-5 | Schema / Validator（F-08） | 支持关键字白名单 + 未知关键字**硬报错**；16 对正/负用例；评估 Ajv（未采用依赖）；语义校验保留 |
| A2-0-6 | 维纳真实数据回归 | 1583/1657/2；703 重复 legacy id、15 opening 歧义原样；legacy fields/source hash/pathToIdDigest 校验；新旧 revision 一致；shard 完整性、编辑/移动/关系/revert 回归 |

**未做（授权边界）**：未做 A2-1 MCP/Agent API、未做 A2-2 Manifold/Blender/OCCT、未改 viewer/陈设引擎、未迁移/覆盖生产 JSON、未清理 469 dirty、未改生产配置。**没有新 runtime 依赖**。

## 2. 关键设计结论

- **存储**：`manifest.storage = {layout:'mbp-shards/1', bucketCount, parts:{entities:[{bucket,sha256,bytes,count}], ...}}`。
  bucket=`uint32_be(sha256(utf8(key)).first4) mod bucketCount`；Vena 1583 → 16 桶。
  `manifest.parts` 仍是**逻辑整体**的 hash；**storage 不进 revisionInput**。因此：
  - 同内容→同 revision，与单 part/不同桶数都无关；
  - A1 旧 manifest 无 storage → 旧读取路径仍可读；`upgradeStorage` 改布局但 revision 不变；
  - 每个 entity 只在一个分片；跨分片 relations 仅用 ID 引用，无第二权威副本。
- **写**：commit 使用 `buildIncrementalShardedStorage` 仅重算有变更的 bucket，其它 bucket 复用旧 descriptor；只写入新 content-addressed shard。
- **读**：full verify 检查 shard hash + bucket 归属 + count + aggregate part hash + 语义；QueryIndex 快速 path 做 aggregate + bucket 归属/count，**不做**单 shard hash（full verify 做）。
- **cache**：每次必先读并验证 manifest；key=revision；另一个进程 commit 改变 revision 后必 miss；缓存只内存，`verify` 永远 `loadStateFromDisk`。
- **事务**：`runtime/tx/<id>.json` journal：prepared → committed | aborted | unresolved。
  - HEAD==target：finalize（幂等）；
  - HEAD==base：aborted（不动 HEAD，preview 可重试）；
  - 其它：UNRESOLVED（不动 HEAD，阻断新写 `E_TX_UNRESOLVED`）。
  - HEAD 切换是 commit point；切换后的 event/changeset/preview 失败**不再抛异常**，返回 `ok:true, committed:true, warnings, recoveryPending:true`，由 recover 补完。
  - lock 文件含 pid；死 pid 的 stale lock 可由下一写者清理（kill -9 后恢复需要）。
- **canonicalization**：MBP-Canon 0.1 **不是** RFC 8785；保持 A1 的 code point 键排序；详见 `CANONICALIZATION_SPEC.md`。不隐式改旧 hash；
  JCS 互通若要实现需新版本 `mbp-canon/0.2` + 迁移。
- **validator**：关键字白名单之外 → `UNSUPPORTED_SCHEMA_KEYWORD` 抛错；不在验证时静默忽略。未引入 Ajv（评估见 `VALIDATOR_SUPPORT.md`）。

## 3. 验证 / 测试

**命令**：`cd /Users/wang/projects/maibuild-a2-0 && node --test mbp/test/*.test.mjs`
→ **59 tests / 59 pass / 0 fail**（exit 0）。A1 原有 **30 tests 全部仍然通过**（03/05 的读取断言从“恰好 4 个文件”更新为 sharded read set；它们验证同一事实，不是降低标准），新增 **29 tests**。
完整 TAP：`mbp/bench/results/a2-0-tests-2026-12-20.tap`。

| 测试 | 覆盖 |
|---|---|
| 01 (6) | F-01 hash 定义/确定性 |
| 02 (7) | 既有 schema + 语义校验 |
| 03 (3) | 维纳 legacy 1583/1657/2、legacy 字段、digest、歧义未改；新增 pathToIdDigest 回归 |
| 04 (8) | 既有 ops：create/update/move/relation；非法；stale；TTL；approval；fault；revert |
| 05 (5) | L0/query，无 assets/derived 读取；sharded read set |
| 06 (1) | 跨进程同 base 提交：1 胜 + 1 `E_STALE` |
| 07 (5) | **F-05**：non-BMP、数字边界、转义、非法值；Python 独立实现（7 向量 + 200 fuzz） |
| 08 (4) | **F-08**：关键字白名单、未知关键字错误、16 对正负用例 |
| 09 (6) | sharded layout；A1 single 读；upgrade revision 不变；split/merge 16→8→32；局部读 1 shard；篡改检出 |
| 10 (4) | state cache hit/miss；子进程 commit 后父进程 miss；`loadStateFromDisk` 能检出篡改；cache 非权威 |
| 11 (8) | **F-06/F-07**：preview 状态机；并发 approve / cancel vs commit / commit vs commit；post-switch event fault；**SIGKILL after/before manifest switch** + recover |
| 12 (1) | **EFBIG（RLIMIT_FSIZE）**：真实 OS 文件大小限制下 commit 失败不切 HEAD、tx aborted、可重试 |
| 13 (1) | **UNRESOLVED**：HEAD 非 base/target 时不猜测不覆盖；以后写操作被阻断 |

**算法/安全验证（不是仅数量）**：cross-language canonical bytes & hash；non-BMP/数字 fuzz；shard bucket 归属；tamper；SIGKILL 前后；EFBIG；并发 race；idempotent recover；dead-pid stale lock；UNRESOLVED block。
**未做/不可测**：真正断电（power loss）、整盘填满（仅 RLIMIT_FSIZE EFBIG）、10k/100k 规模、多 host。

## 4. A1 → A2-0 性能（同机重测，Apple M1 8GB / macOS 27.0.0 / Node 20.19.5）

原始：`mbp/bench/results/a1-baseline-2026-12-20.json`（A1 代码重测）与 `mbp/bench/results/fbench-a2-0-2026-12-20.json`（本轮）。方法、样本 n、p50/p95 在 JSON。

| 指标 | A1 重测 | A2-0 | 变化 / 判定 |
|---|---:|---:|---|
| **小改 propose median** (8) | 111.974ms | **61.665ms** | **−44.9% / 目标 ≤70 达成** |
| **小改 commit median** (8) | 190.268ms | **112.134ms** | **−41.1% / 目标 ≤150 达成**（p95 149.268） |
| **一次小改新写/改文件字节** | 760,591 B | **65,243 B** | **−91.4% / 目标 <100KB 达成** |
| 其中 entity shard | 751,830 B（整 part） | **41,772 B（1 个 shard）** | −94.4% |
| assets 改变 / 既有对象改写 | 0 / 0 | 0 / 0 | 均为 0 |
| 修改 1 个 building 对象涉及 shard entries | — | **1 / 32** | 达到局部写 |
| 单 entity 局部读 | 751,830 B entities text（无 local API） | **49,437 B**（41,756 shard + 7,681 manifest） | 只读 manifest+1 shard |
| **QueryIndex 首次 load** | 26.073ms | **29.853ms** | **+14.5%（未改善）** |
| 新进程首可查询 total | 33.881ms | 41.198ms | +21.6%（未改善） |
| first query | 0.385ms | 0.358ms | ≈持平 |
| local query p95 | 0.038ms | 0.033ms | ≈持平 |
| L0 warm median / p95 | 0.096 / 0.221ms | 0.108 / 0.140ms | 基本持平/噪声 |
| AI 任务 payload | 3,598 B | 3,598 B | 同（任务相同） |
| 全量 verify warm | 未测 | **69.435ms**（p95 71.656） | 新测 |
| 完整 verify 在 8 次改动后 | — | 69.431ms | 与初始同量级 |
| state cache | 无 | 第一次 miss→第二次 hit | 新（见 `state_cache`） |
| SIGKILL after-switch recovery | — | **27.475ms** | 新测 |
| 并发 commit | test pass | 1 success + 1 `E_STALE` | 同 |

**未达成目标（不粉饰）**：QueryIndex load / 新进程首可查询 slightly **regressed**（16+16 分片读取 + aggregate hash 的成本）。这是 A2-0 交易：•小改写量下降 91% / propose+commit 大幅下降，但首查询目录仍较慢。未做持久化倒排索引或 query index cache。
**其它未比**：完整 verify 的 A1 基线未测；渲染首帧不在范围；没有 10k/100k。
**本轮目标状态**：preflight 列出的主要数值目标**已达成**（propose≤70、commit≤150、write<100KB、1 shard、单实体局部读、旧 revision 同值）。但“更快 QueryIndex”没有达到；不将未做的说成完成。

## 5. 维纳数据完整性与兼容（A2-0-6）

- 数据规模：**1583 entities / 1657 relations / 2 assets**；byType 与 A1 相同。
- 旧维纳 JSON sha256 `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`，**读取前后未变**（旧 JSON 未写）。
- **703 行重复 legacy prop ID（634 唯一，237 组）** 原样；MBP 的稳定路径 ID 继续使用，`legacy.legacyId` 保留；不合并/不改旧 ID。
- **15 条 opening 楼层名 `2层` vs 楼层列表 `二层`** 的未匹配保持原报告、不自动映射。
- `legacy.path`, `legacyId`, `sourceSha256`、`pathToIdDigest`（`sha256:73f3799c…4575`）在 A1 与 A2-0 导入间相同（测试 03 有值断言）。
- **旧 A1 revision**：同一内容在 sharded 与 single 布局都得到 `rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2`（完全一致）。
- A1 single-part 项目可读、可 `upgradeStorage`（revision 不变、旧 revision snapshot 仍可读）。
- 修改/移动/关系/revert 的回归通过（04 等）；shard 分片/合并后内容/revision 不变（09）。
- 数据没有因分片丢失 `legacy` 信息；canonical text 保持 867,872B（不是缩小 canonical，而是缩小写入放大）。

## 6. F-05…F-08 逐项

| Finding | 结果 | 证据 |
|---|---|---|
| **F-05** canonicalization | 解决：`CANONICALIZATION_SPEC.md`；JS + Python 独立实现一致；7 向量 + 200 fuzz；旧 revision 不变 | 07 test (5) |
| **F-06** preview 生命周期锁 | 解决：approve/cancel/commit 同锁；状态机公开；并发测试（approve x2、cancel vs commit、commit x2） | 11 tests 1-5；06 |
| **F-07** post-switch 结果 | 解决：journal + finalize；commit/revert 在 HEAD 切换后不再抛异常；recover 幂等 | 11 test 6,7,8；12；13 |
| **F-08** validator | 解决：关键字清单；未知关键字报错；正负测试；Ajv 评估未引入 | 08；`VALIDATOR_SUPPORT.md` |

**Workbench findings**：F-05..F-08 已在 `state/findings.jsonl` 登记（source = Human 转述；原始 review 文本未在 state）。review 原文没有被我伪造。是否关闭这些 finding 由 ChatGPT/Human 审查决定。

## 7. 已知限制 / 风险（必须携带）

1. **QueryIndex load 稍变慢** 26.1→29.9ms（+14.5%），首可查询 33.9→41.2ms；为分片读取成本，A2-0 未优化。
2. **commit 仍 O(n) apply/validate/aggregate hash**：112ms median 已改善，但 10 万对象时可线性增长；cache 只是复用已校验 state，不使 hash/validate 始终 O(1)。
3. **增量 descriptor** 已用于 commit（只重算变桶），但 `validateProject`仍校验全部 1583 条（27ms 左右）；A2-0 没做增量验证。
4. **shard GC 未做**；旧 revision/孤儿对象/旧单 part 都保留（安全但占空间）。
5. **QueryIndex verify** 跳过逐 shard hash（用 aggregate+bucket/count）；full verify 才做。说明见 `CACHE_AND_LOCAL_LOAD.md`。
6. **cache 同 revision 外部篡改盲区**：同 manifest revision、绕过程序直接改 shard 时，同进程 cache 可能暂时掩盖；`verify`/`loadStateFromDisk` 能检出。建议可疑时 `verify`。没有 watcher/mtime 检查。
7. **崩溃范围**：SIGKILL + RLIMIT_FSIZE(EFBIG) 实测；未做断电/整盘满；未做多 host、网络文件系统。
8. **preview 状态机**：approved 后不能再 approve；无“重新审批过期 approval”流程；identity 只是记录级（无签名认证）。A2-1 才做 Agent API/身份。
9. **UNRESOLVED 无自动解决/无 CLI 手工 resolve**；它阻断新的写操作，需要人工调查 tx 文件。这是有意保守。
10. **格式/大小**：storage 使 manifest 1,466→7,681B，总目录 3,189,976→3,202,406B（+12,430B）；换来的写入放大下降。未压缩。
11. **A1 single 到 sharded 的升级**只有手动 `upgradeStorage`，没有自动迁移全部旧 imports；默认新导入 sharded。
12. 未做 MCP/几何/视图/规则引擎扩展 — 按授权边界。

## 8. 对“是否进入下一阶段”的建议（证据化；不授权）

- **A2-0 验收建议**：从 correctness / data-integrity / transaction-safety 角度，**建议接受 A2-0**（证据齐全且无未关 finding）；但附带 §7 的明确限制。
- **Agent API/MCP（A2-1）**：现在比 A1 后更有条件，但**不建议立刻全面开始**。先决定是否接受 QueryIndex 的稍微回退（可以接受，只是加载）；若要 Agent API，需要先做真实 API 服务器/身份/budget/安全策略等（不在本授权）。
- **几何（A2-2）**：仍不建议现在启动；没有 A2-0 几何验证；Manifold/Blender 只是 A0 研究。
- **仍需 Human**：接受或拒绝 A2-0；是否授权 A2-1 与/或 A2-2；是否要求先做 QueryIndex/shard GC/增量 validate 优化。**A2-0 完成不自动授权下一阶段**。
- 本轮不允许我设置 CHATGPT_REVIEWED / HUMAN_ACCEPTED；最终只 HARNESS_REPORTED。

## 9. 文件 / 证据入口

- 报告/规范：`mbp/docs/A2-0_IMPLEMENTATION_REPORT.md`（本文件）、`A2-0_PREFLIGHT.md`、`CANONICALIZATION_SPEC.md`、`STORAGE_SHARDS.md`、`CACHE_AND_LOCAL_LOAD.md`、`TRANSACTION_RECOVERY.md`、`VALIDATOR_SUPPORT.md`；A1 的 `REVISION_HASH_SPEC.md` 仍为 hash 规范。
- 原始数据：`mbp/bench/results/fbench-a2-0-2026-12-20.json`、`a1-baseline-2026-12-20.json`、`a2-0-tests-2026-12-20.tap`、`validator-ajv-eval.txt`。
- Workbench：round `3DBUILD-20261220-04`（delivery）→ 见 `state/rounds/…` 和 `handoff/rounds/…`。固定 commit / publication 以 round 记录为准。
