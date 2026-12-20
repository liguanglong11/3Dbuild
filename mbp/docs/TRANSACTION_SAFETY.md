# MBP A1 · 最小事务安全（F-04 答复 / 实现说明）

> **A2-0 提示**：本文件是 A1 历史说明；A2-0 对 preview 生命周期、锁、journal/恢复的修订见 `TRANSACTION_RECOVERY.md`。

Status: **implemented in A1 prototype** (`mbp/src/ops.mjs`, `mbp/src/store.mjs`)；tests：`04_ops_transactions.test.mjs`、`06_concurrency.test.mjs`。
范围只是 A1 最小闭环，**不是** A2 完整 MOP/MCP 平台。没有真实身份认证（approval 是记录级绑定，不是密码学签名）。

## 1. 状态机

```
OPEN state(rev0)
  propose(ops, baseRevision=rev0) -> preview{id,digest,scope,expiresAt,requiresApproval}
        │
        ├─ cancel -> cancelled (commit 永久失败)
        ├─ after expiresAt -> expired (commit 失败)
        ├─ approve(previewId, approver) -> approval{ id, ... }
        ▼
  commit(previewId, actor, baseRevision, approvalId?)
        ├─ acquire <store>/.lock
        ├─ reload preview; check TTL/state; recheck actor & baseRevision CAS
        ├─ verify approval binding (if required)
        ├─ re-apply ops on current state in memory; validate
        ├─ write new content-addressed parts / revision snapshot / changeset
        ├─ atomic manifest.json rename (HEAD)   ← commit point
        ├─ append event; mark preview consumed
        └─ release lock
        ▼
  CONSUMED preview ONE-TIME
        │
  revert(latest changeset) -> append compensation changeset + HEAD -> older content revision (same content hash allowed)
```

## 2. F-04 每条要求 → 实现 → 证据

| F-04 要求 | 实现 | 测试 |
|---|---|---|
| **commit 文件写入原子性** | 所有对象文件先写（内容寻址；从不覆盖旧对象），manifest 用 `<file>.tmp-*` → `fsync` → `rename` → fsync dir 原子切换；`commit.lock` 目录锁序列化写者（`open(...,'wx')`，`EEXIST` 时 10ms 轮询，8s 超时 `E_LOCKED`）| `06_concurrency` 两进程同 base：恰好一个成功，另一个 `E_STALE`；`04_ops` happy path |
| **失败不污染 canonical** | 验证/几何/任何异常均发生在 manifest rename **之前**；新 part 文件是 orphan（内容寻址、不会被读取），HEAD 仍指旧 revision。tests 注入“对象写完→manifest 之前”的失败。 | `04_ops` fault test: manifest 字节不变，revision 不变，changeset 不增，实体未出现；同一 preview 重试成功 |
| **approval 绑定** | approval 字段：`projectId`, `actor`, `baseRevision`, `previewDigest`, `scope` (+ `previewId`, attacker 等)；`commit` 逐字段比较，任一不符 `E_APPROVAL_MISMATCH`；`entity.delete` / ops>100 触发 approval（`requiresApproval`）。 | `04_ops` approval test：无 approval → `E_APPROVAL_REQUIRED`；不同 actor → `E_ACTOR_MISMATCH`；拿 pD 的 approval 去 commit pOther → `E_APPROVAL_MISMATCH`；正确 approval 可提交 |
| **preview 有效期** | preview `createdAt` + `expiresAt` (默认 15 min)；`commit` 时按 `now` 检查；过期标记 `state='expired'` → `E_PREVIEW_EXPIRED`。approval 默认 30 min，过期 `E_APPROVAL_EXPIRED`。 | `04_ops` expiry test |
| **preview 取消** | `cancelPreview` → `state='cancelled'`; `commit` → `E_PREVIEW_CANCELLED` | `04_ops` lifecycle |
| **一次性消费** | 成功后 `state='consumed'` + `changeSetId`; 再次 commit → `E_PREVIEW_CONSUMED`，不重复写 | `04_ops` consumed test |
| **最终持久化阶段重新检查 revision CAS** | 在锁内 **重新** loadState 并检查 `state.manifest.revision === baseRevision`（不是只读 initially）→ 之后才应用 ops 与写；若不等于 → `E_STALE` | `04_ops` CAS preview loser；`06_concurrency` 双进程 |
| **并发写入冲突处理** | 锁 + 最终 CAS；stale 回 `E_STALE`；无并发覆盖最后写者赢 | `06_concurrency`：两进程从同 base 构造不同 preview，结果 1 success + 1 `E_STALE`；磁盘恰好一个胜者 |
| **revert 追加补偿、不篡改历史** | `revert(changeSetId)` 只允许 HEAD changeset；读其 `baseRevision` 的 snapshot；写新的 `changeset kind='revert'`、新的 `history/events` 行；`manifest.json` 指向旧内容 revision；旧 changeset 文件字节不变。revision 是内容 hash，因此恢复后 revision 与旧内容相同。 | `04_ops` revert test：业务状态恢复、原 changeset 文件字节原样、history 同时有原 commit 与 revert、二次 revert → `E_NOT_HEAD` |
| extra: **CAS after preview** | `propose` 先比较 baseRevision；`commit` 还要 `baseRevision === p.baseRevision` 且与当前 state 一致 | `04_ops` stale base / stale preview |

## 3. Preview digest 与 scope

```
scope = sorted( unique(
   ids in entity.create/update/move/delete
   + from/to in relation.add/remove
   + constraint.add id
))
previewDigest = "sha256:" + sha256(canonicalJson({projectId, baseRevision, actor, intent, ops, scope}))
```

- preview 记录保存在 `runtime/previews/<id>.json`，不参与 revision，不是 canonical truth。
- commit 会按存储内容重算 digest 并与 `previewDigest` 比较（防改 record）。
- approval 绑定的是这个 digest 与 scope（数组逐项 canon 比较）。
- 所有 A1 ops 是闭合枚举：`entity.create|update|move|delete`, `relation.add|remove`, `constraint.add|remove`。不支持的 op → `E_BAD_OP`。
- 校验全部是纯函数 `validateProject`（schema + 引用完整性 + 唯一 ID + asset 引用 + hash）。失败抛 `E_VALIDATION` / `E_SCHEMA`。

## 4. 失败语义细节

- 失败抛 `MbpError(code, message, details)`；稳定 code：
  `E_STALE`, `E_APPROVAL_REQUIRED`, `E_APPROVAL_MISMATCH`, `E_APPROVAL_EXPIRED`, `E_PREVIEW_EXPIRED`, `E_PREVIEW_CANCELLED`, `E_PREVIEW_CONSUMED`, `E_PREVIEW_NOT_FOUND`, `E_NOT_FOUND`, `E_ALREADY_EXISTS`, `E_HAS_RELATIONS`, `E_REF`, `E_SCHEMA`, `E_VALIDATION`, `E_ACTOR_MISMATCH`, `E_LOCKED`, `E_INJECTED_FAULT`（仅测试）。
- **spec 明确不保证**：OS 崩溃/断电后的强一致恢复（未做 write-ahead journal recovery）；身份认证（approval 只是 record binding）；网络并发/多用户。A2 才做。
- 已知的边界：manifest rename 成功后，写 `history/events.jsonl` 与标记 preview consumed 是后续 bookkeeping；若进程在两者之间崩溃，canonical 已提交但 events 可能缺行（changeset 文件已在此之前写好，仍是可重建的审计来源）。A1 报告把它列为限制，不把它当已完成“crash-consistent journal”。
  （为避免“已提交却向调用方报错”，A1 的 commit 在 manifest 切换后不再进行可能抛出的关键校验；这是一条最小实现取舍。）
- **不把 A1 说成生产级**：A1 是限时可行性试点。

## 5. “revert 后能恢复业务状态”

测试用例：在 base R0 创建 `test.to.revert` → commit R1 → revert(`cs1`) → HEAD = R0 内容，
实体消失，`history/events` 追加 revert 记录，原 cs1 文件和一串历史未被修改。
**revision = 内容 hash** 的后果：revert 后 HEAD revision 回到 R0 的值；**事件唯一性由 changeSetId 承担**。
这不是“重写历史”；历史只新增。

## 6. 尚未授权 / 留到 A2

- idempotency key、重试去重、完整审计索引；
- 真实 principal 鉴权、capability token、hosted 多用户；
- MCP 工具注册、权限策略服务器；
- write-ahead journal/崩溃自动恢复；
- 完整 MOP 错误码分类与高层任务工具。

见 `mbp/docs/A1_IMPLEMENTATION_REPORT.md` 的未实现范围。
