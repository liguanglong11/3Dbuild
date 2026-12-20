# A2-0-1 · 增量存储架构（MBP shards / mbp-shards/1）

> 实现：`mbp/src/store.mjs` 的 `buildShardedStorage` / `writeStateLayout` / `readStateParts` / `getEntityFromStorage`；
> 迁移/维护：`mbp/src/ops.mjs` 的 `upgradeStorage`、`repartitionStorage`；测试 `09_sharded_storage.test.mjs`。
> **结论：采用按稳定 ID 的 SHA-256 hash-bucket 分片；单一逻辑 part hash/revision 语义保持不变。**

## 1. 问题与约束（A1 基线）

A1 的 canonical part 是「整个实体数组的内容寻址 JSONL」：
- 任何单个 entity 修改都产出新 `objects/entities/<hash>.jsonl` **751,830 B**；
- 文件总量 760,587 B/小改（A1 F-Bench）；
- 虽然旧对象和 assets 未被改写，但**写放大接近全量**——不是真正的增量。

硬约束：稳定 entity ID；跨分片 relations；revision 必须确定；支持分片增/删/移动/分裂/合并；
CAS/并发；历史/revert 可读；局部读取；全量 verify；**A1 旧单 part 项目只读兼容 / 可验证升级**；
不得为了体积丢 legacy/provenance。

## 2. 方案比较

以下数字用当前 Vena（1583 entities / 751,830B entities text）在本机推导/实测：

| 方案 | 单对象小改写量 | 局部读 | 优点 | 问题 / 为什么没选 |
|---|---:|---|---|---|
| A1：1 个全量 part | ~752KB | 无（读全部） | 简单 | 已知问题；受约束禁止 |
| 按 building / level 子树 | 最大 A 楼 **~192KB**（433 对象），无 building 的根组 ~193KB | 一栋一个 shard | 语义自然；按楼局部读 | 极不均匀；新建/移动树需重分片；对 1 个 building 小改也 192KB；分区规则会随层级改动而变 |
| per-entity 文件 | ~1 个 entity (<2KB) | 1 文件 | 写最小 | 1583 个小文件 open/stat 太多；索引/打包/大量 file handle；merge 序列化成本；对 F-Bench 不利 |
| append-only op log / delta | 很小 | 需 replay | 写小 | 读取/验证要 replay；revision 计算仍需全内容；崩溃恢复/snapshot 复杂；A1 兼容需要新路径；超出 A2-0 风险预算 |
| **hash-bucket 分片（选择）** | **1 个 shard（实测 41,772B / 本次 16桶）** | 按 id hash 直接定位 | 负载均匀；identity 稳定；不动其它桶；实现可验证 | 读取 QueryIndex 要读全部 bucket（33 文件），首次 load 26→31ms 略慢；跨桶扫描无“建筑局部索引” |
| 混合：building + hash 子分片 | 可 <60KB | building→子桶 | 可能后续最优 | 维护/迁移更复杂，A2-0 不选；保留为 A2 以后优化 |

**最终选型**：实体按稳定 `id` 的 hash 分桶；关系按 `from` 分桶；约束按 `id` 分桶。
**不按 building/level 分**，因为（a）分布不均、（b）实体移动/层级调整会触发重新分配、（c）hash bucket 不改 ID 即可稳定移动。

## 3. 物理格式

`manifest.storage`（**不进 revision input**；只是 physical layout）：

```jsonc
{
  "layout": "mbp-shards/1",
  "bucketCount": 16,
  "parts": {
    "entities": [
      { "bucket": 0, "sha256": "sha256:…", "bytes": 47373, "count": 105 }, …
    ],
    "relations": [ { "bucket": 0, "sha256": "sha256:…", "bytes": …, "count": … }, … ],
    "constraints": []
  }
}
```

- `bucket = uint32_be(sha256(utf8(key)).slice(0,4)) mod bucketCount`；entity key=`id`；relation key=`from`；constraint key=`id`。
- `bucketCount = chooseBucketCount(n)`: 目标 ~128 records/shard，4..64 的 2 的幂；Vena 1583 → **16**。
  入口 `chooseBucketCount(1583)=16`（测试断言）。
- 每个 shard 文件 = 该桶 records 的 canonical JSONL（sort 后）；路径 content-addressed：
  `objects/<kind>/<sha256(partHash(records))>.jsonl`。**不是按 bucket 命名的可变文件**——相同内容可复用，旧内容永不覆写。
- `manifest.parts` 仍是**逻辑整体**的 `sha256:` hash（和 A1 一样：排序后的完整数组 canonicalJson 的 sha256）。
  `manifest.revision = computeRevision(manifest)`（**不含 storage**）。
- manifest 里每个 shard entry 是自我描述：bucket、内容 hash、bytes、count。

**权威来源**：逻辑规范状态 = 对 manifest.parts 指定内容的全量逻辑数组。物理上每个 entity 恰好属于一个 bucket；
读取端会验证「bucket 归属 + count + shard hash + aggregate part hash」，因此不存在同一对象在多个分片的不同权威副本。
`storage` 是布局元数据，不是第二个语义事实源。

## 4. 读写与完整性

- **写**：`buildShardedStorage(parts, N)` 纯计算 descriptor + groups；`writeStateLayout` 只对不存在的 content-addressed shard 调用 `atomicWriteFile`；
  已存在时检查文件 byte size（完整 hash 校验由 verify / load 负责）。未改变的 bucket 可复用旧文件（同 hash）。
- **读**：`readStateParts(dir, manifest, {verify})`：
  - 无 `storage` → 走 A1 single-part 路径（**旧 A1 包只读兼容**）。
  - 有 `storage` → 读所有 shard；验证每个 shard 的内容 hash、字节数、count、record 的 bucket 归属；合并 → 全局排序 → 验证 aggregate logical part hash；然后 revision 验证。
  - `verifyShardHashes:false` 仅供 `loadQueryIndex` 的**快速 aggregate 验证**（性能原因）；full verify 默认 true。
- **全量 verify**：`loadStateFromDisk`（无 cache）→ 上述所有检查 + 语义 validateProject；见 F-Bench (`full_verify_warm` ~72ms)。
- **局部读**：`getEntityFromStorage(dir, id)` 仅读 manifest + 该 id 所在 bucket shard；实测 49,437B（41,756B shard + 7,681B manifest）而不是 751,830B。
- **损坏**：篡改 shard（同 manifest）使 `loadStateFromDisk` 抛 `E_SHARD` / `E_PART_HASH`（test 09）。

## 5. 移动 / 增删 / 合并

- **新增 entity**：按其 id hash 落入 fixed bucket；无全局 rebalance。
- **删除 entity**：其 bucket 的 records 少一条；若为空 shard，该 bucket 在 descriptor 中消失。其它桶不动。
- **层级移动（改变 parent/space）**：id 不变 → **bucket 不变**。只更新该 entity + relations（relations 按 from 分桶）。这正是选 hash bucket 而非子树分片的原因。
- **分裂/合并（repartition）**：`repartitionStorage(dir, {bucketCount})` 维护操作：从完整 parts 重新分组写出新 shards，
  新 `storage` 写入 manifest；**revision 不变、content 不变**；`appendEvent(kind:'storage_repartition')`。
  test 09 实测 16→8→32 均保持 `rev_5bf…`；旧 shards / 旧 revision snapshots 保留（不 GC）。
- **历史/revert**：旧 `revisions/<rev>.json` 保存当时 manifest（含其 storage descriptor）。`loadStateAtRevision` 按该 snapshot 读旧布局；
  即使后来 repartition/upgrade，也能读所有历史版本。`revert` 用 target 数组 + **当前 layout** 生成新 manifest（见 TRANSACTION_RECOVERY）。

## 6. A1 兼容与升级

1. **不改 A1 文件格式语义**；`loadState` 支持无 `storage` 的 manifest（旧 single part 读取路径保留）。
2. **`upgradeStorage(dir,{bucketCount})`**（已实现，带锁）：
   - 读旧 single state → `buildShardedStorage` → 写 sharded 文件；
   - 在原 manifest 上加 `storage` + `meta.storageUpgradedAt`/`canonicalization`（meta 不进 revision）；
   - **revision 不变**（assert `computeRevision(manifest)===old revision`）；旧 single-part 文件/旧 revision snapshot 不删，仍可读；
   - append `storage_migration` event；幂等（已 sharded 返回 alreadySharded）。
3. **新导入默认 sharded**（`createProjectDir` default `storageLayout:'sharded'`；选项可回 `single` 用于 A1 兼容 fixtures）。
4. 旧 A1 revision 的真实证明：A2-0 导入 Vena → `rev_5bf43b0d…`（与 A1 完全一致）；旧 single fixture 经 upgrade → 同 revision（test 09）。
5. `formatVersion` 仍 `0.1`；**storage 布局不是 content version**；`meta.canonicalization='mbp-canon/0.1'`。
   manifest schema 增加可选的 `storage` 对象（validate 里有 shape 检查）。

## 7. 实测（A2-0 F-Bench，2026-12-20，同一主机/数据）

| 指标 | A1（重测） | A2-0 |
|---|---:|---:|
| 一次小改新写/改文件 | 760,591 B（entities 新 part 751,830B） | **65,243 B**（新增 entity shard **41,772 B**；其余为 manifest 7.7KB/rev/事件/tx/preview） |
| 是否重写旧对象 | no | no（assets 改变 0；既有 objects 文件改写 0） |
| entity shard 最大 | —（一个 751,830B part） | **55,553 B** |
| 改一个 building 对象涉及 storage shard entries | — | **1 / 32**（16 entity + 16 relation） |
| 总 assets | 2,314,264 B | 2,314,264 B（未变） |
| canonical text | 867,872 B | 867,872 B（未变；legacy 信息保留） |
| MBP 目录合计 | 3,189,976 B | 3,202,406 B（+12,430B manifest/storage descriptor 等） |
| revision | rev_5bf43b0d… | 同左（unchanged） |

**限制/未做**：
- 写路径仍 O(n) 建 descriptor（`buildShardedStorage` 全桶计算 partHash）→ 虽只写 1 个 shard，CPU 仍做全量 hash（约 34ms）。以后可增量更新 descriptor（A2 后续）。
- 没有 shard GC（旧 revision 引用旧 shard；安全但不省磁盘）。显式 cleanup 不在 A2-0。
- shard 粒度 16 是项目创建时选定的；小项目可能 4 桶；桶数修改需 repartition，不是普通 op。
- QueryIndex 读全部 33 个 shard（首载 30.9ms vs A1 26.1ms，略慢）；没有按 building 的持久化索引。
- 只针对当前 Vena + 合成测试；没有 10k/100k 规模的大规模 shard 压测（A2-0 范围外）。
- 没有支持并发重分片/多进程同时 repartition（只有 commit 锁串行）。
