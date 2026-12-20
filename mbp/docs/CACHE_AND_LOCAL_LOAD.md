# A2-0-2 · 状态缓存与局部加载

> 实现：`mbp/src/store.mjs`（`loadState` state cache、`loadStateFromDisk`、`getEntityFromStorage`、`stateCacheStats/clearStateCache`）；
> `mbp/src/query.mjs`（按需 QueryIndex、L0）；`mbp/src/ops.mjs`（commit 后填 cache）。
> 测试：`10_cache_consistency.test.mjs`、`09_sharded_storage.test.mjs`、`05_query_l0.test.mjs`。

## 1. 设计（简单、可证伪）

### 1.1 Revision 级 state cache

- 进程内 `Map<dir + '\0' + manifest.revision, state>`；LRU 最多 8 个 state（`CACHE_MAX=8`），不写磁盘。
- 每次 `loadState` **先** `readManifest(dir)`（读 manifest、校验 manifest schema 并重新计算 revision），然后才看 cache：
  - key 是 `manifest.revision` = 内容 hash；所以**只有同一 canonical 内容才会命中**。
  - 若另一个进程 commit，manifest.revision 改变 → 本进程 miss → 重新读全部 shards。
  - cache 命中时返回缓存数组；callers 把它当只读（`applyOps` 会 structuredClone，不修改 cached state）。
- `putStateInCache` 仅在 verify 成功的 load / commit / revert / upgrade / repartition 之后调用。
- `clearStateCache()`、`stateCacheStats()`（hits/misses/evictions/size）用于测试/Bench。

**保证**
| 要求 | 机制/证据 |
|---|---|
| cache 不是 canonical 数据源 | 仅内存；`loadStateFromDisk`、CLI `verify` 永远读磁盘；`clearStateCache` 后完全从磁盘重建 |
| 缓存失效不会造成错误 | key 内容 revision；任何新 commit 改变 manifest→miss；`10_cache_consistency` 子进程提交后父进程读到新版本 |
| revision 变化不会读旧 state | manifest 每次重新读；cache key 包含 revision |
| 多进程变更后不复用旧 cache | test 10：child commit 后父进程 loadState 得到新 revision + 新值 |
| 完整 verify 独立核实 | `loadStateFromDisk` 跳 cache；篡改 shard 后仍能抛 E_SHARD/E_PART_HASH（test 10） |
| 不能仅凭 cache 绕必要检查 | commit 仍重新读 manifest、CAS 比较、preview digest/approval 验证、最终锁内 CAS；cache 只是已通过验证的 state 复用 |

**已知边界**（不隐瞒）：在**同一 manifest revision 下**，外部进程直接篡改 shard 文件而不改 manifest 时，
本进程的 cache 命中可能暂时看不到（因为 readManifest 仍成功）。`loadStateFromDisk` / CLI `verify` 永远从盘读并会发现。
建议把 `verify` 作为审计/可疑时命令；写操作的 commit 内 `loadState` 也用 cache（性能）；如果怀疑磁盘被外部修改，先 `verify`。
A2-0 没有做文件系统 watcher 或每 shard mtime 检查（有意保持简单）。

### 1.2 局部实体读取（单个 shard）

`getEntityFromStorage(dir, id)`：
- `readManifest` → 计算 `bucket=sha256(id)[0..3] % bucketCount` → 找 descriptor 中该桶的 entry → **只读该一个 shard**
  → 验证 shard 的 part hash/count → 返回 entity。
- 实测（`vena.space.B1.0.0`，bucket 14，90 条）：**shard 41,756B + manifest 7,681B = 49,437B**；
  A1 没有这种路径；loadState 需读 733KB entity text（filed bytes 751,830B）。
- 不存在 id：返回 `{entity:null}`（若该桶不存在直接返回）；仍不读任何其他 shard。
- 这不是“`get` 不再读全部”的承诺：大的关系/类型查询仍需 QueryIndex（见下）。

### 1.3 按需 QueryIndex / L0

- `loadL0` 只读 `manifest.json` + `derived/l0.json`（2,272B pretty 4,669B；`L0` 不含实体）。
- `loadQueryIndex(dir)` 是**按需**构造（没有在启动/导入时构建）；使用 `readStateParts` 的 aggregate 校验
  （`verifyShardHashes:false`：只做 aggregate logical part hash + bucket membership + count；单 shard hash 由 full verify 检查）。
  它读 manifest + 33 shard（16 ent/16 rel/0 cons）；不读 assets / derived analysis / images。
- 实测 QueryIndex first load：**30.9ms**（A1 重测 26.1ms，**+18%**）；新进程首查询 total 41.3ms vs A1 33.9ms。
  这是分片带来的小成本；换来小改写量 91% 下降。A2-0 未做更复杂的持久化倒排索引。
- L0 warm load：median **0.108ms**，p95 0.140ms（200 次）；新进程 L0 进程内 ~1.68ms，wall ~34.3ms。
- 局部 query（B1 spaces，index 已加载）：median 0.017ms，p95 0.031ms（500 次）；id lookup 2000 次 timer≈0。

## 2. 实测（A2-0 F-Bench，2026-12-20，Apple M1 8GB，Node 20.19.5）

| 指标 | A1 重测 | A2-0 |
|---|---:|---:|
| state cache：第一次 / 第二次同进程 load | —（A1 无 cache） | miss 1 → hit 1（`state_cache` in JSON） |
| QueryIndex load | 26.073ms | **29.853ms**（33 shards, 875,553 B read） |
| first query | 0.385ms | 0.383ms |
| 新进程 首次可查询 total | 33.881ms | 41.198ms |
| L0 warm median | 0.096ms | 0.108ms |
| L0 p95 | 0.221ms | 0.140ms |
| local query p95 | 0.038ms | 0.031ms |
| 单 entity 磁盘读 | 751,830B entities part（无 local API） | **49,437B**（41,756 shard + 7,681 manifest） |
| 全量 verify (warm) | 未测 | **69.435ms** 中位 / 71.656 p95（20 次） |

**缓存收益**：在 A2-0 的 small-change 8 轮中，第 1 次后每次 propose/commit 的 `loadState` 都是 revision cache 命中
（`state_cache` 的 hit/miss 计数在 F-Bench JSON；state 的 values 仅作证据，不作为指标成绩）。
propose 中位 61.665ms（A1 111.974）≈ **−45%**；commit 中位 112.134ms（A1 190.268）≈ **−41%**。
（commit 仍会重建整个 shard descriptor 的 CPU hash；见 STORAGE_SHARDS 限制。）

## 3. “什么时候不能信 cache”

- 不在同一 `manifest.revision` 的：一定 miss。
- manifest 读失败/`computeRevision` 不匹配：`readManifest` 直接抛（不会用 cache）。
- 怀疑同 revision 下外部篡改：用 `node mbp/src/cli.mjs verify <dir>`（`loadStateFromDisk`，不用 cache）。
- `loadStateAtRevision(dir, rev, {useCache:false})` 默认不用 cache（revert 路径也不靠 cache）。

## 4. 未做/后续

- 跨进程共享缓存（KeyDB/LMDB 等）**没有**做，也不建议在 A2-0 做：每次读 manifest 已足够证明一致性。
- 持久化轻量 QueryIndex（例如 per-type/建筑倒排）未做；A2-0 的 “按需构建” = loadQueryIndex 在需要时构造，不启动即建。
- 单 entity 局部读取只对 sharded stores 做了直接 bucket 路径；A1 single 布局仍回退 full load。
- 没有 10k/100k 规模测试；没有按 shard 的 LRU 读取 cache（只有 revision state cache）。
