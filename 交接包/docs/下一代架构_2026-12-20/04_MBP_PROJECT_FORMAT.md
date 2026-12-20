# D · 新项目文件协议 MBP（MAIBuild Project Format）v0.1 草案

> **A1/F-01 修订（2026-12-20）**：关系唯一权威 = `relations.jsonl`；**entity 的 `parent` 字段不再有效**（A1 JSON Schema 以 additionalProperties=false 拒绝）。下方早期示例中出现的 `parent` 字段只作历史草案；实现和后续评审以 A1 的 `mbp/docs/REVISION_HASH_SPEC.md` 与 `mbp/schema/entity.schema.json` 为准。

> **PROPOSED 草案，未实现，未迁移任何旧数据。** 目的：给 ChatGPT 审查、给 A1 实施一个可测试的目标。
> 核心原则：**语义是权威、资产按哈希保存、几何/渲染/分析是可重建缓存、历史只追加。**

## D1. 先回答四个“什么是真值”

| 类别 | 是否权威事实 | 存储位置 | 能否删除重建 | 例 |
|---|---|---|---|---|
| **Canonical**（语义事实）| ✅ 唯一事实 | `model/*.jsonl`、`manifest.json`、`constraints` | ❌ 不能；要备份 | 房间多边形、墙厚、窗尺寸、业态、材料赋值、参数、约束、provenance |
| **Parametric**（参数定义）| ✅ 是事实的一部分 | `model/…` 的 `geometry.param` | 否（重建要 inputs）；可重新解释 | 墙中心线+高度、洞的 u/v/w/h、楼梯跑数、陈设参数 |
| **Source assets**（原始资料）| ✅ 不可变的外部原始材料 | `assets/<sha256>.*` | 否（历史证据） | DWG、照片、视频、参考图、输入 GLB、纹理 |
| **Derived**（派生）| ❌ 不是事实 | `derived/…`、`geometry cache` | ✅ 随时可删，按 hash 重建 | mesh、LOD、空间索引、面积/动线/造价结果、缩略图 |
| **History**（变更史）| ✅ 事实（审计）| `history/*` | 否 | change set、审批、revision、revert |

**三种身份不混**：`entity.id` 标识对象；`asset hash` 标识字节内容；`revision` 标识一次一致快照。
任何 Derived 都必须能回答“从哪个 revision、哪些输入哈希、哪个 backend 版本生成”。**换引擎不改变事实**。

## D2. 物理布局（项目目录；单文件包 `.mbpz` 为可选 transport）

```
my-project.mbp/
  manifest.json                    # ~2–20 KB：身份/版本/统计/目录/能力
  model/
    entities.part-000.jsonl        # canonical entities（每行一个 JSON 对象）
    relations.part-000.jsonl
    constraints.jsonl
    vocab.json                     # 本项目使用的 type/material 等枚举引用（引用 schema）
  evidence/
    sources.jsonl                  # 原始资料登记（hash、类型、时间、来源、权利）
    assertions.jsonl               # “某个事实”的证据断言 + confidence + source slice
  assets/
    blobs/<sha256>.<ext>           # 不可变原始资产（GLB、照片、DXF…）
  geometry/
    params/<entityId>.json         # 小的参数化定义（可选；也可写在 entity）
    cache/<sha256>.mesh            # derived mesh（二进制；glTF-compatible buffer）
    index.jsonl                    # entityId → [{role, lod, hash, bbox, tris, backend}]
  derived/
    index.sqlite                   # 可选索引（FTS5/RTree），删除可重建
    analysis/<inputHash>.json
    thumbnails/<hash>.png
  history/
    revisions.jsonl                # {revision, parent, changeset, createdAt, actor}
    changesets/<id>.json
  views/
    cameras.json, presets.json     # 视角/展示设置（非几何事实）
```

- 目录形式是**规范形式**：允许局部读写/增量保存/扫描；适合工具和 AI。
- 单个 `.mbpz`：按**规范顺序**将目录 zip（binary store 用 stored，JSONL 用 zstd/gzip）+ `manifest` 的 `contentHash`——
  用于发送、归档、备份；打开时解包到 cache。**压缩是副本，不是第二种格式**。
- `manifest.json` 例子（示意）：

```json
{
  "format": "mbp", "formatVersion": "0.1",
  "project": { "id": "prj_01JB6Q9K7D0F6W5W5Z5V8H2M8N", "name": "维纳乐园" },
  "units": { "length": "m", "angle": "deg", "cost": "CNY" },
  "crs": { "type": "local", "originNote": "site-local, x east y north", "epsg": null },
  "revision": "rev_sha256:ab12…",
  "stats": { "buildings": 9, "levels": 17, "spaces": 51, "entities": 1402, "bytes": 543008 },
  "capabilities": ["spaces", "wall-openings", "furnish", "audit", "cost"],
  "parts": { "entities": ["model/entities.part-000.jsonl"], "relations": ["…"], "assets": ["assets/blobs/…"] },
  "provenance": { "legacySource": "维纳乐园_园区规格.json", "legacyHash": "69c7f89b…" }
}
```

**“L0 索引”不是另一份数据**：直接由 manifest + 轻量 `stats/outline` 构成；~5–20KB；**不需要读 entities 文件**。
20k 个实体时 `stats` 仍只是计数与按建筑/层/类的 outline。

## D3. 实体模型（Entity）

公共 envelope（所有对象都有；可选字段缺省不写）：

```jsonc
{
  "id": "ent_01JB6Q9K7D0F6W5W5Z5V8H2M8N",  // 不可变全局 ID（推荐 ULID / UUIDv7）
  "type": "wall",                          // 封闭枚举 + 可扩展 namespace
  "ref": "B1.F3.W03",                      // 人可读 code（可变但唯一；用于图纸对照）
  "name": "三层房间1 北墙",
  "status": "existing",                    // existing | proposed | demolished | temporary
  "geometry": { ... },                      // 参数化定义或 mesh 引用（见 D4）
  "materials": [ { "surface": "south", "material": "mat_light" } ],
  "attrs": { "thickness_m": 0.24, "height_m": 3.2, "function": "bedroom" },
  "provenance": [ { "source": "asset:sha256:…", "locator": "layer:WALL handle:1A2F", "confidence": 0.98 } ],
  "rev": "rev_sha256:ab12…"               // 该实体最后所在 revision（由内核写）
}
```

主要 `type`（v0.1 建议；后缀可扩展）：

| 领域 | type | 关键字段/关系 |
|---|---|---|
| 项目/场所 | `site`, `site_boundary`, `building`, `level` | 轮廓、标高、朝向、CRS |
| 空间 | `space`（room/corridor/atrium，**多边形**）、`zone`（业态/功能区）| `area_m2` derived; `function`; `zoneMix` |
| 结构 | `wall`, `slab`, `roof`, `column`, `beam`, `foundation` | 参数、材料、承重/可拆；`hosts` |
| 开口 | `door`, `window`, `curtainwall`, `opening` | 在墙上的 `u/v/w/h`、过梁、扇/启闭 |
| 竖向 | `stair`, `ramp`, `elevator`, `railing` | 级数、踏步、扶手；`connects` |
| 室内 | `furniture`, `fixture`, `appliance`, `decor`, `signage` | 参数化类型（template）、位置/旋转/尺寸 |
| 饰面 | `material`, `surface_finish`, `style_pack` | 颜色/纹理引用/粗糙度/应用面 |
| 业务 | `business_tenant`, `capacity`, `program_requirement`, `budget` | 业态/面积/预算/容量 |
| 元 | `constraint`, `evidence`, `analysis_result`, `view` | 约束/断言/分析结果 |

**枚举/字段名固定为英文**（避免中文键做 API 路径）；`name` 可中文。
**IDs**：`id` 不可变+全局唯一；`ref` 可变但唯一；外部 CAD handle→`sourceRef`；重名不是身份。
**坐标/单位**：数值一律 SI（m, m², m³, deg），字段名带单位后缀；局部坐标必须含 `crs/origin/rotation`。

### 复核实例：wall（示意图）

```json
{
  "id": "ent_01JB6QZ9W03", "type": "wall", "ref": "B1.F3.W03", "status": "existing",
  "geometry": {
    "kind": "parametric", "form": "wall_polyline",
    "line": [[0.0, 7.8], [8.2, 7.8]], "height_m": 3.2, "thickness_m": 0.24,
    "openings": ["ent_01JB6QZ9D02"]
  },
  "materials": [{"surface":"all","material":"mat_light"}],
  "attrs": {"loadBearing": true, "removable": false},
  "provenance": [{"source":"asset:sha256:8b…", "locator":"dwg:WALL:L23", "confidence":0.97}]
}
```

**尺寸/几何的“权威”分档**：`用户确认` > `实测/测绘` > `图纸精确` > `GLB 实测` > `照片/视频估算` > `智能推测`
（写入 `confidence` 与 `method`；推测值不能冒充实测，迁移时保留）。

## D4. 几何的多表示（同一对象、同一 ID、同坐标）

| 表示 | 用途 | 存放 | 是否权威 |
|---|---|---|---|
| `param` | 可编辑的定义（墙线、高度、洞口、楼梯等） | entity 或 `geometry/params` | ✅ 是（“这个对象是什么”的一部分）|
| `solid/mesh` | 精确的布尔后结果、glTF-ready 几何 | `geometry/cache/<hash>` | ❌ derived（可由 param/kernel 重算）|
| `render` | 按材质/贴图/LOD 的渲染网格 | `geometry/cache` | ❌ derived |
| `analysis` | 2D 脚印/网格/朝向/面积/连通图 | `derived/analysis` | ❌ derived |
| `voxel`/`sdf` | 空间/光照/碰撞近似 | `derived` 或外置 | ❌ derived，永不作为几何真值 |
| `source_mesh`（GLB 导入）| 外部造型：无参数可言的资产 | `assets/blobs/<hash>` + entity `geometry.kind = "mesh_ref"` | ✅“引用的原件就是事实”|

**规则**：
- 所有表示共享 `entity.id`、`revision`、`transform` 与 `geometry` 的输入哈希；`geometry.index.jsonl` 记录 `{kind, lod, hash, tris, bbox}`。
- 生成的 mesh 必须有 `producer`（backend/version）与 `inputHash`；backend 变更→`stale`（按需重算）。
- **禁止**让 mesh/GLB 反向覆盖 canonical 参数。只有 `import` 显式建立 `mesh_ref` 时，mesh 才是来源事实。
- 两个“体元/体素”等近似只能用于分析，不能代替精确尺寸/工程算量。

## D5. 关系与约束（不能只靠嵌套 JSON 的隐含结构）

- `relations.jsonl`（有向边，一行一条）：`{from, kind, to, attrs?}`；建议 kind：
  `contains`（层级）、`hosts`（墙→窗）、`adjacent`、`connects`（通行/楼梯）、`covers`、`supports`、`serves`、`belongs_to_zone`、`derived_from`、`blocks`。
- **关系唯一来源（F-01 决定）**：`relations.jsonl` 是唯一权威；entity 不允许 `parent`（schema 拒绝）。层级/包含/邻接都通过关系表。
- 约束 `constraints.jsonl`：`{id, scope, kind, expr, hard:true, source}`。
  例：`area(zone) <= requirement.maxArea`、`path_width >= 1.2`、`loadBearing wall cannot be deleted`。
- **约束有声明式与可执行 two forms**：LLM 可以读`expr`；validator 必须能算；不能用“只有自然语言”的约束。
- 置信度/来源：每条事实（尤其尺寸）可挂 `provenance`；冲突时按 D3 的优先级 + 用户裁决，不静默覆盖。
- 依赖图：`entity → usedBy` 可由 relations + geometry（如 wall→opening）导出，作为 `impact` 的基础。

## D6. 证据与断言（Evidence）

- `sources.jsonl`：`{id, sha256, kind: dwg|dxf|glb|image|video|pdf|txt|…, filename, bytes, importedAt, rights, notes}`。
  **原件放 `assets/blobs/<sha256>`；永不改。**
- `assertions.jsonl`：`{id, subject?, predicate, value, unit, confidence, method, sourceId, locator, observedAt, model?}`
  `locator` 可以是页/行/图层/几何坐标/视频时间戳/图片框。**每个数都可回指原图/原文件。**
- 用户确认可用 `confirmedBy: human:...` 提升置信度；估算值标记 `method:"photo-estimate"` 不得与实测混。
- 未来多模态：VLM/LLM 只生成 `assertion`（候选），不是直接改 entity；需要规则/用户确认后 promote。
- 冲突：同 subject 同一 predicate 多个值 → validator 报 `CONTRADICTION`，展示候选与来源。

## D7. 索引、缓存与依赖

- **索引派生**：`derived/index.sqlite`（可选）—— FTS5（给 `query.text`）、R-tree（bbox/空间范围）、
  对象属性表（`entity`, `type`, `building`, `level`, `z_range`, `area`, `updated_rev`）。
  **删除可重建**；它是给 PDF/大项目用的加速缓存，不是真值。
- 对 <10k 实体：A1 可先用内存 JSONL 扫描 + 倒排索引，<50ms 足够；是否就上 SQLite 由 benchmark 定。
- **依赖缓存**：`derived/analysis/<hash>`，hash = `H(revision | query inputs | tool version)`。相同输入不重算。
- **增量失效**：每个 entity 有 `rev`；change set 记录变更 entity id 与关系闭包；派生计算只重算脏闭包；
  几何 cache 由 `inputHash` 命中。
- **空间索引**：RTree 用 bbox（2D/3D）；3D 可 z-range（SQLite R*Tree 支持最多 5 维，2D+minZ/maxZ）；点/面查询。
- **对象索引**：`type + building + level` 分区；`id → offset` 哈希索引供快速定位（可在 `derived/index/` 内）。
- **默认仅读 manifest**；AI 的检索先 `query`，无需构建整个 index。

## D8. 版本、变更集与撤销

- `revision`：`rev_<sha256>`（manifest + canonical parts 的 canonical JSON 哈希，JCS 规范化）；`revision` 不可变；
  `revisions.jsonl` 记录 `{revision, parent, changeset, createdAt, actor}`。
- **change set**：

```jsonc
{
  "id": "cs_01JB…", "parentRevision": "rev_…", "actor": "agent:deepseek:run-7",
  "intent": "把 1F 餐饮区扩大到 220m²",
  "ops": [
    {"op":"entity.patch","id":"ent_…","path":"/attrs/function","value":"restaurant"},
    {"op":"space.split","id":"ent_…","by":"polyline","points":[[…]]}
  ],
  "previewHash": "sha256:…", "status": "committed",   // proposed|previewed|committed|reverted
  "approval": {"by":"human:wang","at":"…","previewHash":"sha256:…"},
  "createdAt": "2026-12-20T…"
}
```
- **并发**：`baseRevision` 必须等于当前 head，否则 `REVISION_CONFLICT`（返回谁改了/hunk 摘要）；乐观锁。
- **撤销**：`history.revert(changeSetId)` = 生成反向 changeset 的新 revision；**不改写**。可 `compare(revA, revB)`。
- **分支/方案**：同一 parent 建不同分支 revision；可合并（未来 3-way）；**A1 只需线性 + revert**。
- **操作日志**：`history/ops.log` 追加 `{ts, actor, tool, argsHash, result, duration, tokens?}`。
- **审批**：`proposal` 和 `approval` 的 hash 绑定，防止“看过的是 A、提交的是 B”。

## D9. 增量保存与缓存（如何真的做最小写）

1. 内核在内存维护 `revision → {entity hash, relation bits}`；一次 change set 只产生少量新 entity JSON 行。
2. 保存：把新版本 entity 行写入 `model/entities.part-…` 新的 append 段/新建 part；更新 manifest 的 `revision/root`；
   未变 part 不改。**只重写改动对象，而不是整个项目。**
3. 将“删/改”用 tombstone/新版本行表示；compaction 在阈值触发（写新 part、更新索引；旧 part 可留档）。
4. 与 git 的关系：MBP 自身有 revision 历史；git 只作为仓库/备份，不让 `.git` 成为运行时版本系统（可选导出）。
5. 对 `< 1MB` 的小项目，可退化“整体 JSON 快照”简单化（A1 需要实现两个后端？不必：先统一内容寻址够用）。

**预算（初值，A1 测）：** manifest ≤20KB；一条 query 响应 ≤16KB；默认 limit=20；单个 entity JSON 通常 <2KB；
`derived` 不应进入版本库（可重新生成）；asset 压缩由原始文件自身决定（不要把图片 base64 进 JSON）。
（本轮实测：当前 spec 去掉 base64 后 543KB / gzip 125KB；这就是 A1 的对标。）

## D10. Schema/版本/长期可读

- JSON Schema **Draft 2020-12** 描述 manifest/entity/relations/change set/ops 的公开表面（RESEARCH：2020-12 是 2022-06-16 发布的正式 draft）。
- `formatVersion` 语义化（0.1→0.2；major 不兼容→migration function）。**每次格式演进都带 `migrate` 测试**。
- 字段只增不删（废弃 → `deprecated` + 别名）；`unknown` 字段保留。
- 开放枚举：类型/材质可用 `x-` 或 plugin namespace；不因小版本增字段而破坏旧 reader。
- 全部是 UTF-8 JSON/JSONL + 二进制（glTF buffer/PNG/JPG）；**无私有数据库依赖**。
- 打包稳定：JSON 规范化（RFC 8785/JCS 可选用）+ 固定排序；目录/哈希可重现。
- 逃逸出口：任一 revision 可导 legacy JSON（损失可接受字段有 list）、glTF 2.0（visual）与未来 IFC 4.3（BIM）。
- `assets/blobs` 内容哈希（SHA-256）；`manifest.parts` 记录哈希；打开时校验并报告损坏。

## D11. 与旧 schema 的兼容（legacy）

- 新内核 **不原地改** `维纳乐园_园区规格.json`。A1 先实现 `legacy-read`：
  - 读旧 JSON → MBP entity/relation（**保留原始数组路径/字段名**于 `legacy` 命名空间）；
  - `roundtrip(legacy→MBP→legacy)` 必须与原文 **语义等价**（JSON diff 0 或显式白名单）；
- 旧的一些字段（如 `依据与置信度` 文本）先原样带入 `provenanceText`，不强行变断言（后续 A4 再结构化）。
- 对 `摆件模板库`/`材质表` 做资产引用抽取；对 base64 GLB 首先抽成 `assets/blob/<sha256>` 并把 list 的 base64 换成 `assetRef`。
- `yp-spec` 内嵌机制不成为 MBP 一部分；`build.mjs` 未来可以 `MBP → viewer view model → 单 HTML`（保留评审能力）。
- 迁移规则：**先只读双跑、再 shadow read、最后才考虑写**；任何阶段都要能回退到旧 JSON。双跑结果要 hash/diff 一致。

## D12. 未定/待验证问题（不是现在就解决）

- ULID vs UUIDv7 vs 自生成前缀 ID：性能/排序/可读性权衡（A1 基准）。
- JSONL part 的分片粒度（按 building 还是 hash-range？）——先按 building，测再定。
- SQLite 索引在浏览器内（sql.js/wa-sqlite）还是 Node-only？A1 先 CLI/Node 索引，viewer 只消费 view model。
- 是否将 IFC 作为交换标准首选；几何用 glTF 2.0（含 `EXT_mesh_manifold` 可选）待 A2 实测。
- 压缩：zstd vs gzip；容器 `.mbpz` vs tar/zip。
- 是否要“像素级 hash”与可视化回归 hook；先保留 regression 作为工程侧，不污染 MBP。
