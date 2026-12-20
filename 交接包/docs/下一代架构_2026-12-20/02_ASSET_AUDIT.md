# B · 现状审计（真实资产 / 能力缺口 / 技术债务）

> 本轮 **VERIFIED**（2026-12-20 再查）：`main = 4fc0819`（213 commits），本地 HEAD 相同；working tree 仍 469 项脏（11 M + 458 ??，全部未动）。
> 上一轮完整审计：[`../项目恢复_2026-12-20/02_CURRENT_TECHNICAL_STATE.md`](../项目恢复_2026-12-20/02_CURRENT_TECHNICAL_STATE.md)。本节只重列与“下一代架构”相关的证据。

## B1. 当前系统事实（先读这三张表）

### B1.1 交付物

| 物件 | 现值 | 证据 |
|---|---|---|
| `交接包/MAIBuild.html`（公版） | 3,279,578 B | 本轮 stat |
| `项目产物/MAIBuild-vena.html` | 6,974,745 B | 同上（本轮因并行改动有 uncommitted 版本） |
| 维纳乐园规格 JSON | **3,695,082 B** | json.load 实测 |
| `viewer/viewer.js` | **7,102 行 / 377,020 B**，单一 IIFE | wc |
| `furnish_engine.mjs` | 1,434 行 | wc |
| `viewer/build.mjs` | 407 行 | wc |
| `regression/run_all.sh` | 12,346 B；--fast 7 道闸门 | 本轮重跑 PASS（上一轮记录）|
| 提交 | 213 commits；main=`4fc0819`；无 tag | git |
| 工作区 | 469 行 dirty（11 已修改 + 458 未跟踪）| `git status --porcelain` |

### B1.2 数据规模（本轮实测）

- 维纳乐园：9 建筑 / 17 层 / 51 房 / 房内摆件 987 + 园区摆件 350 = **1337**；在用类型去重 46；
  模板 12；材质 22；4 风格包；13 张设计卡；6 功能模板；48 家具尺寸。
- `新项目/out/MAI_spec.json`：3 建筑（B01/B02/B03）· 5 层 · 14 房间（此前文档曾说 7 栋 → 记录差异，待用户澄清）；无摆件。
- `砚坪乐/out/砚坪乐_渲染器规格.json`：3 建筑（Z06/Z07/Z09）· 123 园区摆件 · 有 `园区构件`（地形/平台/楼梯）。
- 三套共址项目共用 `园区→建筑→楼层→房间→摆件` 五级 schema 与本渲染器；**内容独立**。

### B1.3 数据体积的真相（最重要的一条，本轮新量）

| 项 | 字节 | 占比 |
|---|---:|---:|
| 原 JSON | 3,695,082 | 100% |
| 其中 base64 GLB 摆件（2 条：`p1-nhzs` 2,891,100 + 1 条 194,588）| **3,085,688** | **83.5%** |
| 去除 base64 后的 JSON（minified, ensure_ascii=False）| 543,008 | 14.7% |
| 去除 base64 后 gzip(9) | **125,039** | 原 JSON gzip 2,224,714 的 5.6% |

- 3.70MB 里的 2.89MB 是 **B1 三层的一件「青瓷梅瓶」GLB 的 base64 字符串**。
- 这说明：**当前“又大又慢”的主要原因是内嵌二进制资产，不是语义数据多**。  
  去除后根级结构/对象语义只有 ~543KB（可再压缩到 125KB）。
- 读取/解析实测（Node 20.19.5，M1，冷盘）：`readFileSync` 2ms，`JSON.parse` 13ms，连续 3 次 parse 29ms，`JSON.stringify` 9ms → **解析不是瓶颈**；
  真正的成本是渲染构建、几何生成与大对象传输（本轮未重新测 first-frame）。
- 因此性能架构的第一刀不是“换数据库”，而是 **assets 外部化 + 内容寻址 + 按需读取 + 增量计算**（详见 04/06）。

## B2. 现有代码架构（实际）

```
交接包/
  viewer/viewer.js  (7,102 行)  — three.js r186 场景构建 + 全部 UI + 交互 + 导出
  viewer/build.mjs  (407 行)   — 把 three/GLTFLoader/GLTFExporter/addons/规则/引擎/工具/spec 内联成单 HTML
  furnish_engine.mjs (1,434)   — 纯 JS 同构：陈设/规则/几何判定
  furnish_rules.json 34,807 B   — 4 风格 / 13 卡 / 6 功能模板 / 48 尺寸
  asset_registry.json 16,716 B  — 46 素材 / 6 缺口 / 48 单价
  tools/ (24 项)               — audit, schedule, park_*, spec_coverage, spec_diff, 等
  regression/ (10 headless + 4 py + baselines) — 快闸门 + 26 机位 + orient
  维纳乐园_园区规格.json 3,695,082 B
新项目/tools/ 74 个 py + out/
砚坪乐/tools/ 28 个 py + out/
state/, handoff/, AGENTS.md    — 本轮前的 Workbench 元数据
```

**调用关系**（实读代码）：
- `build.mjs` 内联 `three.core/three.module`、GLTFLoader/Exporter、vendor addons、`furnish_rules.json`、引擎、`tools/schedule`/`audit`/`park_tools`（IIFE），最后内联 `viewer.js` 与可选 `--spec`。
  `--spec=… --out=…` 才生成项目产物；默认公版不内嵌规格。
- `viewer.js` 运行: `loadFromFile → rebuild(spec) → disposeScene() → buildScene(spec, glbMap) → buildBuilding/buildRoom/buildProps/... → renderFrame()`。
- **`rebuild()`（viewer.js:5746）每次都 `disposeScene()` 后全场景重建**；`collectPropGLBs(spec)` 也全量遍历、GLB 全量解析；
  → 每次面板改参数都重造整个场景（当前 1337 件规模可接受，但对“大型项目/每秒多次 AI 改”不成立）。
- `window.__vena` 测试钩子（viewer.js:6896）：loadFile/focusTo/renderFrame/setFX/furnish/exportGLB…（大量 read/execute）；
  所有 UI 状态仍是模块内全局可变 JS 变量。
- `viewer.js:3390` `ensureHierarchy` 允许旧格式迁移；`viewer.js:6647` 起 `/api/yp-spec` 做砚坪乐“存回服务器”；
  `build.mjs` 把内嵌 spec 放入 `<script id="yp-spec" data-hash=...>`（sha256 前 16 位）；`tools/gen_landing.mjs` 读它做产物校验。
- 数据管线：`新项目/tools` 74 个 py、`砚坪乐/tools` 28 个 py（DWG/DXF→site→placement→构件→GLB→立面/造价）；
  当前 Mac `.venv` 只有 Pillow、zstandard；numpy/ezdxf/trimesh 缺；`libredwg` 是 **Linux x86-64 ELF**（86MB/66MB）。
- 发布：`tools/publish_all.sh` → `viewer/build.mjs` → `gen_landing.mjs` → 复制 `发布/` → `tools/deploy_web.sh`；
  `projects.json` 里 martins 规格路径仍 `/root/3D建模/...`（Mac 不存在）；`发布/manifest.json` 是 12-09 旧数据；公网 3 URL 404。
- **测试**：`regression/run_all.sh --fast` 7 道闸门（本轮前 12-20 16:23 PASS）；
  26 张主像素图 + 108 朝向数值 + 14 orient 像素（12-17 mac-arm64 终验 PASS，最大 0.419% 噪声；跨后端差已解释）；
  `node --check` 12 个 JS 通过；无 unit test runner / 无 CI / 无 schema validator / 无性能基准。

## B3. 以“AI 原生平台”标准看，当前缺口（不是否定旧成果）

| 能力 | 现状 | 差距 |
|---|---|---|
| 机器可读的完整语义 schema | 字段名覆盖检查（`spec_coverage` 近似法）+ 文档；无 JSON Schema/版本 | **阻断**：AI 无法可靠地知道哪些字段、何单位、何关系 |
| 对象身份/关系/约束 | 数组嵌套；无全局 ID 规范（只有 `id` 字符串）; 无 relation 模型 | 不能做依赖检查/影响分析 |
| 操作协议 / 事务 | `window.__vena` 函数 + UI 隐式状态；无 preview/commit/版本 | **阻断**：AI 不能安全改数据 |
| 修订/撤销/并发 | 内存 undo（50步）；无 revision/分支/并发 | 无法审计、比较方案、回退 |
| 按需读取 | 整个 JSON 必须读入；全量 rebuild | 大型项目/token 成本不可接受 |
| 领域能力边界 | 矩形房间；无真布尔；无商业业态/人流模拟；成本是粗估 | 无法支持“商业综合空间”闭环 |
| 多模态输入 | 照片 SOP 靠人读图；CAD/GLB 的 Python 工具离线存在但 Mac 不可复现 | 不能“资料进→结构化事实”自动/可追溯 |
| 资产隔离 | base64 内嵌 spec 里（83.5% 体积）| 无法去重/版本化/共享 |
| 测试 | 只有截图回归；无单元测试/几何不变量/契约测试 | 改动不可证明；AI 改更不可信 |

## B4. 资产分类（A 直接保留 / B 保留升级 / C 替换 / D 外部 / E 新增）

### A. 直接保留（作为能力/领域资产，不要丢）

| 资产 | 为什么 |
|---|---|
| `维纳乐园_园区规格.json` / `新项目/out/MAI_spec.json` / `砚坪乐_渲染器规格.json` | 三套真业务数据；本轮**不动**；是回归/迁移/验收基准 |
| `furnish_rules.json` 的**规则语义**：4 风格包、13 张卡、6 功能模板、48 家具尺寸、6 常识规则 | 已试错沉淀的设计知识，v2 要迁语义而不是重编 |
| `asset_registry.json`：46 素材 / 48 单价 / 6 缺口 | 成本数据的口径来源 |
| `props/` 6 个 GLB + 6 风格变体 + 12 个 `摆件模板库` 模板 | 可复用的资产来源 |
| `docs/规格字段_结构.md`、`砚坪乐/照片1比1还原SOP.md`、`docs/数据落地缺口_2026-12-07.md` | 字段语义/流程方法/踩坑 |
| `regression/` 的 26 机位、orient 108、权重与基线策略 | **可以作为验收辅助**（未来结构与视觉验收的一部分） |
| 旧恢复包 00–06（产品/决策/边界/历史用户原话） | 产品决策与需求的真来源 |

### B. 保留但必须升级

| 资产 | 升级方向 |
|---|---|
| `viewer/viewer.js` | 拆模块 + TS；**UI 变成 Agent API 的一个 client**；移除“UI/状态/数据逻辑”混写；保留 three.js 交互渲染 |
| `furnish_engine.mjs` | 语义迁到 MBP 的 domain ops；几何判定同源继续；公式求值器 → 真实约束/求解层（可保留旧规则兼容） |
| `维纳乐园_园区规格.json` 格式 | **legacy adapter 读入**；不立即迁移；后续 `mbp import` 后 byte/diff 可对；导出可回旧格式 |
| `regression/` | 保留像素；**新增单元/属性/契约/性能 test**；把“截图是主门”变“多门之一” |
| `tools/spec_coverage.mjs` | 从字段名近似→schema 类型/显式 cunsume 声明 + CI |
| `tools/park_tools.mjs` / `schedule.mjs` / `audit.mjs` | 提取 domain service；作为 MOP 高级工具（先只读） |
| `viewer/build.mjs` | 保留单 HTML 交付（评审用）；构建换成 esbuild bundle（本轮不动） |
| `projects.json` / publish | 去绝对路径；统一 registry；解耦 maicut 8902（本轮不动） |

### C. 需要替换 / 淘汰（不是现在做）

| 现状 | 换成 | 理由 |
|---|---|---|
| giant JSON + base64 资产内嵌 | **MBP 模块包 + 内容寻址资产** | 83.5% 体积是 base64；冗余/跨项目重复 |
| `viewer.js` 7,102 行全局状态 + 每次 `disposeScene()` 全重建 | 模块化 + revision + dirty/incremental rebuild | 无法支撑 AI 高频改；无法测试 |
| `window.__vena` 私有函数作为“AI 接口” | **typed Operations Protocol** | 不稳定/无校验/无事务；UI 与数据逻辑耦合 |
| `/root/3D建模/...` 绝对路径、Linux x86 ELF、不在 lock 的 Python 依赖 | 相对路径 + 统一 CLI + 可复现环境 | Mac 上不可复现（见上一轮 02）|
| `report`/README 里的过期数字（v43、46 生成器 等） | 从 live schema/bench 生成 | 无法作为决策依据 |
| 手工 `cp` 到 `maicut/web` 的发布耦合 | 独立部署/CI（后续） | 公网 404、角色断言历史踩坑 |

### D. 暂时保留为外部工具

| 工具 | 角色 |
|---|---|
| **three.js r186**（MIT） | 交互预览（保留，不叫“内核”）|
| **Manifold**（Apache-2.0，WASM） | 首选精确 mesh 布尔（验证中，见 07）|
| **Blender**（GPL-3.0-or-later） | 复杂几何/高质渲染 headless worker（不在 runtime）|
| **OCCT**（LGPL-2.1+exception） | 只有在需要 B-Rep/STEP 精度时接（别现在）|
| **IfcOpenShell**（LGPL-3.0-or-later）| IFC 导入/导出（别当事实源）|
| **开源 DWG/DXF 工具、ezdxf** | CAD 读取；Mac 需要修环境 |
| **LLM/VLM/3D 生成模型** | 通过 provider 无关的网关；不把产品绑死某个模型 |

### E. 需要新增（本轮的 PROPOSED 设计对象）

1. **MBP 项目协议**（manifest / entities / relations / constraints / evidence / revisions / assets / derived）
2. **Project Kernel** 库（read/query/validate，无 UI）
3. **MOP（MAIBuild Operations Protocol）**：原子/组合/任务工具 + preview/commit/undo + error/limits
4. **Validator/Rule Engine**：schema + 关系/约束 + 几何 + 设计规则，可机器读的 report
5. **索引/检索**：manifest、query、R-tree、FTS5、依赖/影响分析（derived, disposable）
6. **Provenance**：source/assertion/confidence 的每字段可追踪
7. **Benchmark 套件** + 指标
8. **Agent planner/eval loop**（后置）
9. **迁移/兼容层**：legacy JSON ↔ MBP，**只读双跑**开始

## B5. 关键债务、风险（从架构角度）

| # | 债务 | 影响 | 本轮建议 |
|---|---|---|---|
| 1 | **没有“项目事实源”的强 schema**，只有 docs+近似检查 | AI 无法安全知道语义 | A1 的 MBP schema + validator |
| 2 | **对象 ID 不是全局稳定契约**（列表中定位；id 字符串靠约定） | 引用/增量/回滚不可靠 | ID 规范（ULID/稳定 ref）+ 引用完整性测试 |
| 3 | **全量 rebuild**：改一个值即 `disposeScene`+重建（viewer.js:5746） | 无法支撑频繁 Agent 迭代 | dirty graph + incremental（A1→A2）|
| 4 | **无事务**：改坏不可回退/并发覆盖 | 不能授权 AI 改数据 | change set + baseRevision + preview/commit |
| 5 | **资产内嵌 base64**（占 83.5%）| 文件大/重复/版本膨胀 | content-addressed assets，spec 只存引用 |
| 6 | **无单元测试/CI**；截图回归跨机不稳 | 架构变动无安全网 | 新 kernel 单测 + contract tests + CI |
| 7 | 规则/几何自写，无 kernel | 非矩形/真布尔做不了 | Manifold pilot；Blender worker；OCCT 后置 |
| 8 | `新项目/ MAI_spec` 只 3 栋（文档早说 7）; 数据 provenance 不完整 | 业务事实不清 | 不在本轮解决；flag 给 Human |
| 9 | 公网 404 + manifest 旧 + `/root` 路径 | 交付链不可信 | 单列整改，不进架构主线 |
| 10 | 469 项脏工作区（11M+458??） | 可能被覆盖/丢失 | **本轮绝不动**；A1 前由人决定归档策略 |

## B6. 本轮的“不改变”声明

- 本轮**没有**修改 `viewer/viewer.js`、`furnish_engine.mjs`、`维纳乐园_园区规格.json`、任何 `新项目/out/`、`砚坪乐/out/`、baselines 或生产配置。
- 本轮的改动只会是 `交接包/docs/下一代架构_2026-12-20/` 新文档 + Workbench state/handoff + 文档级入口。
- 上一轮存在的 469 项 dirty 仍全部原样；没有 `git clean`, `reset --hard`，也没有替别人提交。
