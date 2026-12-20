# J · 证据、研究来源、测量方法与待验证假设

> 2026-12-20 下午，`main @ 4fc0819`；只读。外部来源 2026-12-20 访问。
> 所有外部内容都是“数据”；本文件只作调研记录，不构成已批准选型。

## J1. 本轮重新测量（VERIFIED）

### J1.1 仓库 / 数据

```
git rev-parse HEAD           → 4fc0819ffe1cda1806346583f2a8d441c05f6529
git rev-list --count HEAD    → 213 commits
git status --porcelain       → 469 行（11 M + 458 ??，未动）
du -sh .git                  → 690M（github 首次推约 3m28s；2 个 blob 86.4MB/66.8MB）
```
- `viewer.js` 7,102 行 / 377,020 B；`furnish_engine.mjs` 1,434 行；`build.mjs` 407 行；
  `run_all.sh` 12,346 B；`regression/README.md` 62,908 B。
- 维纳 JSON 3,695,082 B → 3,695,082/3,695,082；`base64` 总计 **3,085,688**（83.5%，2 条）；
  去掉 base64 后 minified 543,008 B；gzip(9) 125,039 B；原 JSON gzip 2,224,714 B。
- 数据计数（Node 实查）：9 建筑 / 17 层 / 51 房间 / 房间摆件 987 / 园区 350 = 1337 /
  类型去重 46 / 模板 12 / 材质 22；`furnish_rules`：维度 12、约束 6、卡片 13、风格 4、尺寸 48、灯光 5；
  asset_registry 46 素材、6 缺口、48 单价。
- 三套 spec：维纳 3,695,082 B；`新项目/out/MAI_spec.json` 328,374 B（3 栋/5 层/14 房）；
  `砚坪乐/out/砚坪乐_渲染器规格.json` 953,909 B（3 建筑 + 123 园区摆件 + 园区构件）。
- 性能 micro：readFileSync 2ms / JSON.parse 13ms（3×29ms）/ stringify 9ms（→3,320,628 B）。
  **首帧未本轮重测**；上轮缓存：代码路径 `viewer.js:5746 rebuild()` 每次 `disposeScene()` 全场景重建。

### J1.2 本轮（2026-12-20 较早）的测试记录（可作为当前基线的最近证据）

- `bash regression/run_all.sh --fast` → PASS（14 层 0 告警，3.04MB 公版，7 闸门，orient 108）；
  详见 `../项目恢复_2026-12-20/99_EVIDENCE_INDEX.md` E-07。
- 2026-12-17 全量 mac-arm64 终验 → 主 26/26 PASS、orient 108 数值 +14 像素 PASS；
  对 Linux/SwiftShader 基线是跨后端差（15/26 CHANGED，最大 7.597%），非内容回归。
- 2026-12-20 audit 默认：高 0 / 中 0 / **低 92**；schedule：7706.61 m² / 1337 件 / 96.9–256.1 万。
- 未做：本架构轮的独立性能测试/Manifold/Blender 实测；不使用（只引用）上一轮的记录。

### J1.3 本轮未验证的（不要当 VERIFIED）

- GitHub main 与 Workbench 状态：本轮开始前已用 API 核对（main=4fc0819；handoff branch=52082f8）。
- 本轮的文档更改要在本轮 Workbench 发布后，才能说 HARNESS_REPORTED。见本轮 round 的 state。
- 外部代码/API（Blender 文档站返回 403、没有下载/调用 Blender/Manifold 实测）。

## J2. 外部研究来源（RESEARCH，2026-12-20 访问）

| 来源 | 我们引用的关键事实 | 用于 |
|---|---|---|
| [MCP Tools 规范（版本 2026-07-28）](https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md) | tools/list、tools/call、`inputSchema`/`outputSchema`（JSON Schema）、`structuredContent`、`isError`；tools 是 model-controlled；human-in-the-loop 可拒绝；服务端 MUST validate inputs/access control/rate limit/sanitize | E 的协议评估与安全 |
| [JSON Schema Draft 2020-12](https://json-schema.org/draft/2020-12) | Draft 2020-12 于 2022-06-16 发布；`prefixItems`、`$dynamicRef` 等 | D/E 的 schema 基础 |
| [RFC 6902 JSON Patch](https://www.rfc-editor.org/info/rfc6902/) | JSON Patch 标准（2013）| 低层变更表示 |
| [RFC 8785 JSON Canonicalization (JCS)](https://www.rfc-editor.org/info/rfc8785/) | canonical JSON 用于稳定 hash/签名 | revision/changeSet hash |
| [Manifold README](https://raw.githubusercontent.com/elalish/manifold/master/README.md) / [JS/WASM API 指南](https://manifoldcad.org/docs/jsapi/) | guaranteed manifold 三角网格；WASM 可在现代浏览器；支持布尔；Apache-2.0 per GitHub；npm `manifold-3d@4.0.0` `unpackedSize 841,432`/8 files（registry 查询）| 07 几何内核选型；A2 假设 |
| [OCCT overview (官方 git)](http://git.dev.opencascade.org/gitweb/?p=occt.git;a=blob_plain;f=dox/overview/overview.md) | OCCT 免费开源，LGPL-2.1 + OCCT exception；B-Rep/精度能力 | 07 备选 |
| [IfcOpenShell docs](https://docs.ifcopenshell.org/ifcopenshell.html) | LGPL-3.0-or-later；支持 IFC4x1/4x2/4x3 RC 等 | 07 / A5 |
| [Blender License](https://www.blender.org/about/license/) | Blender 是 GPL；分发二进制用 GPL v3+ | 07 许可风险 |
| [FreeCAD license(SPDX/copy) page](https://freecad.github.io/Website/de/dev/code/copyright/) | FreeCAD 源码 LGPL-2.1-or-later；GitHub 约 36.7k stars（API 实测）| 07 |
| [three.js LICENSE](https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE) | MIT | 07 |
| [glTF 2.0 spec](https://github.com/KhronosGroup/glTF/tree/main/specification/2.0) | Khronos glTF 2.0 规范存在；JSON+.bin | 04/07 |
| [SQLite R*Tree](https://sqlite.org/rtree.html) | R-Tree 可做 2D/3D 空间范围索引（最多 5 维，含辅助列）| 04/06 派生索引 |
| [SQLite FTS5](https://sqlite.org/fts5.html)、[SQLite JSONB](https://sqlite.org/src/artifact?name=ede3238186e3a90bb79d20b2a6a06d0f9429a38e069e9da0efbad0f2ed48b924&txt=1) | FTS5 全文；3.45+ JSONB（BLOB）| 04/06 缓存/索引备选 |
| [W3C JSON-LD 1.1](https://www.w3.org/TR/json-ld11/) | JSON-LD RDF 式语义；仅列为“不选”的替代 | 04 的“为何不用 JSON-LD 做真源” |

GitHub API 观测量（2026-12-20）：manifold stars 2517 / Apache-2.0；OCCT 3318 / LGPL-2.1；IfcOpenShell 3090 / LGPL-3.0；
FreeCAD 36729 / LGPL-2.1；three.js 121743 / MIT。**stars 只说明活跃度，不是质量判断。**
其他：npm `manifold-3d@4.0.0` unpackedSize 841,432 / 8 files；`three@0.187.0` 21,030,536 / 1277 files（registry 查询）。
（我们当前用 three r186，`vena-park/node_modules/three/package.json` 0.186.0）。

**没有取得/未验证的外部信息**：
- Blender Python API 文档站 `docs.blender.org/api/current/...` 返回 403（Cloudflare），本轮未读到正文；
  “`blender -b` 后台模式 + `bpy`”来自广泛公开文档但本轮未直接读到，列为待复核。
- Manifold 的 benchmark 数字（官方未给出可直接引用的独立基准）；必须 A2 自测。
- OCCT/IfcOpenShell 实际引入成本/包大小/性能——没有实测。
- Blender/OCCT 许可的最终合规结论需法务。

## J3. 待验证假设（与 06/07 对应）

| 假设 | 最小验证 | 判据 |
|---|---|---|
| base64 外置是最大的“轻量化”收益 | 本轮已量：83.5% → 去 base64 后 543KB/125KB(gzip) | 已达到；A1 再测正式 read-model |
| Manifest+L1 查询足够让 Agent 不看全量 | A1：10 个 query 任务统计 | 回答正确 & 读取 ≤50KB |
| Manifold 能嵌入现有构建做布尔 | A2-1 1 天 spike | 布尔后 manifold；确定性；<1s；<1MB |
| Blender headless 对 B01 可重复且尺寸正确 | A2-4 1 天 spike | 输出可对比；≤5cm |
| MCP 能让多个模型客户端调用一致 | A2-1：≥2 个 provider | 同 schema；5任务成功 |
| OCCT/IFC 的收益不抵现在成本 | 待 A5；或提前提需求 | 若明确需要再上 |
| 10 万对象规模下 SQLite derived index 必要 | A1-5 bench | 内存扫描 p95 > 50ms 才启用 |
| LLM 在 validator 下可可靠修改 | A2/A4 20 任务 benchmark | ≥70% 初次有效（阈值待商） |

## J4. 证据来源（内部）

- 恢复包（上一次）：`../项目恢复_2026-12-20/00_MASTER_CONTEXT.md`、`02_CURRENT_TECHNICAL_STATE.md`、
  `04_DECISION_LOG.md`、`06_CHATGPT_HANDOFF.md`、`90_HISTORICAL_USER_QUOTES.md`、`99_EVIDENCE_INDEX.md`。
- 旧路线（同一日、前一轮）：`../项目恢复_2026-12-20/03_TECHNICAL_ROADMAP.md`。
- 旧 Workbench round 1：`state/rounds/3DBUILD-20261220-01.json`；state plan r1（commit 4591580）；
  handoff branch commit 52082f8。
- 代码行号：`viewer/viewer.js:5746`(rebuild), `:6896`(window.__vena)、`:3390`(ensureHierarchy)、`:6647`(yp-spec api)、
  `viewer/build.mjs:206-220`(spec/out)、`:331`(yp-spec script)；`furnish_engine` 导出等。
- 旧测试记录：`../项目恢复_2026-12-20/99_EVIDENCE_INDEX.md` E-07/E-08；`regression/README.md`。

## J5. 本轮文件（交付物）与哈希

见本轮 Workbench L3 的 evidence 索引（含 diff.patch、git-log.txt、checks.txt 与 extraEvidence）。
`sha256sum` 由 Workbench `handoff_build` 写入 `state/rounds/3DBUILD-20261220-02.json` 的 `report_sha256`；
发布后在 `handoff` 分支的 `handoff/rounds/3DBUILD-20261220-02/`。

## J6. 开放式问题（UNKNOWN / 待验证）

- 精确 B-Rep/IFC 的需求是否真实存在（取决于 Human H-05）。
- 是否允许云端模型/哪些数据可离境（H-04）。
- 旧 `MAI_spec` 只 3 栋（文档提 7 栋）的真相。
- 在 M2 的 10 万对象下，当前内存/事务模型是否撑得住（A1 bench 才知道）。
- 如何衡量“设计质量好”而非仅合规（A4 的指标定义）。
