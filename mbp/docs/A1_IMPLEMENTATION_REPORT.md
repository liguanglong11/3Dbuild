# A1 试点报告 · MBP 内核种子（2026-12-20）

> 状态：**Implemented / tested / awaiting independent review**。这是 A1 限时试点，不是生产能力，不是 A2 授权。
> 独立 worktree：`/Users/wang/projects/maibuild-a1`，branch `a1/kernel-seed`，base `9e8ec95`（main）。
> 原工作区 `/Users/wang/projects/3D建模` 的 469 项 dirty **未触碰**。旧 `交接包/维纳乐园_园区规格.json` 字节未改。

## 1. 本轮实际范围（A1-1…A1-5，Human 2026-12-20 批准）

| ID | 任务 | 状态 | 产物 |
|---|---|---|---|
| A1-1 | **MBP Schema / Validator** | 完成（原型） | `mbp/schema/*.schema.json`（4 个 JSON Schema 2020-12 文件）；`mbp/src/validate.mjs`；正/负向测试 |
| A1-2 | **Legacy Read Adapter** | 完成（维纳，只读） | `mbp/src/legacy-vena.mjs`；`mbp/src/cli.mjs import-legacy`；差异报告（生成于运行目录） |
| A1-3 | **Revision / Change Set / Ops** | 完成（最小闭环） | `mbp/src/canonical.mjs`、`mbp/src/store.mjs`、`mbp/src/ops.mjs`；F-01/F-04 实现与测试 |
| A1-4 | **L0 / Query** | 完成 | `mbp/src/query.mjs`；L0 `derived/l0.json`；`summary/query/catalog/get` CLI |
| A1-5 | **F-Bench** | 完成（首轮数据） | `mbp/bench/fbench.mjs`、`probe.mjs`；`mbp/bench/results/fbench-2026-12-20.json`；`a1-tests-2026-12-20.tap` |

**不在范围（未做）**：替换/改 three.js viewer、渲染/陈设引擎重写、Manifold/Blender/OCCT、A2–A5、生产旧 JSON 迁移/覆盖、改数据基线、清/提交 469 dirty、CI/TS/Vitest/Mac 数据链（F-03：非核心验收必需，未纳入）。**没有修改旧业务代码。**

## 2. 如何复现（在 worktree 根目录）

```bash
# 测试（Node 20 内建 node:test；无第三方依赖）
cd /Users/wang/projects/maibuild-a1 && node --test mbp/test/*.test.mjs
# → 1..30; tests 30; pass 30; fail 0   （2026-12-20，约 7.5s）

# 只读导入维纳 → 新目录（不会写旧 JSON）
node mbp/src/cli.mjs import-legacy "交接包/维纳乐园_园区规格.json" /tmp/vena-a1.mbp --report /tmp/vena-a1-report.json
node mbp/src/cli.mjs summary /tmp/vena-a1.mbp
node mbp/src/cli.mjs query /tmp/vena-a1.mbp --type space --building B1 --limit 2 --fields id,name,ref
node mbp/src/cli.mjs get /tmp/vena-a1.mbp vena.building.B1
node mbp/src/cli.mjs verify /tmp/vena-a1.mbp

# F-Bench（重新生成同格式结果；数值受机器/负载影响）
node mbp/bench/fbench.mjs --out mbp/bench/results/fbench-2026-12-20.json
```

**原始测试日志**：`mbp/bench/results/a1-tests-2026-12-20.tap`（sha256 `b351c7d4…`，6,285 B）
**F-Bench 原始 JSON**：`mbp/bench/results/fbench-2026-12-20.json`（sha256 `f6f03e38…`）

## 3. 实现摘要

### 3.1 MBP（`mbp/`）

- `schema/`：`manifest.schema.json`、`entity.schema.json`、`relation.schema.json`、`constraint.schema.json`（JSON Schema Draft 2020-12）。`validate.mjs` 实现所用关键字的校验器，并做语义校验。
- `canonical.mjs`：确定性 canonical JSON、part hash、revision hash（详细规范 `REVISION_HASH_SPEC.md`）。
- `store.mjs`：内容寻址的 canonical parts（`objects/<kind>/<sha256>.jsonl`）、manifest HEAD、revisions 快照、history/events/changesets、preview/approval runtime、原子文件写（tmp + fsync + rename）、锁。
- `ops.mjs`：`propose → preview → validate → commit → revert`；F-04 的最小安全条件；6 种 op：`entity.create|update|move|delete`、`relation.add|remove`（+ `constraint.add|remove` 支持但未重点测试）。
- `legacy-vena.mjs`：只读映射旧维纳 JSON→实体/关系/assets/差异报告。
- `query.mjs`：L0、`QueryIndex`（by id / type / building-level-space scope / field projection / limit-offset）。
- `cli.mjs`：import/summary/query/catalog/get/history/verify（**查询/导入 CLI**；写事务目前是库 API + 测试，不是最终用户 CLI/MCP）。
- 无第三方 runtime 依赖；Node 20 内置 `node:test`。

### 3.2 数据/对象 schema 的 A1 约束

- 实体 = `{id,type, ref?,name?,attrs?,geometry?,transform?,assets?,legacy?,provenance?}`；`id` 稳定、不可复用；**entity 禁止顶层 `parent`**（`additionalProperties:false`，测试已断言）。
- 关系唯一权威 = `relations.jsonl`：`{from,kind,to}`；唯一性、端点存在、重复关系校验。
- 资产 = `assets`（sha256，bytes）；manifest 的 `assets` 列表 + 内容寻址 blob；entity 引用必须存在。
- `manifest.parts` = 三个 canonical part 的 part hash；revision 的输入范围见 F-01 规范。
- 统计 `stats`、`meta`、`derived/l0.json`、preview、history **不进入 revision**。

### 3.3 L0 / Query 的关键证明

- `loadQueryIndex` 只读 4 个文件：`manifest.json` + 三个 `objects/...jsonl`；`reads` 数组里 **没有** `assets/`、`derived/`：
  ```
  manifest.json
  objects/entities/c590e22b…jsonl
  objects/relations/54739254…jsonl
  objects/constraints/4f53cda1…jsonl
  ```
- `loadL0` 只读 `manifest.json` + `derived/l0.json`（2,272 B JSON; manifest 1,464 B）。
- `query` 支持：project summary（`summary`）、对象目录（`catalog`，投影 id/type/name/ref）、`get(id)`、type、`building`/`level`/`space` scope（通过 relations 祖先推导）、fields、limit/offset。
- 局部查询不读几何/资产 blob（代码路径上不 include assets；测试跟踪 reads）。
- **未做**：独立持久化 per-entity 索引。A1 的 QueryIndex 仍会解析全部 canonical 实体 JSONL（867,872 B）来建内存索引——这是下一阶段优化点，不是资产读取。

## 4. F-01…F-04 逐项

| 项 | 结果 | 证据 |
|---|---|---|
| **F-01 revision 定义** | ✅ 实现 + 规范；输入精确为 `format,formatVersion,projectId,projectName?,units,crs,parts,assets`；`revision/meta/stats/derived/history` 排除；`revision = rev_ + sha256("mbp-revision-input/0.1\n" + canonicalJson(input))`；同内容同 revision（import 两次一致） | `mbp/docs/REVISION_HASH_SPEC.md`；`mbp/test/01_canonical_revision.test.mjs`（6 tests）；test 02；import 两次 → `rev_5bf43b0d…` |
| **F-01 关系唯一来源** | ✅ 选 `relations.jsonl`；entity `parent` 字段 schema 拒绝；legacy 层级用 `contains` 生成 | `entity.schema.json`；test 02 `additionalProperty 'parent'` 负例；legacy 1657 relations |
| **F-02 任务 ID 统一** | ✅ A1-1 `MBP Schema / Validator`；A1-2 `Legacy Read Adapter`；A1-3 `Revision / Change Set / Ops`；A1-4 `L0 / Query`；A1-5 `F-Bench`。08_ROADMAP.md / plan / current / 本报告一致，含依赖与验收 | 08_ROADMAP.md H3；`state/plan.json`；`state/current.json`；本报告 §1 |
| **F-03 范围收窄** | ✅ 只做五项；CI/TS/Vitest/Mac 数据链/469 dirty 治理未纳入；未新依赖 | `08_ROADMAP.md` H3；本报告 §1；`mbp/package.json` 只有 `node --test`/bench |
| **F-04 原子性** | ✅ manifest 原子 rename；写新内容寻址对象先于 HEAD；fault injection 不污染；锁 + 最终 CAS；双进程 race 恰好一胜一 `E_STALE` | `mbp/docs/TRANSACTION_SAFETY.md` §2；tests 04/06 |
| **F-04 approval 绑定** | ✅ `{projectId,actor,baseRevision,previewDigest,scope,previewId,approver,expiresAt}`；逐字段验证；删实体的 op 触发 | tests 04 approval |
| **F-04 preview 生命周期** | ✅ TTL 15min，过期/取消/消费后均拒绝；一次 commit 后 state=consumed | tests 04 |
| **F-04 revert** | ✅ 只允许 HEAD changeset；写新 revert changeset + 新 event，恢复旧内容（同 revision hash），旧 changeset 字节不变 | tests 04 revert |

## 5. Legacy 导入：完整度与差异（真实维纳数据）

`交接包/维纳乐园_园区规格.json`: **3,695,082 B**, sha256 `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`（导入前后同）。
输出（新目录，**不是**旧文件）：

| 实体类型 | 数量 | 来源 |
|---|---:|---|
| building | 9 | 园区.建筑 |
| level | 17 | 楼层 |
| space | 51 | 房间 |
| prop | 1337 | 房间摆件 987 + 园区摆件 350 |
| opening | 129 | 门窗.记录 |
| material | 22 | 材质表 |
| template | 12 | 摆件模板库 |
| config | 5 | 文件/规则/来源/门窗统计/园区其他字段 |
| site | 1 | 园区.场地 |
| **合计** | **1583** | relations 1657 · constraints 0 · assets 2 |

**Import report 的 issue（未悄悄修复）**：
- `AMBIGUOUS_LEGACY_ID`：旧摆件 `id` 唯一 634 个 / 1337 行，**703 行重复（237 组）**。
  例：`eng-房间1-沙发-1` 在 A 一层与 A 二层等重复。A1 用**路径派生 ID**（如 `vena.prop.B1.2.0.0`）作为 canonical id；
  `legacy.legacyId` 只作标签，明确不能当主键。
- `DERIVED_FIELDS_SKIPPED`：房间 `__layerCy` / `__corr` 各 42 个（旧渲染器可重算缓存），不进 canonical；原文件仍保留。
- `EMBEDDED_BASE64_EXTERNALIZED`：2 条 → `assets/blobs/<sha256>`；`fde088…` 2,168,324 B、`a16c04…` 145,940 B；entity.assets 引用。
- `UNMATCHED_OPENING`：15 条无楼层关系的记录（例如 B 楼 `楼层:"2层"` 而它的楼层名是 `"二层"`）；**未擅自映射**，记录原样保留，等 Human/A2 定规则。
- `unmapped: []`、`losses: []`（按已声明的映射范围；`__layerCy/__corr` 与 base64 不计丢失，前者是 derived，后者已外置）。
- 每个 entity 有 `legacy.path`、sourceSha256；`legacyId` 保留；`pathToIdDigest` 复核对象对应关系。
- 旧 JSON 未写（导入前后 sha256 相同）；没有迁移/覆盖生产数据。

**结构变化不是逐字复制**：`摆件.位置/旋转` → `transform`；`数据.base64` 移除并改 `assets`；嵌套数组 → 独立 entity + `contains` relation；`__layerCy/__corr` 不入 canonical。都写进了 report。

## 6. 数据体积（A1 实测，单机）

| 项 | 字节 |
|---|---:|
| 旧 JSON | 3,695,082 |
| MBP 新目录合计（import 后基线） | **3,189,972**（-13.7%） |
| 其中 asset blob（2 条） | 2,314,264 |
| canonical text: entities + relations + constraints | **867,872** |
| entities JSONL | 751,830 |
| relations JSONL | 116,042 |
| manifest / L0 | 1,464 / 4,669（pretty） |
| 旧 JSON gzip(9) | 2,213,414 |
| entities JSONL gzip(9) | 51,498（仅供参考；不是全目录压缩） |

说明：MBP canonical text 比“剥离 base64 后的 543,008 B”多，是因为保留了 `legacy.path/sourceSha/legacyId`、增加 relations、固定 ID、每 entity 的 envelope。
**总字节下降有限（13.7%）**——因为旧文件已经内嵌了 2 个合法二进制资产，A1 把 base64 变成真实 blob 后并不会凭空减少。真正的收益是**对象化/可局部查、可版本、可外置**，不是“文件砍到 1/7”。

## 7. F-Bench 首轮结果（2026-12-20，Apple M1 8GB，macOS 27.0.0，Node 20.19.5）

来源 `mbp/bench/results/fbench-2026-12-20.json`；原始 samples 都在 JSON 里。
“new process” = 新 Node 进程（**不是**清空 OS page cache 的严格冷启动）。旧路径没有 query API，`old_full_json_*` 仅 read+JSON.parse 全量 spec 作为代理，不含渲染/构建。

| 指标 | 实测（median；p95 括号） |
|---|---:|
| 旧 JSON read / JSON.parse / 合计 | 0.65 / 8.61 / 9.27 ms |
| L0 load warm（manifest+l0）200 次 | **0.091 ms**（p95 0.152）|
| L0 load 新进程（5 次，进程内） | 1.09 ms；进程 wall ≈33.9 ms |
| QueryIndex load（第一次） | 20.9 ms |
| 首次 query（加载 index 后） | 0.37 ms |
| 新进程“加载 index+首次 query”（3 次） | **29.77 ms**；wall ≈63.1 ms |
| local query（B1 spaces，500 次） | **0.020 ms**（p95 0.035）|
| get by id（2000 次） | <0.001 ms（timer 精度 0）|
| **small change propose**（8 次） | **106.2 ms**（p95 135.2）|
| **small change commit**（8 次） | **184.7 ms**（p95 204.6）|
| AI 任务面向模型读取量（summary+2 queries） | **3,598 B**，相对旧全量 3.69MB 约 1/1027 |
| 该任务引擎读取 canonical parts | 867,872 B；assets **0** |
| 一次小修改新写/改文件 | 6 个文件，**760,587 B**；assets 改动 0；既有对象文件改写 0 |
| 该任务结果 | B1 有 12 spaces；样本 space 有 17 props |

**对比 A0 的初始目标（当时只是 PROPOSED）**：
- L0 load、局部 query、首 queryable **在目标内**；
- small-change `propose` 106ms **略超** A0 的 ≤100ms 初始预算；propose+commit ≈291ms；
- 文档/数据体积：总字节仍未达到任何“1/7”式目标（那只是剥离 base64 后文本的观察），A1 未把目标写成达标；
- 未测渲染首屏（本范围无 viewer）；未测 10k/100k 规模；未测 OS page-cache cold。

**最重要的负面发现**：A1 的 canonical part 是整数组内容寻址；一次小改会写一个新的 **entities JSONL 751KB**（760,587 B changed/new），不是 delta。它**没有碰 assets 和既有对象文件**，但“增量保存 bytes”并不小。这是 A2 前必须改的第一项。

## 8. 测试清单（30 tests，全部通过）

| 文件 | 覆盖 |
|---|---|
| `01_canonical_revision.test.mjs` (6) | F-01 hash 输入范围/同内容同 rev/防篡改/cycle/顺序 |
| `02_schema_validation.test.mjs` (7) | schema 正负例；parent 拒绝；重复 id/悬空关系/asset 引用/hash tamper |
| `03_legacy_adapter.test.mjs` (3) | 1583 实体/1657 关系/2 资产；legacyId/重复；base64 外置；路径映射；同源两次 import 同 rev；L0；未匹配 opening |
| `04_ops_transactions.test.mjs` (8) | 创建/更新/移动/关系；非法拒绝；stale；TTL/取消/消费；approval 绑定；fault；revert；approval 字段 |
| `05_query_l0.test.mjs` (5) | 读路径无 asset/derived；L0 仅两文件；type/scope/id/目录；分页/投影 |
| `06_concurrency.test.mjs` (1) | 两子进程从同 base 提交：恰好 1 成功 + 1 `E_STALE`，磁盘只有一个胜者 |

完整 TAP 输出在 `mbp/bench/results/a1-tests-2026-12-20.tap`（`# pass 30`, `# fail 0`, exit 0）。

## 9. 已知限制 / 风险 / 遗留（必须看）

1. **性能**：`propose`/`commit` 每次 `loadState` 全量读+校验 1583 entities，约 300ms 级；A0 初始目标 ≤100ms 未达。优化方向：内存/多进程状态缓存、按 revision 验签跳过重复 validate、per-building shard。
2. **增量粒度不够**：整数组 part 内容寻址；每次小改写 ~752KB 新 entity part。资产未动、旧 part 未改，但 bytes 不低。A2 建议先拆 shard（按 building/level 或 per-entity pack）。
3. **Legacy 歧义未解决**：703 行重复 legacy prop id（路径 ID 规避，不改旧源）；15 个 `2层` vs `二层` opening 没建立 located_on；`__layerCy/__corr` 被丢弃为 derived（有报告）。
4. **Schema 是最小集**：只有 9 个核心 type（+可扩展任意小写 type）；约束数组空（没有领域约束 engine）；不支持 wall/opening 等专门字段语义（仅 attrs/geometry）。
5. **操作集有限**：无 bulk、无 JSON Patch、无资产添加 op、无 preview→commit 的 CLI/MCP；只通过库 API 测试。无 approval 的加密身份（记录级 binding，不是认证）。审批 TTL/身份需 A2。
6. **原子性边界**：manifest 原子 switch + fsync；但 `history/events.jsonl` 与 preview consumed 是 post-commit best-effort；无 WAL/断电自动恢复。测试只注入“manifest 之前”的故障，**未做 kill -9 / disk full 实测**。
7. **并发**：单机目录锁可挡；超过 8s 会 E_LOCKED；无分布式锁/多用户冲突处理。
8. **无渲染/无几何**：不碰 three.js；F-Bench 不包含首帧/构建；Manifold/Blender/OCCT 全部未实测，只是 A0 研究。
9. **L0 不是完整索引**：只含 summary+buildings outline；按空间查询需加载 867KB canonical parts。A1 没做持久化倒排查询索引/向量索引。
10. **旧工作区**：469 dirty 仍在那里；A1 的 worktree 进程不会自动化清理。
11. **旧格式/输出**：`2026-12-20` 既有文档的旧数字/旧 A1 名称可能在个别上下文仍在（本轮已改 08/A1 section；读取时以当前 H3 为准）。

## 10. 对 A2 的证据化建议（**不是 A2 授权**）

**建议：方向可行，但先修 A1 的性能/增量短板，再谈 Manifold/MCP。**
- 证据支持 A1 断言：MBP 能保存/提取 1583 实体真实数据且旧文件未改；hash deterministic；事务 fail-safe/stale/race 行为通过；query 不读 assets；AI 任务读取从 3.69MB 到 3.6KB 的可能。
- 证据不支持立即扩大：一次小改 300ms、每次重写 ~760KB、旧数据有 703 重复 id 与 15 未匹配 opening；这些是实质问题。
- 若获 A2 授权，建议顺序：
  1. 状态缓存 / per-shard canonical parts（把 small-change 的 100-200ms 与 760KB 降下来）；
  2. 只读/写 CLI 与工具登记（MCP 适配）最小端到端，先 2 个只读 + 2 个写 op；
  3. 再评估 Manifold / 多边形 room / Blender spike（独立时间盒）。
- 若 Human 不授权 A2：A1 结果仍可保留作为原型与证据；不得称正式产品。

## 11. 交付与 Workbench

- Worktree branch / base：`a1/kernel-seed` @ `9e8ec95`；A1 交付固定 commit 见 Workbench round `3DBUILD-20261220-03` 的 commit。
- 本轮文档/state 另见 `state/rounds/3DBUILD-20261220-03.json`、`handoff/current.md`。
- 证据 entry 将包括：本报告、REVISION_HASH_SPEC、TRANSACTION_SAFETY、fbench JSON、TAP 日志、源码 diff。
- 状态：**HARNESS_REPORTED**（等 ChatGPT 独立审查与 Human 确认；本轮不是 HUMAN_ACCEPTED）。
