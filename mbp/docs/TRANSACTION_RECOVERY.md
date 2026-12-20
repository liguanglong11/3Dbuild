# A2-0-3 · 事务一致性与故障恢复（F-06 / F-07）

> 实现：`mbp/src/ops.mjs`（preview 状态机、锁、journal、recoverPending、`commit`/`revert`）；
> 测试：`11_transaction_recovery.test.mjs` (8)、`12_diskfull_recovery.test.mjs` (1)、`13_unresolved.test.mjs` (1)、
> 既有 `04_ops_transactions.test.mjs` (8)、`06_concurrency.test.mjs` (1)。
> 本文件是 A1 `TRANSACTION_SAFETY.md` 的 A2-0 后续；A1 文件保留为历史。

## 1. F-06：preview 状态机 + 同锁

### 1.1 状态及合法转换

```
              approve (requiresApproval && now < expiresAt)
   open ─────────────────────────────────────────────────→ approved
     │                                                        │
     │ commit (no approval needed)                            │ commit (matching approvalId)
     ▼                                                        ▼
   consumed ←─────────────────────────────────────────────────┘
   open/approved ──cancel──→ cancelled
   open/approved ──(now > expiresAt)──→ expired   (lazy, on access/commit/approve)
```

- **`approve` 只允许 state=open 且 requiresApproval=true**；否则 `E_APPROVAL_NOT_REQUIRED` / `E_PREVIEW_STATE`。
  成功后 state→approved，并写 `approvalId`（approval 对象 `{previewId,projectId,actor,baseRevision,previewDigest,scope,approver,expiresAt}`）。
- **第二次 approve** → `E_PREVIEW_STATE`（不能多份审批）。
- **cancel** 允许 open/approved → cancelled；terminal（consumed/cancelled/expired）→ `E_PREVIEW_STATE`。
- **commit**：requiresApproval 的 preview 必须是 approved 且 approvalId 与 preview.approvalId 相同并逐字段 verify；
  非 approval preview 必须 open。过期 → 标记 expired，`E_PREVIEW_EXPIRED`。
- **consumed / cancelled / expired 不可逆**。
- `approval` 仍有 30min TTL；`preview` 默认 15min。过期状态懒判定（不改 canonical state）。

**锁**：`approve` / `cancelPreview` / `commit` / `revert` 全部使用**同一** `.lock`；不是只锁 commit。
`withLock` 的锁文件含 owner pid（JSON）；若 pid 已死（`process.kill(pid,0)` → ESRCH），新写者可移除 stale lock
（`kill -9` 后必需）。这是**单机**锁，不是分布式锁。
`propose` 是只读快照+独立 preview 文件，不必锁；commit 时的最终 CAS 会解决 stale。

**测试（实际）**
- `11` test 1-2：状态机合法/非法转换、过期、取消、重复 approve。
- `11` test 3：两个子进程同时 approve 同一 preview → 恰好 1 成功 + 1 `E_PREVIEW_STATE`。
- `11` test 4（4 轮）：取消 vs commit 同时 → 每轮恰好一个胜出，state 一致（consumed 或 cancelled），失败方无 canonical 改动。
- `11` test 5：两个子进程同时 commit 同一 preview → 恰好 1 成功 + 1 `E_PREVIEW_CONSUMED`，只创建一次。
- 既有 `06_concurrency`：两个不同 preview 同 base → 1 成功 + 1 `E_STALE`（测试整轮）。
- 既有 `04` approval binding 测试仍通过（`previewId/projectId/actor/baseRevision/previewDigest/scope` 五重绑定）。

## 2. 事务 journal（WAL-like）

位置：`runtime/tx/<txId>.json`（**非 canonical**；不是 revision 的一部分；允许永远保留作审计）。
结构（commit / revert）：`{id, kind:'commit'|'revert', state:'prepared'|'committed'|'aborted'|'unresolved', at, createdAt,
baseRevision, targetRevision, changeSetId, previewId|null, changeSet, event, actor, ...}`。

### 2.1 commit 步骤

1. lock（同 preview 操作），`recoverPendingLocked(dir)`。
2. 读 preview / 状态机 / digest / actor / base revision。
3. `loadState`（revision cache 可用）；`applyOps`；candidate manifest；validateProject。
4. **写 `tx` state=prepared**（atomic file，fsync）。
5. 写新的内容寻址 shards（不覆盖旧者），写 revision snapshot。
6. **atomic 写 `manifest.json`（rename）——惟一的 commit point**。
7. finalize：写 changeset（若缺）、append event（若缺）、置 preview consumed、把 tx→committed。
8. 释放 lock，返回 success。

**边界语义**：
- 步骤 4-6 故障/异常：catch 内把 tx 标 `aborted` 然后抛出；**manifest 没变 → canonical 未变**。
- 步骤 6 之后（HEAD 已切换）：**绝不把已发生 commit 用异常报给调用方**。finalize 失败 → 返回
  `ok:true, committed:true, warnings:[...], recoveryPending:true`；随后 `recoverPending` 完成。
- 事件/changeset/preview consumed 的 finalize 都显式检查是否已存在，幂等。
- `commit` 之前 `recoverPendingLocked` 先处理以前的 tx：只在旧文档上做安全分类（见 §3）。

### 2.2 revert 步骤（同 journal，统一结果）

- 仍只允许 **HEAD 的 changeset**（`manifest.meta.lastChangeSetId===changeSetId`），仍不能 revert revert。
- 读 target 的 `revisions/<base>.json` 内容；用**当前** manifest 的 storage layout 重建 manifest（meta、lastChangeSetId 更新，
  revision 仍=target.revision；断言 computeRevision）。
- `writeTxRecord` → 写 shard/layout（内容已有，缺少才写）→ 写 revision snapshot → atomic manifest → finalize。
- 返回字段与 commit 统一：`{ok:true, committed:true, revision, changesetId, reverts, warnings, recoveryPending}`。
- **旧 changeset/旧 revision snapshots/旧 events 从不改写**（test 04/11）。

## 3. 恢复分类（`recoverPending(dir)`）

在 lock 内，对每个 state=prepared 的 tx：

| 当前 HEAD revision | 判定 | 动作 |
|---|---|---|
| `=== tx.targetRevision`（且 target != base） | 已切换成功 | `finalizeCommittedTx`：补 changeset/event/preview consumed/tx=committed；幂等。返回 `commit_recovered`（或 `still_pending`）|
| `=== tx.baseRevision` | 没切换（步骤 4-5 中故障）| **aborted**：写 tx.state='aborted'；不动 canonical；preview 还 open，可重试同一 preview |
| 其他（既非 base 也非 target）| 无法判定 | **UNRESOLVED**：写 tx.state='unresolved'，不改 HEAD、不猜不覆盖；**阻断后续写操作**（`E_TX_UNRESOLVED`）|
| manifest 读不出/损坏 | 无法判定 | UNRESOLVED，同上 |
| target === base | 歧义 | UNRESOLVED |

- 已 unresolved 的 tx 不会自动重试/改变；`recoverPending` 第二次调用不会重复动作。
- `recoverPending` 只 `finalize` 能从 journal+当前盘面证明的事；**没有自动回滚**（aborted 不是“回滚”，只是记录“未切换”并把孤儿对象留在内容寻址目录）。
- `recoverPending` 是**显式**（CLI `recover`）或下一次 commit/approve/cancel/revert 内被调用；只读 `loadState` 不修改状态。
- tx 文件本身在 `runtime` 下，**不作为 canonical truth**；改变它不影响 revision/content。

## 4. 故障注入与实测（真实 OS）

| 场景 | 方法 | 结果 |
|---|---|---|
| object 写后 → manifest 前失败 | `options.faultAfterObjectWrites=true`（A1 test） | `E_INJECTED_FAULT`，HEAD 不变，无 changeset；同 preview 重试成功 |
| **kill -9 after manifest switch** | child 进程 `commit(...,{crashAt:'afterManifestSwitch'})` → `process.kill(pid,'SIGKILL')` | 子进程 signal=SIGKILL；manifest 已是新 rev，tx prepared，event/preview 未 finalize；父进程 `recoverPending` 得 `commit_recovered`；preview consumed；重复 recover 幂等；dead-pid 锁可清。`11` test 7 + F-Bench faultRecovery (28.9ms) |
| **kill -9 before manifest switch** | child `crashAt:'beforeManifestSwitch'` | HEAD 不变，tx prepared；父 `recoverPending` → aborted；preview 仍 open 可重试成功。`11` test 8 |
| **磁盘满** | 真实 OS 限制：子进程 `ulimit -f 32` (32KiB) 写 ~42KB entity shard → EFBIG | child 收到 EFBIG（未被 mock）；HEAD 不变；tx=aborted；preview 仍 open；重试成功。`12` test。**不是整盘填满**，是 RLIMIT_FSIZE 的 OS EFBIG；已披露 |
| **HEAD 切换后事件写失败** | `options.faultFinalizeEvent:true` 跳过 event 写 | `commit` 返回 ok:true/committed:true/warnings>0/recoveryPending:true（**不抛异常**）；`recoverPending` 补 event + tx committed；revert 同样测试。`11` test 6 |
| **UNRESOLVED** | 把 HEAD 改成既非 base/target 的合法 revision | recover 标记 unresolved，不改 HEAD；之后 commit 抛 `E_TX_UNRESOLVED`。`13` |
| 并发 | 子进程 races（see §1） | 如 §1 |
| duplicate after crash | recover 只补缺，无重复 event | `11` test 6/7 检查 has event 一次；`recoverPending` 第二次无 commit_recovered |

**注意**：`kill -9` 测试在隔离的临时 store copy 上；原工作区/旧数据未动。
磁盘满只触发了 RLIMIT_FSIZE；没有真正填满卷。没有做 power-loss/断电级耐久测试。**不能宣称生产级事务保证**。

## 5. 统一的结果对象（commit & revert）

```
{ ok: true, committed: true, revision,
  changesetId, previewId?, changed?, requiresApproval?, approvalId?, scope?,
  reverts?, warnings: string[], recoveryPending: boolean }
```

- 如果 `recoveryPending=true`：**canonical 已经 committed**（manifest 已切）；warnings 指出未完成 bookkeeping；不要把它当“操作失败”。
- 失败（未提交）：抛 `MbpError` with stable code；manifest 未变。调用方不要把抛错与已提交混淆。
- 反例（A1 的 F-07）已避免：A2-0 的 post-switch finalize 异常**不会**从 commit/revert 抛出。

## 6. 已知限制 / 未做

- 没有真正的 WAL 持久 `fsync` 事务日志 + 外部恢复工具链；journal 是单个 prepared JSON（atomic write）已够本次实测。
- 没有自动处理“部分写入的 event 行”；events 是 JSONL append，若在 append 中途被硬件断电，可能需人工检查（kill 测试未断在 append 中间）。
- 没做分布式锁/多 host；锁只在单机目录。
- 无 manual resolution 命令；UNRESOLVED 阻断后需要 Human/维护者检查 tx 文件（这是有意，不自动覆盖）。
- 无 fsync of parent directory after every event append（events 是辅助日志；changeset 是 durable audit；已披露）。
- A2-1 MCP、Agent API、approval 的身份认证（签名）都不在 A2-0；approval 仍是记录级绑定。
