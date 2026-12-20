# MBP A2-0 · MAIBuild 项目内核（A1 → A2-0 内核强化）

这是 A1 + A2-0 的原型实现：MBP Schema/Validator、维纳 legacy 只读导入、最小 Revision/Change Set/Ops、L0/Query、F-Bench；
A2-0 新增 sharded 存储、revision state cache、单实体局部读、journal/recovery、MBP-Canon 0.1、validator 关键字白名单。
**不是正式生产能力，不是 A2-1/A2-2 授权**；不修改旧 JSON、viewer、数据基线或 469 dirty 工作区。

## 快速命令（在 worktree 根目录）

```bash
node --test mbp/test/*.test.mjs
node mbp/src/cli.mjs import-legacy "交接包/维纳乐园_园区规格.json" /tmp/vena-a1.mbp --report /tmp/vena-a1-report.json
node mbp/src/cli.mjs summary /tmp/vena-a1.mbp
node mbp/src/cli.mjs query /tmp/vena-a1.mbp --type space --building B1 --limit 2 --fields id,name,ref
node mbp/bench/fbench.mjs
node mbp/bench/fbench-a2-0.mjs
node mbp/src/cli.mjs recover /tmp/vena-a1.mbp
node mbp/src/cli.mjs upgrade-storage /tmp/vena-a1.mbp
```

## 目录

| 路径 | 内容 |
|---|---|
| `schema/` | JSON Schema Draft 2020-12: manifest / entity / relation / constraint |
| `src/canonical.mjs` | 确定性 canonical JSON、partHash、revision hash |
| `src/validate.mjs` | JSON Schema 子集 + 语义验证 |
| `src/store.mjs` | 内容寻址 shards/manifest HEAD、state cache、局部读、原子写、锁、资产 blob |
| `src/ops.mjs` | propose → preview → approve → validate → commit → revert；journal/recovery；TTL/CAS |
| `src/legacy-vena.mjs` | 维纳旧 JSON 只读→MBP（含差异报告） |
| `src/query.mjs` | L0 index、summary、catalog、按 id/type/建筑-层-空间 scope 查询 |
| `src/cli.mjs` | import/summary/query/catalog/get/history/verify/recover/upgrade-storage/repartition-storage |
| `test/` | **59** 个 node:test 测试（A1 30 + A2-0 29）|
| `bench/` | F-Bench + 原始结果（`bench/results/`） |
| `docs/` | A1: REVISION_HASH_SPEC / TRANSACTION_SAFETY / A1_IMPLEMENTATION_REPORT；A2-0: A2-0_PREFLIGHT / A2-0_IMPLEMENTATION_REPORT / STORAGE_SHARDS / CACHE_AND_LOCAL_LOAD / TRANSACTION_RECOVERY / CANONICALIZATION_SPEC / VALIDATOR_SUPPORT |

## 规范入口

- Revision 定义（F-01）：[docs/REVISION_HASH_SPEC.md](docs/REVISION_HASH_SPEC.md)
- 事务安全（F-04）：[docs/TRANSACTION_SAFETY.md](docs/TRANSACTION_SAFETY.md)
- A1 报告：[docs/A1_IMPLEMENTATION_REPORT.md](docs/A1_IMPLEMENTATION_REPORT.md)
- **A2-0 报告**：[docs/A2-0_IMPLEMENTATION_REPORT.md](docs/A2-0_IMPLEMENTATION_REPORT.md) · [preflight](docs/A2-0_PREFLIGHT.md)
- A2-0 设计：[shards](docs/STORAGE_SHARDS.md) · [cache/局部读](docs/CACHE_AND_LOCAL_LOAD.md) · [事务恢复](docs/TRANSACTION_RECOVERY.md) · [canonicalization](docs/CANONICALIZATION_SPEC.md) · [validator](docs/VALIDATOR_SUPPORT.md)
- 任务映射（F-02）：`../交接包/docs/下一代架构_2026-12-20/08_ROADMAP.md` H3

## 边界备忘

- `entity.parent` 被 schema 拒绝；`relations.jsonl` 是唯一关系来源。
- `manifest.revision` 是 canonical 内容的 hash（内容身份），不是 commit id；changeSetId 才是事件 ID。
- derived（L0、缓存、preview、history）不参与 revision。
- A2-0 默认新导入为 sharded（16 桶）；A1 single-part manifest 仍可读取，`upgradeStorage` 可升级但 revision 不变。
- sharded 小改写的是 1 个 content-addressed entity shard（Vena ~41.8KB），不是整个 751,830B part。
- 未做：A2-1 MCP、A2-2 几何、viewer、生产迁移、469 dirty 治理。
