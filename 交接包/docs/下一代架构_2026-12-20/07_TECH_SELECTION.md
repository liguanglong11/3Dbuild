# G · 技术选型报告（内核 / 格式 / 索引 / 缓存 / Agent 接口 / 专业工具）

> 证据：**RESEARCH**（官方文档/GitHub，2026-12-20 访问）+ 本轮 VERIFIED 现状 + PROPOSED。
> 原则：**不因为流行/已用而选；不重复造成熟内核；不要为了小文件牺牲精度**。
> 外部结论都附链接；许可/版本可能变化，选型前复核 LICENSE 与版本。

## G0. 评审维度与权重（建议的初版权重）

| 维度 | 权重 | 说明 |
|---|---:|---|
| AI 可操作性（程序化 API、稳定的契约、可测试）| 30% | 这是第一目标，不是“UI 好不好看” |
| 精度/建筑表达力 | 20% | 参数化构件、布尔、精确尺寸、BIM |
| 性能/体积 | 15% | 大场景、增量、启动 |
| 许可/长期维护/社区 | 10% | 商用合法性、活跃度、可替换 |
| 与现有资产兼容 | 10% | 现 JSON/规则/回归/数据 |
| 迁移/集成成本 | 10% | 周/人；不要大爆炸 |
| 跨平台 | 5% | macOS/Win/Linux/browser |

## G1. 建模与几何内核比较

| 候选 | 是什么 / AI 可操作性 | 优点 | 局限 | 许可（RESEARCH）| 结论 |
|---|---|---|---|---|---|
| **three.js r186** | WebGL 渲染库 + 几何 primitive | 已有 7k 行 viewer、回归、浏览体验 | **不是 CAD/建模内核**；无布尔/无 B-Rep/无参数历史 | MIT（本地 LICENSE） | **保留为 view 层**；不称内核 |
| **Manifold** | 保证 manifold 三角网格的 C++ 库，JS/WASM API；布尔/变换/属性 | 快、稳健、可嵌入浏览器、小（npm manifold-3d@4.0.0 **unpackedSize 841,432 B**，8 files）| 仅三角形 mesh（非 B-Rep）；不提供建筑语义/参数化历史 | Apache-2.0（GitHub） | **首选精确 mesh 布尔后端（A2 验证）** |
| **OpenCASCADE OCCT** | 工业级 B-Rep/CAD 内核（NURBS、布尔、STEP 等）| 精度、工程通用；Python bindings（pythonocc 等） | 大、C++重、学习/集成成本高；浏览器端 WASM 会很大；API 复杂 | LGPL-2.1 + OCCT exception | **不做首个核**；有明确 B-Rep/STEP 精度需求时另做试验（A5）|
| **IfcOpenShell** | IFC 读写/检查（C++ + Python）| IFC4/4x3 解析支持；能出/读 IFC；BIM 行业接口 | IFC 非我们内部事实源；大规模 IFC 性能需测 | LGPL-3.0-or-later（docs）| **IFC 适配器（导出优先）**；不当 truth |
| **Blender (bpy)** | 全功能 3D 建模/渲染；Python 脚本 + 后台模式 | 布尔/细分/Geometry Nodes/渲染/大量技能；作为**离线 worker** 强 | 体量大、启动慢；状态/文件导向；GPL-3.0-or-later 合规；不是 web runtime | GPL-3.0-or-later | **离线复杂几何/高质量渲染 worker**（A2 spike）|
| **FreeCAD** | 开源参数化 CAD（Python console/宏）| 基于 OCCT；参数化零件/文档 | GUI/文档模型重，headless 自动化成本高；不如直接接 OCCT/IfcOpenShell | LGPL-2.1+ | **不优先**（A5 再看）|
| **自己写 B-Rep/CSG 内核** | — | 完全可控 | 远超团队规模的长期大工程，重复造轮子 | — | **否决（PROPOSED）** |
| 其他新兴（如 browser CAD via OCCT WASM / sketch/constraint 库） | — | 可能有前景 | 许可/成熟度/维护不确定 → 只列观察 | 需评估 | **观察**，不在 A1 引入 |

**综合推荐（2026-12-20）**：
- **A1/A2：Manifold 做布尔/精确 mesh 后端 + 参数化 semantic builder（自研）**；
- **Blender 作为离线 worker**（只在需要复杂 geometry/渲染的 job；独立进程，输出 glb/图片回来）；
- **OCCT/IfcOpenShell 只在“要 BIM 或精确 STEP/IFC”时再上**；
- **three.js 保留为交互预览**（无需替换；但要去除它承担的业务/状态中心角色）。
- 我们自研的“内核”是**语义内核（对象/关系/参数→ops）**，不是几何数学。

### 为什么不是“直接上 Blender 当内核”
- `bpy` 是 Python-first 的桌面应用 API；它擅长“脚本建模”，但**没有 AI 原生事务/校验/对象身份/版本**；靠 `.blend` 会锁死数据；
- GPL 合规复杂（分发 Blender 二进制/组合作品边界要法律服务）；
- 启动/内存重（`-b` 仍有数秒~），不适合每分钟几十次 tiny op。
- 但它的**能力**是母庸置疑的；作为 worker 值得。

### 为什么不是“直接上 OCCT 做全平台”
- 精度/工程表达世界最强，但**我们现在的数据/约束/规则/用户/UI 都不能承受一次性 B-Rep 化**；
  0→1 的目标是“设计探索 + 面积/量/价/动线”，不是施工图。**A5 再按需求触发**。
- 如果未来确定要“施工图级 BIM/STEP” → 建议单独立项走 B-Rep（先做 B01/B02 试点），不要慢慢长成两套内核。

## G2. 数据/索引/缓存/压缩选型

| 选项 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 单一 giant JSON（旧方案）| 简单、可读 | 83.5% base64；每次都全读；diff 噪声；无关系/修订 | **不淘汰**（可导出），但 non-core 降级存储；legacy adapter |
| **MBP 模块包（JSONL+hash assets）** | canary大小、可局部读写、diff/审计、可迁移 | 设计一个新协议要做 schema/migration/tools | **推荐**（04 草案）|
| SQLite 当 truth | 查询快、事务、SQL | 平台/并发/本地库文件；AI不方便读；schema改难 | ❌ 不当 truth；**可当 derived index / cache** |
| GLB/glTF 当 truth | 生态通用、3D查看器 | 无语义（只是几何/动画）；属性弱；不可当建筑事实 | ❌ 只作为**交换/派生** |
| IFC 当 truth | BIM 标准、外部互通 | 对“设计推理/小对象”过重；映射/约束复杂；工具生态重 | ❌ 目前只作为**交换**（A5）|
| SQLite R*Tree / FTS5 | 标准、单文件、成熟 | 需要派生索引维护；要在浏览器跑需 WASM | 首选 derived index（**可选**；A1 先 benchmark 是否必要）|
| 自研内存索引/倒排 | 轻，Demo 快 | 大项目性能/排序/全文难 | A1 可为起点；超过阈值再用 SQLite |
| JSON Patch RFC 6902 / Merge Patch 7396 | 标准化、易校验 | 细粒度 patch 可能 fragile | 用作**低层变更表示**之一；高层为语义 ops |
| JSON Canonicalization RFC 8785 | 稳定 hash/签名 | 需统一数字/转义 | 用于 revision/changeSet 哈希（选择项）|
| gzip/zstd | 成熟、免费 | 解压需要；浏览器支持 zstd 不普遍 | 归档用 gzip/zstd；浏览器内可 store/deflate |
| FlatBuffers/MessagePack/CBOR | 二进制更快/小 | 需要跨语言 schema 工具；AI难读 | 不优先；**保留作高性能 geometry/通信可选项** |

**推荐组合**：
- canonical: JSONL (UTF-8, 人/AI readable) + JSON schema
- assets: SHA-256 内容寻址的二进制原文件
- geometry cache: glTF-compatible binary（可选 `EXT_mesh_manifold` 在 A2 评估）
- index: derived SQLite (FTS5+RTree) + in-memory fallback
- 变更：semantic ops (definition) + JSON Patch (low-level)；hash canonical
- interchange: glTF 2.0（视觉）; IFC 4.3（BIM，A5）
- 压缩：归档 gzip/zstd；交付 `.mbpz`

## G3. Agent 接口 / 协议比较

| 选项 | 特性 | 结论 |
|---|---|---|
| **MCP**（Model Context Protocol，官方规范 2026-07-28）| JSON-RPC 2.0；`tools/list` + `tools/call`；inputSchema/outputSchema；structuredContent；`isError`；resources；模型无关、客户端多种 | ✅ **暴露层适配器**；读取工具/资源字段；我们**加交易语义**在自己的 ops 上 |
| OpenAI/Anthropic/DeepSeek “function calling” | 每家 JSON schema 略不同；模型端调用 | 由各 provider adapter 从我们的 schema 生成，不写死 |
| 自研 stdio JSON-RPC 工具服务 | 可控、最小 | 与 MCP 兼容（MCP 本身就是 JSON-RPC）；保留内部 core |
| gRPC/Proto | 性能强、强类型 | 浏览器/LLM 生态不友好；A5 若有服务端需求再议 |
| REST/OpenAPI | 稳定服务、强文档 | 不替代 Agent tool 语义；可另作公共 API |
| 浏览器自动化/截图点击（Computer Use） | 不用改集成 | ❌ **禁止作为主路线**（脆弱、无事务、不精确）|

**推荐**：核心 = **typed tool registry**（JSON Schema 2020-12 定义，版本化）→ 生成 CLI + JSON-RPC/MCP + 文档。
让 `tools/list` 的 tool 描述本身来自 registry（避免两处写作/漂移）。**MCP 不是我们的产品，是入口之一**。

## G4. 渲染 / 实时查看

- 继续 **three.js r186**（MIT；本地已用/回归齐）；用 derived render meshes/LOD。
- 现有 `MAIBuild.html` 单文件 + 离线是交付特色；保留为“评审/交付 viewer”，不再充当唯一事实/操作中心。
- WebGPU：**以后再看**（A5）；先不引，避免破坏兼容/回归。
- 高质静帧：Blender worker（可选）或 browser screenshot；不成为交互主链路。
- 不要将 mesh 结果当 truth（见 04）。

## G5. CAD/BIM 输入与专业工具

| 能力 | 候选/推荐 | 说明 |
|---|---|---|
| DWG | 已有 Linux LibreDWG (GPL) 用于前史；跨平台需重编/容器/替代；**先用 DXF+ezdxf** | 许可/跨平台需复核；A4 再计划 |
| DXF | **ezdxf** (MIT? PyPI) — 已在旧 docs 使用 | 读取/写 DXF 的成熟 Python 库 |
| IFC read/write | **IfcOpenShell** | 只在 A5，先导出 |
| 3D 交换 | glTF 2.0/GLB + Khronos 扩展；glTF 2.0 是公开标准 | 现有 GLTFLoader/Exporter |
| 点云 | Open3D/PDAL (研究) | A4+；先用 trimesh/PIL |
| 交通/人流 | 先图/宽度/容量模型（自研，轻）；模拟（AnyLogic/Pathfinder/自研 agent）A3 评估 | 不要买大型 sim 未经验证 |
| 造价 | 自研量价模型 + 客户价库；计价规范需本地说清楚口径 | 已有 schedule/单价表为雏形 |
| LLM/VLM | 模型无关网关；本地/云混合；测 quality/cost/latency | 不自己训大模型 |
| 图像/视频 | 现有视觉模型工具 + 外部 API | 数据隐私与可追溯；证据链自研 |

## G6. 推荐组合（一句话）

> **MBP（自研语义内核）+ MOP 操作协议（自研，MCP 适配）+ 领域 solver（自研复用现有规则）+ Manifold（精确 mesh bool）+
> Blender worker（复杂/高质）+ three.js（交互视图）+ SQLite（派生索引，可选）+ glTF/IFC（交换）+ 模型网关（可换）**

备用路线：
- **B-1 “精度优先”**（如果 Human 确认要 BIM/施工级）：把 OCCT/IfcOpenShell 提前到 A2 的主试验；MBP 仍保留 truth（IFC 是外部交换）。
- **B-2 “最小改写”**（如果资源少）：先不做 Manifold/Blender，只做 MBP/ops/检索/验证，几何继续用旧 viewer 的 helper；
  这条路能先得到“AI 能改且能验”的闭环，但复杂几何能力会慢。**推荐先从 B-2 起步，A2 后插入 Manifold**。
- **B-3 “全部买/用现成”**：直接靠 Blender/Revit 脚本——不能解决 AI 事务/验证/数据模型，**不推荐**。

## G7. 许可/合规注意（非法律意见）

- three.js MIT：保留 LICENSE 即可。
- Manifold Apache-2.0：保留 NOTICE/LICENSE、标改动（若改）。
- OCCT LGPL-2.1 + OCCT exception；**链接/分发注意 LGPL 义务**（特别是专有）；用进程隔离/动态链接仍需审查。
- IfcOpenShell LGPL-3.0-or-later；同上。
- Blender GPL-3.0-or-later：若捆绑分发，需遵守 GPL（可提供源码/许可证）；作为独立进程调用/用户自装可降低风险；**A2 起要法务确认**。
- FreeCAD LGPL-2.1+.
- 文档/规范的引用：glTF 规范 CC-BY-4.0（其 README 标注）；MCP 为公开规范；不照抄受版权文本。

## G8. 结论与待验证假设（不是选型已批准）

| 假设 | 最便宜验证 | 通过判据 |
|---|---|---|
| Manifold WASM 可嵌入现有构建并做墙洞布尔 | A2 spike: 1 面墙 + 1 窗口 | 结果 manifold、确定性、<1MB、<1s 典型 |
| Blender headless 能在 mac 上批处理 B01 样例 | A2 1 天 spike | 可重复输出、尺寸核对≤5cm、可接受时间 |
| OCCT 的引入成本>收益（现在） | 只读 API/社区 + 1 个 demo | 若 demo 可在 A5 之前出现清晰需求再上 |
| MCP 适配器能让多种 LLM 直接操作 | A2 用 2 家 provider/1 local model 跑 5 个任务 | ≥2 家工具调用成功；同一 schema |
| SQLite derived index 有必要 (>10k) | A1 benchmark | 内存扫描 p95 > 50ms 才引入 |
| 模型无关网关能控制成本 | 计费记录/中转 | token/cost 可观测，切换 provider 不换工具 |

> **以上选型不构成“已替换 Three.js/Blender”的授权**。A1 只做小范围原型的授权请求见 09。
