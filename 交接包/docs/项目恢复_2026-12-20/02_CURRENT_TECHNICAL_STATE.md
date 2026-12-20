# 02 · CURRENT TECHNICAL STATE（真实代码架构 / 技术栈 / 实现与测试状态）

> 审计冻结：`master @ ffd5a82`（2026-12-20）

>
> **2026-12-20 晚追加**：GitHub 远端 <https://github.com/liguanglong11/3Dbuild> 已建立；Project Workbench 已接入。
> 文中「未配置 remote / 未接 Workbench」是审计当时（`ffd5a82`）的事实，现已补建。
> 审计方式：读代码 + git + 本轮实跑（`--fast`、schedule、audit、node --check、JSON 解析）+ 2026-12-17 全量终验记录。
> 证据等级：见 [README.md](README.md)。**代码存在 ≠ 测试通过 ≠ 实际可用**——本文件分三列判断。

## 1. 审计环境（VERIFIED，2026-12-20）

| 项 | 值 |
|---|---|
| 机器 / OS | Apple M1（arm64），macOS 27.0.1 |
| 工作区 | `/Users/wang/projects/3D建模` |
| node | v20.19.5 |
| playwright | 1.65.1；浏览器 `../.pw-browsers`（chromium-1255 / chromium_headless_shell-1255）|
| three | r186（0.186.0，`vena-park/node_modules/three`）|
| Python | 3.9.6；`.venv` 仅 **pillow 11.3.0、zstandard 0.25.0**（pip list 实查）|
| 其它运行时 | 静态服务 8937（python http.server）+ 截图接收 8938（`regression/shot_server.py`）|
| 未装/缺失 | **numpy / matplotlib / trimesh / ezdxf / shapely**（导入全部失败）；`新项目/tools/libredwg/dwg2dxf` 是 **x86-64 Linux ELF** |
| 绝对路径 | `projects.json` 里 martins 的规格路径仍是 `/root/3D建模/新项目/out/MAI_spec.json` → Mac 上不存在 |
| 公网 | `https://fnos-nas-1-2.tail2b10a6.ts.net/MAIBuild.html` 等三条链接 2026-12-20 `curl` → **HTTP 404**（DNS 可解析） |

## 2. 技术架构（当前基线）

```
                       ┌──────────────── 数据层（唯一事实）────────────────┐
                       │ 维纳乐园_园区规格.json 3,695,082 B / sha256 69c7f89b… │
                       │ 顶层：文件说明 坐标系 全局建模规则 园区 门窗         │
                       │       材质表 数据来源与置信度 摆件模板库            │
                       │ 园区.建筑<9>.楼层<17>.房间<51>.摆件 987             │
                       │ 园区.摆件 350 → 共 1337；类型 46 种；模板 12        │
                       └────────────────────┬──────────────────────────────┘
                                            │
   furnish_rules.json 34,807B ──┐           │        asset_registry.json 16,716B
   (维度12/约束6/模板6/卡13/风格4)│           │        (素材46/缺口6/单价48)
                                ▼           ▼                 ▼
   ┌──────────── furnish_engine.mjs 1,434 行（纯 JS，node/浏览器同构）───────────┐
   │ planFloor / apply* / 布局算子 / 卡片 / 五通道 / 几何判定 TOLERANCE…        │
   └───────────────┬───────────────────────────────────────┬───────────────────┘
                   │ 写回 eng- 摆件/材质字段               │ 浏览器 window.FurnishEngine
                   ▼                                       ▼
   viewer/build.mjs (407行)  ── 以内联方式拼成一个 HTML ──>  MAIBuild.html (3,279,578B, sha256 f4298a8e…)
   ├─ 内联 three core+module（import→解构 / export→return / IIFE）               │
   ├─ GLTFLoader + GLTFExporter + BufferGeometryUtils                             │
   ├─ vendor three addons（postprocessing / shaders / environment 等，见 MANIFEST）│
   ├─ furnish_rules.json / asset_registry / 引擎 / 清单同构 / 体检 / park_tools   │
   └─ viewer/viewer.js 7,102 行（正源）──> 浏览器：WebGLRenderer + 四层下钻 + 面板 │
                   ▲                                                               │
                   │  py 工具（新项目/砚坪乐）→ schema JSON → 同上               │
                   ▼                                                               ▼
   回归：run_all.sh（快=7闸门/全量=26像素+orient）── Playwright headless Chromium (Metal)
          capture.js 在页内 readPixels → shot_server 8938 → regression/tmp/*.raw
          diff.py / orient_matrix/check.py 比 baseline*/（Linux / mac / mac-arm64 三套）
```

### 2.1 各层技术栈（VERIFIED）

| 层 | 技术 | 说明 |
|---|---|---|
| 前端 | **原生 JS（无框架）**，单 HTML 内全部 IIFE | `viewer/viewer.js` 7,102 行；`window.__vena` 测试钩子（L6896）|
| 3D 引擎 | **three.js r186**（`vena-park/node_modules/three`，裁剪包+官方 r186 vendor addons）| 自写几何 helper（extrudePolygon / wallPanelGeometry / gableRoofGeometry / hipRoof…）|
| 渲染 | WebGLRenderer；MeshStandardMaterial PBR；ACES toneMapping；PMREM 环境光；GTAO；选择性 Bloom（layer）；OutputPass；阴影 | 见 `PROJECT.md` §五、`regression/README.md` v25+ |
| 几何建模内核 | **无第三方内核**：自写参数化几何 + three 的 Extrude/Shape/Lathe 等；无布尔/CSG/NURBS | `viewer.js` L12–1026（基础几何/建筑）；`PROP_GENS` L1653 |
| 陈设/规则 | 自写 `furnish_engine.mjs` 布局求解器 + 自写微型公式求值器 | 无外部依赖；node CLI + 浏览器同构 |
| 后端 | **无产品后端**。只有开发用静态服务器 + 截图接收 + Playwright 驱动 | 公网发布靠 MAICUT 项目的 static server（`maicut/web`，8902 端口，文档所述）|
| 数据存储 | JSON 文件（规格/规则/素材）；浏览器 localStorage 只存面板折叠状态；撤销栈在内存 | `viewer.js:3431` localStorage；无数据库 |
| 文件 I/O | File API / 下载；`__vena.loadFile(File)`；`exportGLB`；`/api/yp-spec`（砚坪乐用户修改）| |
| AI | **Tripo API（外部，创建期）** → GLB → `glb2tpl.py` → JSON 模板；运行时不调用 | `docs/AI生成通道_立项.md`，12 个模板；无 API 代码/密钥入库 |
| 测试 | Playwright headless + 站内 capture.js + Pillow diff + 1280×720 PNG 基线 | 无 jest/vitest 等单元测试框架 |
| 依赖 | npm：仅 playwright；Python：Pillow 等（当前残缺）；three 源码在 `vena-park/` | `package.json` 只有 playwright ^1.65.1 |

### 2.2 数据模型（规格 JSON）

- **五级结构**：`园区 → 建筑<id> → 楼层[] → 房间[] → 摆件[]`，另有 `园区.摆件`（户外）、
  `园区.场地`、`园区.园区构件`（砚坪乐）、`门窗.记录[]`、`材质表{}`、`全局建模规则{}`、
  `数据来源与置信度{}`、`摆件模板库{}`。
- 建筑字段（实查）：`轮廓多边形_m / 包围盒_m / 墙底标高_m / 檐口标高_m / 楼层 / 墙身材质 / 层数 /
  屋面 / 楼板标高_m / 平面尺寸_m / 未录入立面 / 结构`。
- 摆件记录常见字段：`id/类型/名称/位置[3]/旋转/尺寸/颜色/参数{...}`，可带 `材质覆盖`、`空间材质`、
  `托管: 手工|引擎`、`数据`（AI 溯源）。
- 数据统计（本轮 `python` 实查）：9 建筑 `A,B,B1,C,C1,D,E1,E2,F` · 17 层 · 51 房 · 房内 987 件 ·
  户外 350 件 · 合计 **1337** · 在用的 `类型` 去重 **46** · `摆件模板库` **12** · `材质表` **22**。
- `furnish_rules.json`：`维度通道` 12 · `全局约束` 6(+说明) · `设计模式卡片` 13 ·
  `风格包` 4（极简 / 中式园林 / 日式侘寂 / 赖特草原）· `家具尺寸` 48 · `灯具光源` 5 ·
  `常识规则库` 6 套 · `朝向语义` 7。
- `asset_registry.json`：`素材` **46**、`缺口` **6**、`单价表.单价` **48**。

> **注意**：规格 JSON **没有 `schemaVersion` / `$schema` 字段**（顶层键实查）；
> rules/asset_registry 有 `schema版本`（rules=1 / asset_registry=3）。→ 迁移/兼容风险（见 §7）。

## 3. 模块清单与真实实现状态

### 3.1 主链模块（本轮读过 / 语法检查过）

| 路径 | 行数 | 作用 | 状态 |
|---|---:|---|---|
| `viewer/viewer.js` | 7,102 | 渲染器正源：几何/材质/摆件/层级/面板/编辑/导出/后处理 | ✅ `node --check` 通过；上一轮构建/回归通过 |
| `viewer/build.mjs` | 407 | 构建：three 内联、addons、loader/exporter、规则/引擎/工具、spec 选项 | ✅ 构建出 3,279,578 B 公版 |
| `furnish_engine.mjs` | 1,434 | 陈设/规则引擎（同构），导出判定函数 | ✅ 语法通过；14 层 apply 0 告警（本轮快闸门）|
| `furnish_rules.json` | 34,807 B | 4 风格/13 卡/6 模板/48 尺寸 | ✅ json.load 成功 |
| `asset_registry.json` | 16,716 B | 46 素材/6 缺口/48 单价 | ✅ |
| `tools/schedule.mjs` | 333 | 清单 5 表 (+06 室外构件/07 结构构件) | ✅ 本轮跑：1337 件 / 7706.61 m² / 96.9–256.1 万元 / 写 7 个 CSV |
| `tools/audit.mjs` | 426 | 体检（室内+户外） | ✅ 本轮跑：**高 0 / 中 0 / 低 92**（79 相邻设计、10 动线受阻、3 窗墙比）|
| `tools/park_tools.mjs` | 359 | 总平面/边界/台阶/归一化纯函数（CLI+浏览器共用）| ✅ 语法通过；未本轮跑 CLI |
| `tools/park_plan/edge/steps/normalize.mjs` | 19–21 | 薄壳 | ✅ 存在 |
| `tools/spec_coverage.mjs` | 93 | JSON 有字段但消费方不用 → 未登记缺口 | ✅ 本轮：196 叶 / 59 未消费（元数据 30、烘焙 26、允许 3、**未登记 0**）|
| `tools/spec_diff.mjs` | 196 | 版本差异（文本/JSON/HTML）| ✅ 存在；未本轮跑 |
| `tools/check_orientation.mjs` | 75 | FRONT↔注册表一致性 | ✅ 本轮：48 类型 0 问题 |
| `tools/test_ownership.mjs` | 38 | 托管契约自测 | ✅ 本轮 PASS（见快闸门）|
| `tools/prop_quality.mjs` | 99 | 摆件质量度量 | ✅ 存在 |
| `tools/glb2tpl.py` 等 | — | GLB→模板（rev/box-v3）| 🔶 存在；本轮未跑（Mac Python 依赖）|
| `regression/run_all.sh` | 12,346 B | 全量/快闸门 | ✅ 本轮快闸门 PASS；12-17 全量 PASS |
| `regression/headless/*.mjs` | 10 个 | Playwright driver / capture 驱动 / 探针 | ✅ 本轮 `orient_numeric` 跑（fast）|
| `regression/shot_server.py` | 1,733 B | 8938 写 raw | ✅ 本轮服务自检 |
| `regression/capture.js` / `orient_matrix/capture_orient.js` | 4,790 B / — | 页内读回 | HARNESS_REPORTED（本轮未手验）|
| `docs/*.md` 等 | — | 文档 | 部分过期，见 §8 |

### 3.2 viewer 关键入口（行号为 2026-12-20 HEAD 文件）

- `buildBuilding` L260（建筑/墙/门窗/屋面）；`roomGeoms` L764；`buildRooms` L939；`buildSite` L1047。
- 基础几何 helpers L12–190；`PROP_GENS` L1653；`genByName` L2553；`tplGen` L2563；`GEN_FRONT` L2589。
- `buildProps` L2734；`runFurnish` L3407；`runFurnishAll` L3509；`runSelfCheck` L3538。
- `exportGLB` L5156；撤销/重做 L5188；摆件面板 L5248；画质管线 L5808；`runAuditExport` L6764；
  `window.__vena` L6896；`if/else` 夜间/透传等。
- 详细模块分区见 `viewer.js` 的 `/* ---------------- … ---------------- */` 注释（21 段）。

### 3.3 数据生产工具（新项目 / 砚坪乐）

- `新项目/tools/`：60+ Python 脚本（DWG/DXF→场地→落位→构件→GLB→立面图→造价）。
  关键产出：`新项目/out/MAI_spec.json`（3 栋 B01/B02/B03，5 层 14 间，含 `结构`），
  `交付包/`（01_落位 … 06_图纸）。文档到「五十九、B03 按原始上传件重做」；**之后（12-07）还有未写进
  docs 的 B01/B02/B03 合并、B03 修正等未提交改动**。
- `砚坪乐/tools/`：30 个脚本（DXF→场地/平台/楼梯→导出渲染器规格；照片 SOP：`photo_spec.py`）。
  最新 `砚坪乐_渲染器规格.json` 3 建筑（Z06/Z07/Z09）+ 123 摆件 + `园区构件`。
- **当前 Mac 可运行性**：这些 Python 依赖（numpy/matplotlib/trimesh/ezdxf/shapely）不在 venv，
  `libredwg` 是 Linux ELF → **无法直接复跑**（本轮未运行它们；这是历史产出，不是本机可复现）。
- 历史提交：`新项目` 只有 2 个 commit（5047153 结构、更早），大量产物 untracked；`砚坪乐` 66 commits；
  最近一次 12-12 `cc35bf4`。

## 4. 测试 / 运行验证（本轮实跑）

### 4.1 `bash regression/run_all.sh --fast` — **PASS**（2026-12-20 重跑）

| 闸门 | 结果 |
|---|---|
| ① 引擎重应用 14 层 | 14 OK，0 告警 |
| ② 构建公版（`--spec=none`） | 3.04 MB，无内嵌规格 |
| ③ 服务 8937/8938 | 就绪 |
| ③.3 朝向表一致性 | 48 类 0 问题，--check PASS |
| ③.34 产物角色断言 | 4/4：公版无 spec；martins 指纹 b25e8e86…；vena 69c7f89b…；yanping f8448d5f…（本轮 PASS）|
| ③.345 规格落地 strict | 196 叶 / 未登记缺口 **0** |
| ③.348 规格健壮性冒烟 | 4/4 |
| ③.35 diff 分类器自测 | 3/3 |
| ③.4 托管契约自测 | PASS |
| ③.5 orient 数值闸门 | 108 件 PASS（像素套件未跑） |

> 本轮快闸门日志：`/private/tmp/recovery_fast_20261220.log`（临时路径，不入库）。
> 结构：`run_all.sh` L70–165（14 层/构建/服务/快闸门）。

### 4.2 全量回归（2026-12-17 执行，本轮可引用）

- 先对 Linux/SwiftShader `baseline/` 跑了一轮全量（不存基线）：主套件 **15/26 CHANGED**
  （0.527%–7.597%，最大 `11-f1prairie-day`；差异热图集中木地板/水磨石 + 轮廓边缘、幅度低），
  orient 数值 **108 PASS**、像素 14 张 **0.36–0.73% CHANGED**。
  结论：**跨后端（SwiftShader vs Apple Metal）纹理过滤/抗锯齿差，不是内容回归**。
- 新建 `REG_BASELINE=mac-arm64` 基线并 `--save-baseline`（26+14 张，1280×720）；再全量终验：
  **26/26 PASS（最大 0.419%，噪声分类）；orient 108 数值 + 14 像素 PASS（最大 0.091%）**。
  提交 `ffd5a82`；文档 `PROJECT.md` §2026-12-17。工作区当时 0 新改动（除既有并行变更）。
- ⚠ 本轮 2026-12-20 **没有再跑全量**（重复耗时不必要）；本轮仅重跑 `--fast`。

### 4.3 其它本轮实际执行

- `node tools/schedule.mjs 维纳乐园_园区规格.json --out /tmp/…` → ✅ 9 栋 · 51 间 · 7706.61 m² ·
  1337 件（室内 987 + 园区 350）；造价 96.9–256.1 万元；7 个 CSV。
- `node tools/audit.mjs … --out /tmp/…` → ✅ 51 间 / 987 件 → **92 条** 全「低」：
  相邻(设计) 79、动线受阻 10、窗墙比 3。**高 0 / 中 0**。
  （旧 `导出/体检摘要.md` 写“问题 0 条”，是 12-04 的过时产物/或用了 `--min 中` 口径 → 以默认 CLI 为准。）
- `node --check` 12 个 JS 关键文件均无输出（语法 OK）；`json.load` 4 个主要 JSON 成功。
- `workbench_status` → no match；GitHub API: user `liguanglong11` 5 个公开仓库，无此项目。
- 公网 3 个 URL curl → 404。

## 5. 测试体系真实样子（别误以为有）

**有**（`regression/`，约 62.9 KB README + 8 个 headless 脚本）：
- 快闸门：见 §4.1（工程/契约/数值/健壮性，秒级到分钟级）。
- 全量：26 机位 PNG 像素（阈值 0.1%；≤0.5% 且低频噪声可记 OK(噪声)）+ 108 theta 数值 + 14 朝向 PNG。
- 采集：Playwright headless Chromium + in-page `capture.js`：`gl.readPixels` 默认帧缓冲 → POST raw。
- diff 自动分类：光照/色管 / 采样边缘 / 局部小改 / 几何摆件 / 混合；`diff.py --selftest` 3/3。
- 规格健壮性 fixtures（4 个残缺 spec）；朝向表一致；托管契约；产物角色断言。
- 基线历史 v1→v56 + v56-mac（`regression/README.md` 129 行起）。

**没有**（缺口）：
- 无 `npm test` / unit test framework / coverage；核心几何/公式求值器没有断言级单测（只有回归截图兜底）。
- 无 CI 配置（`.github/` 未知，实查仓库无 CI 文件）→ 每次靠人跑。
- 无 schema 校验器（spec_coverage 是“字段名是否出现”的近似，README 自己说会漏报）。
- 无对“新项目/砚坪乐”数据产线的自动回归（截图基线只覆盖维纳乐园 26 机位）。
- 无依赖锁定（Python 只有 pillow；Node 仅 package.json+node_modules，无 lock 生效可验）。
- 无 Web 兼容测试/性能基准（只有文档里的历史数字）。

## 6. 真实可用性判断（三列：代码有 / 测试过 / 可用）

| 能力 | 代码有 | 本轮测试 | 实际可用（判断） |
|---|---|---|---|
| 渲染器载入 维纳乐园 JSON 并显示 | ✅ viewer/build | ✅ 构建；✅ 12-17 采集 | ✅ |
| 一键陈设（14 层）| ✅ 引擎 | ✅ 快闸门 apply 14 层 | ✅（历史 HARNESS 报 987 件一致）|
| 体检 / 清单造价 CLI | ✅ | ✅ 本轮实跑 | ✅（92 条低需解释）|
| 快闸门全链 | ✅ | ✅ 本轮 PASS | ✅ |
| 全量像素回归 | ✅ | ✅ 12-17 mac-arm64 PASS | ✅（本机需 `REG_BASELINE=mac-arm64`）|
| 26 机位基线（Linux 默认）| ✅ | 仅 12-17 对比（跨机差，FAIL）| ⚠ 只适用于 Linux/SwiftShader 机 |
| 导出 GLB | ✅ code | ❌ 本轮未测 | 🔶 HARNESS_REPORTED（历史做过）|
| 公网发布 | ✅ scripts | ❌ 本轮未跑 | ❌ 2026-12-20 404 / manifest 过时 |
| 项目产物内嵌 spec | ✅ `--spec` | ✅ ③.34 断言 | ✅（vena 指纹 = spec 指纹）|
| 新项目/砚坪乐数据 Python 链 | ✅ | ❌ 本轮未跑（依赖缺）| ❌ 在这台 Mac 不可复现（缺 numpy 等 + Linux ELF）|
| AI 造件（Tripo）| ✅ 模板已入 spec | ❌ 无网/无 key 未测 | 🔶 历史产物可用；再造需 key |
| 自然语言摆件 | ✅ 本地规则 | ❌ 本轮未测 | 🔶 HARNESS_REPORTED |
| 规格 diff / coverage | ✅ | ✅ coverage（快闸门） | ✅；diff 未跑 |
| 发布/落地页 | ✅ | ❌ | 🔶 需手工 |

## 7. 已知问题 / 技术债（本轮新发现标 ★）

1. ★ **无 CI、无标签**（审计时也无 GitHub remote；2026-12-20 晚已建 `liguanglong11/3Dbuild`）→ 只有本地 .git；`ffd5a82` 是审计快照。
2. ★ **工作区 469 项脏**：11 个 tracked 修改（含 `项目产物/MAIBuild-vena.html`、`新项目/out/*`、
   `砚坪乐/params/*`、`model_preview`、`B03`）+ 458 untracked（新项目为主，含 55 张 `立面图`）。
   来源可能是并行会话/更早工作的遗留。**本轮未审计它们，也不能把它们算作 HEAD 的成果**。
3. ★ **Mac 数据产线不可复现**：.venv 只有 Pillow；`libredwg` x86-64 ELF；`projects.json` 的 martins 路径 `/root/3D建模/...` 不存在。
   这会让 `publish_all.sh` 静默跳过 martins。→ 文档里的“可重新生成”在 Mac 上不成立。
4. ★ **公网交付断了**：3 条公开 URL 2026-12-20 返回 404；`发布/manifest.json` 是 12-09 的旧数据
   （写 size 6808264 / md5 6ca1…，与当前 `MAIBuild.html` 3,279,578 / f4298a8e… 不一致）。
5. ★ **文档过期严重**：`能力总览` 仍 v43 / “46 生成器”（代码 `PROP_GENS` = 42 项，含 glb）/ v24 机位措辞；
   `交付说明` 写基线 v43 / 提交 47（现在 205）/ “问题 0 条”（CLI 92 低）；`交接README` 写 v24/21 机位；
   `PROJECT.md` 最上方环境表是 Linux 容器时代（本轮已在文首注了历史提示）。
6. ★ **体检口径**：默认 `--min 低` → 92 条低；`高/中 0`。若只说“全清”会误导；
   建议文档写 `高0/中0/低92(信息级)`。这 92 条系设计邻接 79（沙发×边几）+ 动线 10 + 窗墙比 3。
7. `viewer/viewer.js` 7,102 行单文件 monolith，全局状态多；`window.__vena` 测试钩子多；无 TS。
8. 构建用字符串替换把 three ESM 拼成 IIFE（不是 bundler）；升级 three 需重跑 vendor+验证；
   vendor addons manifest 固定 r186。
9. 没有几何内核：无布尔/CSG/曲线面；非矩形房间、屋面/墙体异形有限；只靠手写 helper。
10. 单文件体积/性能：`MAIBuild.html` 3.28 MB（无 spec）/ 6.97 MB（vena 项目产物）；公版 gz 0.8 MB（文档旧值）；
    首帧/编译性能仅在少数机器测过；HD 素材 2.1 MB 依赖 `hd/` 相对路径。
11. 数据溯源/置信度字段在 spec 有（`数据来源与置信度`），但可能未逐条强制；无法证明每条都有。
12. `spec_coverage.mjs` 是“字段名是否出现在消费方源码”的近似法（自述会漏报）；
13. 跨机像素不可比：三套基线（Linux 1280×720、mac 旧 2560×1440、mac-arm64 1280×720）；
    换机器/换浏览器/换驱动都会失败，必须重采。
14. 服务/部署耦合另一个项目（MAICUT 的 8902 static.ts、`maicut/web/`）；部署路径和角色断言有历史踩坑。
15. `exports`: 导出 CSV 的目录（`导出/`）是 gitignore 的、有旧数据（12-04），别当成最新。

## 8. 本轮没有验证（不要把 HARNESS_REPORTED 当 VERIFIED）

- 未跑：全量 26 机位（12-17 的结果作为历史引用）、`preview.sh`、`addons_smoke`、`exportGLB`、
  `spec_diff`、AI 造件（无网/key）、发布链路、新项目/砚坪乐生成脚本。
- 未测：所有 UI 点击交互、浏览器兼容性、移动端、性能基准、内存、并发。
- 未确认：GitHub 是否有私有仓库；Workbench 是否有未登记状态；公网 404 的原因。
