# MBP A1 · MAIBuild 项目内核种子（A1 限时试点）

这是 A1 的原型实现：MBP Schema/Validator、维纳 legacy 只读导入、最小 Revision/Change Set/Ops、L0/Query、F-Bench。
**不是正式生产能力，不是 A2 授权**；不修改旧 JSON、viewer、数据基线或 469 dirty 工作区。

## 快速命令（在 worktree 根目录）

```bash
node --test mbp/test/*.test.mjs
node mbp/src/cli.mjs import-legacy "交接包/维纳乐园_园区规格.json" /tmp/vena-a1.mbp --report /tmp/vena-a1-report.json
node mbp/src/cli.mjs summary /tmp/vena-a1.mbp
node mbp/src/cli.mjs query /tmp/vena-a1.mbp --type space --building B1 --limit 2 --fields id,name,ref
node mbp/bench/fbench.mjs
```

## 目录

| 路径 | 内容 |
|---|---|
| `schema/` | JSON Schema Draft 2020-12: manifest / entity / relation / constraint |
| `src/canonical.mjs` | 确定性 canonical JSON、partHash、revision hash |
| `src/validate.mjs` | JSON Schema 子集 + 语义验证 |
| `src/store.mjs` | 内容寻址 parts、manifest HEAD、history、原子写、锁、资产 blob |
| `src/ops.mjs` | propose → preview → validate → commit → revert；approval/TTL/CAS |
| `src/legacy-vena.mjs` | 维纳旧 JSON 只读→MBP（含差异报告） |
| `src/query.mjs` | L0 index、summary、catalog、按 id/type/建筑-层-空间 scope 查询 |
| `src/cli.mjs` | import/summary/query/catalog/get/history/verify |
| `test/` | 30 个 node:test 测试 |
| `bench/` | F-Bench + 原始结果（`bench/results/`） |
| `docs/` | `REVISION_HASH_SPEC.md`（F-01）、`TRANSACTION_SAFETY.md`（F-04）、`A1_IMPLEMENTATION_REPORT.md` |

## 规范入口

- Revision 定义（F-01）：[docs/REVISION_HASH_SPEC.md](docs/REVISION_HASH_SPEC.md)
- 事务安全（F-04）：[docs/TRANSACTION_SAFETY.md](docs/TRANSACTION_SAFETY.md)
- A1 报告（范围/证据/限制/A2 建议）：[docs/A1_IMPLEMENTATION_REPORT.md](docs/A1_IMPLEMENTATION_REPORT.md)
- 任务映射（F-02）：`../交接包/docs/下一代架构_2026-12-20/08_ROADMAP.md` H3

## 边界备忘

- `entity.parent` 被 schema 拒绝；`relations.jsonl` 是唯一关系来源。
- `manifest.revision` 是 canonical 内容的 hash（内容身份），不是 commit id；changeSetId 才是事件 ID。
- derived（L0、缓存、preview、history）不参与 revision。
- A1 的 canonical `entities` part 是整个数组；小改会新写 ~752KB 的 part（这是已知限制，A2 前要 shard）。
