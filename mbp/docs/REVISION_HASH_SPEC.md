# MBP A1 · Revision Hash Specification（F-01 修复 / 规范性）

> **A2-0（2026-12-20）补充**：A2-0 的 hash 输入不变；`manifest.storage`（sharded layout）**不进** revisionInput。
> 内容 hash / 同内容同 revision / 旧 A1 revision 均保持不变；canonical JSON 的正式跨语言说明见 `CANONICALIZATION_SPEC.md`。

Status: **implemented in A1 prototype** (`mbp/src/canonical.mjs`) — tests: `mbp/test/01_canonical_revision.test.mjs`。
本文件是 A0 评审 F-01 的答复；与 `mbp/schema/*.schema.json`、`mbp/src/validate.mjs` 互相校验。

## 1. 结论（先读）

1. **revision 是 canonical 内容的纯函数**，不是提交事件 ID、不含时间、不含 parent、不含 actor。
   相同 canonical 内容 → **相同 revision**；任何 canonical 输入变化 → 不同 revision。
2. **self-reference 不存在**：`manifest.revision`、`meta`、`stats` 都不进入 preimage；
   revision 是在其他字段算完后附加的派生标识。`revision` 字段不参与自身的计算。
3. **关系唯一权威 = `relations.jsonl`**。entity 不允许 `parent` 字段（JSON Schema `additionalProperties:false` 会拒绝）；
   building/level/space/prop 的层级全部是 `contains` 关系。不再有“两处可独立修改的父子关系”。
4. **derived**（`derived/l0.json`、查询缓存、未来 mesh 缓存、preview 文件、history 等）**不影响 revision**。

## 2. Canonical JSON（JCS-style，最小子集）

`canonicalJson(value)` 在 `mbp/src/canonical.mjs`：

- object keys 按 Unicode code point 升序；无空白；无尾随换行；UTF-8 编码时作为 preimage。
- array 顺序保留。**集合型数组由调用者先规范化**：
  - entities 按 `id` 升序；
  - relations 按 `(from, kind, to)` 升序；
  - constraints 按 `id` 升序；
  - assets 按 `sha256` 升序。
- 字符串用 ECMAScript JSON 字符串转义（同 JSON.stringify）；数字用 ECMAScript 最短 round-trip 表示；
  `-0` 归一为 `0`；NaN/Infinity 抛错。
- **循环 JS 对象图** `assertNoCycles` 检测并抛 `TypeError`（JSON 本身没有引用循环）。
- 这是 RFC 8785/JCS 的可用子集：对我们的 ASCII key 与有限数字，结果确定且可复现。

`partHash` = `"sha256:" + hex(sha256(utf8(canonicalJson(sortedRecordsArray))))`。
注意：partHash 是**跨文件格式的语义 hash**——JSONL 的空白/排版不影响；同内容重排 key 也不影响。
（A1 writer 将 JSONL 写成 canonical 行：`serializeJsonl` = 每条 canonicalJson + `\n`。）

## 3. Hash inputs（完整列表；其余全部排除）

`revisionInput(manifest)` **精确返回**以下对象（只有这些字段被 hash）：

```
{
  format, formatVersion, projectId,
  projectName?,                 // optional; if present included
  units, crs,
  parts: { <name>: "sha256:<64hex>", ... },   // sorted, includes all canonical parts
  assets: [ {sha256, bytes}, ... ]            // sorted by sha256
}
```

在 A1 `manifest.parts` 中固定有：`entities`, `relations`, `constraints`。
未来新增 canonical part 时会进入 `parts`（输入范围是动态列出的全部 parts；未知 part 名不允许——schema additionalProperties 只接受 `sha256:` 字符串，但不限定名字）。
`assets` 是已列出的原始字节资产（A1 来自 2 条 base64，见 §5）。

**明确排除（不影响 revision）**：`revision`（自引用）、`meta`（createdAt/generator/lastChangeSetId/updatedAt/legacySource…）、
`stats`（派生计数）、任何 `derived/*`（L0、索引、缓存、分析、缩略图）、`history/*`（changeset、events、preview、approval）、
文件路径/文件系统 mtime、渲染/查询输出。

说明：
- meta 中的 `lastChangeSetId` / `lastChangeAt` 每次提交变化，但 revision 不变（在 revision 之后只改变 meta）。
- `projectName` 属于产品可见名称，A1 把它包含进内容 hash；改名会生成新 revision（这是刻意选择）。
- units、crs 变化会改变 revision（语义变化）。

## 4. 公式

```
preimage = "mbp-revision-input/0.1\n" + canonicalJson(revisionInput(manifest))
revision = "rev_" + hex(sha256(utf8(preimage)))
```

`computeRevision(manifest)` 先 `assertNoCycles(manifest)`；`revisionInput` 只从 manifest 中按白名单取字段；
`verifyRevision` = `manifest.revision === computeRevision(manifest)`。

### 4.1 manifest / canonical parts / assets 的关系

```
partHash(entities) -> sha256:<hex>  ─┐
partHash(relations) -> sha256:<hex>  ├─ manifest.parts  ─┐
partHash(constraints) -> sha256:<hex>┘                   ├─ revisionInput → SHA-256 → manifest.revision
asset blobs (raw bytes) → [sha256, bytes] → manifest.assets ┘
```

- `manifest.parts` 是 part 内容 hash 的索引；`manifest.assets` 是 asset 内容 hash+bytes 的索引。
- parts 文件按 hash 定位：`objects/<kind>/<hex>.jsonl`（内容寻址，写入后不可变）。
- assets 按内容寻址：`assets/blobs/<sha256>`；内容裸字节的 sha256 必须与条目匹配。
- **没有“manifest 文件本身的 hash”作为 revision**：写入格式（pretty JSON 的缩进）不应决定内容身份；revision 覆盖语义。
  若需要文件完整性，可另外记录文件 sha256（A1 未把该值放入 revision）。
- 一次 commit 会：写新 part 对象 → 写新 revision manifest snapshot → 写 change set → 原子替换 `manifest.json`（HEAD）。

### 4.2 同内容 / 不同表示

- 相同的 entities 集合、不同对象 key 顺序 → 同 partHash → 同 revision。
- 记录在数组中的顺序：调用 `canonicalizeEntityArray` / `canonicalizeRelationArray` 后 hash；因此同集合不同顺序 → 同 revision。
- 不同的 `stats`/`meta`/时间戳/`revision` 值 → 同 revision（不进入）。
- 不同的 entity 字段（哪怕仅一个 attr）、不同 asset 字节/大小、不同 units → 不同 revision。

### 4.3 与 history 的关系

- `revision` = 内容地址（状态快照 ID），不是 commit ID。
- change set id 才是每次事件的唯一 ID。`history/events.jsonl` 记录 `{changeSetId, revision, parentRevision, ...}`。
- 因此 **revert 到之前状态会重新得到相同 revision**（内容相同是应有之义），同时追加新的 changeset id（kind=`revert`）。
- `parentRevision` 记录在 history，**不在 revision preimage 中**；这样“同内容=同 revision”与“可追溯历史”两不误。
- 没有 parent 参与 hash → 不会形成自引用/循环依赖。

## 5. A1 实测输入规模（F-01 的证据）

维纳 legacy import 的内容：
- entities 1583（9 building / 17 level / 51 space / 1337 prop / 129 opening / 22 material / 12 template / 5 config / 1 site）
- relations 1657；constraints 0；assets 2（sha256 fde088…2168324B、a16c…145940B）
- revision `rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2`
  （changed only if canonical contents change; test import twice → same revision）

相关 hash（A1 import manifest）：
- entities `sha256:c590e22b…`
- relations `sha256:54739254…`
- constraints `sha256:4f53cda1…`（空数组的 hash）
- asset bytes/objects 见 `mbp/bench/results/fbench-2026-12-20.json` 的 data 段。

## 6. 确定性测试证据

`mbp/test/01_canonical_revision.test.mjs`（6 tests）覆盖：
- `canonicalJson` key 排序/嵌套/-0/非有限数；
- `revisionInput` 的准确 key 集；排除 revision/meta/stats；
- 同内容（key 顺序不同/object 插入顺序不同）→ 同 revision；
- 改 projectName / asset / parts → 不同；
- verifyRevision 的 tamper 检出；
- cycle 检测；array order 影响 partHash（提示调用者必须 canonicalize 集合）。
`mbp/test/02_schema_validation.test.mjs` 还验证：
- entity `parent` 字段被 schema 拒绝；
- manifest stats 不参与 revision；
- tamper 会报 part-hash/revision mismatch。

## 7. 未解决 / A2 前需再谈

- 若未来要“同一个 revision 的 manifest 文件字节一致”，可额外记录 `manifest_sha256`（不是本规范必须）。
- 分片/增量 part 的 canonical 目录结构待 A2 评估（A1 的 part 是整数组 hash，适合正确性验证，但不是最小增量写）。
- 签名/内容真实性需要密钥与审计，A1 不做。
