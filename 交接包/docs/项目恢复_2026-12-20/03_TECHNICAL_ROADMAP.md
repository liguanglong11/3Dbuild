# 03 · TECHNICAL ROADMAP（未来技术路线 / 选型评估 / 阶段规划）

> 审计冻结：`master @ ffd5a82`（2026-12-20）。

>
> **2026-12-20 晚追加**：GitHub 远端 <https://github.com/liguanglong11/3Dbuild> 已建立；Project Workbench 已接入。
> 文中「未配置 remote / 未接 Workbench」是审计当时（`ffd5a82`）的事实，现已补建。
> **本文件除“当前基线”外全部是 PROPOSED**——本轮只做评估，**没有**任何技术栈被批准替换；
> 任何建议生效前都需要用户/ChatGPT 单独确认。证据等级见 [README.md](README.md)。

## 0. 出发点：从最终产品目标反推，而不是“接着技术栈写”

用户已经说过的目标（HISTORICALLY_CONFIRMED，见 `90`）：
**一份数据文件能被其他 AI 读、复刻、改；能用计算完成设计与布局；离线秒开；可写回、可交付、可验证。**
而当前产品只做到：JSON→3D 的可视化编辑 + 规则陈设 + 审计/清单 + 固定机位像素回归。
**“AI 能直接读、改、验”仍是愿景**，“精确建模”仍是手写几何的玩具级内核。

## 1. 当前技术基线：哪些保留、哪些是瓶颈

| 现状 | 判断 |
|---|---|
| 单文件 HTML + three.js r186 + 数据内联 | ✅ 极低摩擦的分享/评审方式，是产品优势，**短期保留** |
| JSON 为唯一事实 + 数据驱动生成 + 确定性 | ✅ 方向正确，**保留**；需补 schema/版本/校验 |
| 自写参数化几何（Extrude/Box/Cyl…）| 🔶 对“9 栋 + 1337 摆件”够用；**无布尔、无 NURBS/精确 CAD**，一旦要做“真实建筑/施工精度”就会卡死 |
| 自写 furnish 引擎（规则+贪心求解）| ✅ 业务已验证；可升级求解器，不必换语言 |
| 手写公式求值器 | 🔶 只支持有限语法；风险低但会随规则复杂化 |
| 自写 build.mjs（字符串内联 ESM）| 🔶 能用但脆弱；three/GLTF 升级是雷区 |
| 7,102 行单 JS 文件、全局状态、无 TS | 🔶 **最大工程债**：改一处难知道影响什么 |
| 无单元测试 / 无 CI / 无远端 | ❌ **最高优先级风险**：只有“截图 + 人工”兜底 |
| Python 数据产线（新项目/砚坪乐）| 🔶 大量硬编码路径、依赖 venv、Linux ELF；本机不可复现 |
| Tripo API 离线造件 → JSON 模板 | ✅ 精巧的“AI 生产、运行离线”路线，保留；但其可复用性依赖外部账号 |
| 三个子项目共用一套 schema/渲染器 | ✅ 复用价值高；但无统一 project registry / 发布索引 |

## 2. 候选技术选型评估（每项：理由 / 收益 / 成本 / 风险 / 结论）

### 2.1 几何建模内核

| 候选 | 是什么 | 用在哪 | 收益 | 迁移成本（粗估） | 风险 | 建议 |
|---|---|---|---|---|---|---|
| **A. 继续手写参数化几何**（现状）| three Extrude/Shape/Lathe + 自写 helper | 现状全部建筑/摆件 | 0 依赖、离线、确定性、与截图基线最合 | 0 | 无法精确开洞（现在只是 Shape.holes 近似）/布尔/曲面；复杂建筑写死；非矩形/屋脊等要吃力 | 短期保留（现有数据），**不作为长期内核** |
| **B. Manifold（WASM/JS）** | 轻量、很快的精确 CSG/布尔库 | 浏览器内/构建期：开洞、切墙、露台裁切、组合实体 | 小（WASM 数百 KB）；能解决“真开洞/真布尔”；可保持单文件 | 中：接入 geometry 层、加转换；2–4 周原型 | WASM 体积、与现有 three 几何互转、法线/UV 丢失 | **优先验证**（最便宜的内核升级） |
| **C. Blender（bpy，headless）** | 成熟开源建模：布尔、细分、修改器、glTF 导出 | **离线构建/出模型**（不是运行时）| 最强建模能力/最成熟；人工可复核 .blend；可批量脚本 | 中高：需要装 Blender、跑 Python 管线、同步 glTF/JSON | 大依赖（~数百 MB）、不是浏览器内、确定性与“每次可复现”需固定版本；版本升级易变 | **中期验证**：做“真实建筑/异形”生产支线 |
| **D. OpenCASCADE（OCCT）/ IfcOpenShell** | 工程级 B-Rep/CAD 内核，IFC | 真·BIM 建模、精确尺寸、IFC 导出 | 能到“施工级/算量级”的精确几何；IFC 是行业接口 | 高：C++/Python，浏览器无原生；要么服务端要么 WASM（大）| 上手重、与现有 JSON 数据模型需映射、对当前项目可能过度设计 | **不要现在换**；当需求明确到“施工级/BIM 级”再立项 |
| **E. IFC/IfcOpenShell + glTF** | IFC 数据标准（BIM）/ glTF 交付 | 导出/交换层 | 让设计可进别的软件；标准化；甲方可验证 | 中：先“导出”而不是改事实源 | IFC 映射复杂、属性字典庞大、模型质量取决上游 | 中期先做**导出**试验；是否作为事实源待定（P-09）|
| **F. 游戏引擎（Unity/Unreal/Godot）** | 全功能实时引擎 | — | 渲染/物理/工具 | 高 | 不是 CAD，打包大，无法保持单 HTML 离线；与现有 web 工作流冲突 | **不建议** |

**推荐架构（PROPOSED）**：
- **交互层保留 three.js**（单 HTML，离线）；
- **几何内核升级走“插件化”**：先接 Manifold 做精确布尔/开洞；**离线生产**（真实建筑/复杂构件）另起 Blender headless 线，输出 glTF/JSON；
- **BIM/IFC 只在明确需要时**，先做导出，不动“JSON 是唯一事实”；
- **不要**现在就整栈迁移到 OCCT/Blender/游戏引擎。

### 2.2 渲染/前端/工程化

| 候选 | 结论 | 理由 |
|---|---|---|
| three.js r186（现） | ✅ 保留 | WebGL 生态、可单 HTML；性能对本场景足够 |
| **WebGPU** | ⏳ 观察 | 更快但是兼容性/生态未稳；当前单机 headless 用 Chromium，不值得先冒 |
| **R3F（react-three-fiber）** | 💤 **触发线再议**（用户原话：“需要时提醒我”）| 现在是自定义 DOM 面板，非 React；改造成本 > 收益。触发条件见 `04` D-008 |
| TypeScript + esbuild（或 Vite） | ✅ **建议尽快** | 仅开发期；仍可输出 single HTML。可拆 viewer.js 成模块 + 类型 = 最大工程债止血 |
| Vitest / Node test + Playwright | ✅ **建议尽快** | 给几何/规则/结构加单测；Playwright 保留像素/端到端 |
| Lint/format（eslint/prettier） | ✅ 建议 | 7102 行单文件，至少保底 |
| 保持手写 build.mjs | ❌ 建议淘汰 | 字符串替换 ESM 十分脆弱；用 esbuild 的 bundle+inline 插件替代；保留“单 HTML”输出与大小门禁 |
| 保留无 runtime 后端的静态页面 | ✅ | 除非要多人协同时才引入轻量 backend |
| 大规模数据（>1 万件）| ❓ 需验证 | 现在 1337 件；`InstancedMesh` 已做批处理但无压力测试。可考虑 worker/分块加载、按 type 合批 |
| 数据存储 | 短期 JSON + git 足够；若多端/协作再考虑 SQLite/文档库 | 不要为此先上 server |

### 2.3 AI 接入（最重要的新方向）

**已确认**：AI 只在创建期用（Tripo→GLB→模板），**运行期不能联网**；渲染器内 AI 入口未做。
**PROPOSED 的分层**：

1. **A1 · 可被 AI 读写的契约层（先做，确定性）**
   - `spec` 的 JSON Schema/类型 + 语义说明 + 坐标/单位；工具化 CLI：`validate / diff / query / apply-patch / audit / render`；
   - 所有修改走**结构化命令**（增/删/改摆件、改房间、换风格、跑陈设），不是让 AI 直接改 3.7MB 文本；
   - 每次改：写临时副本 → dry-run → 校验（spec_coverage/audit/几何断言）→ 截图 → 人批准 → 落盘。
2. **A2 · Planner–Executor–Validator 回路（agent）**
   - LLM 出“计划/JSON patch” → 确定性执行器（现有引擎/工具）→ 验证器（约束 + 回归/图像）→ 反馈 → 重试；
   - **不取消**确定性规则引擎：LLM 负责意图/参数/选择，**数学与几何由代码执行**；
   - 有 `id`/`provenance`/`author`/`model`/`prompt` 记录，可回滚（git/undo）。
3. **A3 · 感知/评测**
   - VLM 看渲染图（对比参考图）做验收/差异定位；固定基准任务集（benchmark）量 pass rate；
   - 仍需人工最终确认；不能把 VLM 当唯一真值。
4. **A4 · 非结构化输入→数据**
   - 照片/手绘→参数（已有照片 SOP 的“人读图→手写参数”，可逐步让 AI 提议 + 人确认）；
   - 图纸→结构化（已有 dwg→site 管线，可半自动化）。
5. **A5 · 生成式 3D（Tripo 等）**
   - 继续“离线造件→GLB→模板”，只用于素材；不要把运行期绑死单个供应商；
   - 记录 task_id/prompt/生成日期（已有字段）。

**成本/风险**：LLM 幻觉与坐标错误（→必须工具校验+人确认）；隐私/数据出境（项目图纸敏感，需本地/私有）；成本；可重复性；
提示→结果的评估困难。**建议先拿“不做 LLM，只做工具契约 + 单元测试”验证基础，再上 planner**。

### 2.4 数据/工程基础设施

| 项 | 建议 | 说明 |
|---|---|---|
| GitHub remote + 私有仓库 | ✅ 已做（2026-12-20，public 仓库 `liguanglong11/3Dbuild`）| 审计时无远端=最大单点风险；现已补建并推送全历史 |
| Project Workbench 接入 | ✅ 已做（2026-12-20，id `3dbuild`，round `3DBUILD-20261220-01`）| state/ + handoff/current.md；HARNESS_REPORTED |
| CI（GitHub Actions/本地 runner）| ✅ | 至少 fast gate；PR 必过 |
| 关系数据库 | ❌ 暂不需要 | JSON+git 足够；等协作/并发需求 |
| 版本 | 打 git tag `v56-mac` / `audit-20261220` | 现在只有 commit，没 tag |
| 发布 | 从 MAICUT 的 8902/`maicut/web` 中解耦 | 现公网 404、manifest 过期；建议独立 deploy 目录+CI+断言 |
| 依赖固定 | `package-lock.json` + `uv.lock` / requirements lock | 目前 `package-lock.json` 460B 根目录，venv 缺失 |
| 数据安全/合规 | 本地模型/私有 LLM；脱敏 | 图纸/项目数据是客户资料 |

## 3. 推荐的分阶段目标（PROPOSED；时间仅指示，不是承诺）

### 阶段 0 · 现在 → 2 周：**可复现/可信任**（不动新功能）
目标：让任何人拿这个包就能跑起来、能判定。
- `git tag audit-20261220`；review 并处置 469 项脏工作区（要么归档/提交，要么 stash 到单独分支）。
- 建 GitHub 私有仓库 + 备份；CI 跑 `--fast`；固定 Node/Python 版本。
- 修 Mac 数据链：装 numpy/trimesh/ezdxf…；`libredwg` 找 mac 版或 Docker；`projects.json` 去 `/root` 绝对路径；
- 同步文档数字（v56/v56-mac、205 commits、92低、3.28MB、42 generators…）。
- 验收：新机器 clone → `bash regression/run_all.sh --fast` PASS；`REG_BASELINE=mac-arm64 bash regression/run_all.sh` PASS；
  `node tools/schedule.mjs`/`audit` 可跑；无 404 的发布。

### 阶段 1 · 下一阶段（约 2–6 周）：**工程底盘 + AI 可读写契约**
- TS + esbuild 模块化拆分（不改变单 HTML 产物与截图）；Vitest 单测覆盖几何 helper/公式求值/判定函数。
- 规格 JSON Schema：`版本/单位/坐标/必填/枚举` + validator + migration note；`spec_coverage` 从字段名近似升级为 AST/声明消费。
- **AI 契约 MVP**：CLI 工具 + JSON-Patch/命令协议 + dry-run + validators + diff；给 ChatGPT/本地 LLM 的 `README_FOR_AGENTS.md`。
- 把 `furnish` 规则和几何约束的不变量写成 tests（如“手工件不动”“非矩形跳过”）。
- 验收：同一指令连续 2 次确定性一致；AI 做 5 个固定编辑任务（移动沙发/换风格/加窗/换灯/删墙）全部通过校验并有人确认。

### 阶段 2 · 中期（约 1–3 月）：**几何内核 + 编辑能力**
- Manifold/WASM 原型：真开洞、墙体布尔、平台裁切；与现 geometry 互转测试；样本=新项目 B01–B03。
- 多边形房间（earcut）替代纯矩形；真正支持非矩形房间/弧形墙。
- Blender headless 支线：给“真实建筑/复杂构件”产出 glTF；建立“源图纸→中间数据→规格 JSON”的版本化流水线。
- 大规模性能：1 万摆件压测；按实例/分块；首帧 <2s（在台机）。
- 验收：B01–B03 由图纸重建与人工对照 ≤5cm；polygon room 可陈设；性能门限（可测）。

### 阶段 3 · 中后期（约 3–6 月）：**AI 闭环设计 + BIM 交付**
- Planner–Executor–Validator：自然语言需求 → 方案（JSON patch）→ 引擎执行 → 体检/几何校核/截图 → 人确认；
- VLM 评审 + benchmark（不少于 20 个任务）；失败案例可回溯。
- IFC/glTF 导出实验；工程量/造价口径与真实采购表对齐；**明确是“估算”还是“清单”**。
- 多项目/多版本：`projects.json` 索引 + 版本 diff + 发布。
- 验收：非专家用自然语言 + 面板可完成一套“方案 → 体检 → 清单 → 出图”的闭环，全部有证据。

### 最终形态（愿景，PROPOSED）
> **AI-native 园区/建筑设计与交付工作台**：
> 数据模型（JSON/IFC）是事实；人、规则、AI 三方都能读/改；每次改动都有结构化计划、确定性执行、自动验证与可视化；
> 离线单文件可带走，云端可协作；从“现状→改造→陈设→算量→出图→交付”全链贯通。

## 4. 需要验证的重大技术假设（按“先便宜后贵”）

| # | 假设 | 最便宜的验证 | 通过判据 | 失败该怎么办 |
|---|---|---|---|---|
| H1 | JSON 规格（3.7MB）可被 LLM 稳定读取并正确修改 | 取 spec 精简版/字段查询 + 5 个编辑任务 | 任务成功率 ≥80% 且全通过 validator | 用查询/摘要层（不整份灌 prompt）|
| H2 | Manifold WASM 能在不破坏单文件/确定性的前提下做布尔 | 1 个墙开洞 demo，和现几何对照 | 同一输入逐像素/数值稳定；体积 <1MB；构建 <10s | 退到 Blender/离线预生成 glTF |
| H3 | Blender headless 可从图纸数据生成可用的建筑几何 | 取 B01 做 1 栋 | 与现 GLB 比对 ≤5cm；离线可复现 | 保持现手写几何，别强上 |
| H4 | IFC 对用户有价值（不是负担） | 导出 B01 的 IFC 被常见 viewer 打开 | 字段/尺寸可核，1 天内可做 | 只做 glTF/CSV，不做 IFC |
| H5 | LLM 能在 validator 下稳定完成“计划→修改→验证” | 固定 10 任务 benchmark | ≥7/10 无需人工修复 | 只做检索/建议，不做自动写回 |
| H6 | 截图回归可跨机器/CI 稳定 | 在 CI 上跑 mac-arm64 baseline | 同机复现 ≤0.1% | 基线绑定特定 runner；逻辑用单元测试+数值断言 |
| H7 | 现有几何/规则能撑到 1 万摆件 | 压测 10 倍量 | 首帧 ≤5s、交互 ≥30fps | 分块/流式/服务端预计算 |

## 5. 建议替换 / 淘汰的现有技术（逐项）

| 现有 | 处置 | 替代 | 理由 | 风险/成本 |
|---|---|---|---|---|
| 手写几何 helper 作为“唯一内核”| 逐步被替代（保留兼容） | Manifold → 必要时 Blender/OCCT | 不能做真布尔/精确几何 | 中；先并行、后切换 |
| `build.mjs` 字符串内联 | **淘汰** | esbuild bundle + inline plugin | 易碎、难测 | 低（构建行为可对拍）|
| 7,102 行单文件 viewer.js | 拆分（ES modules） | TS + 模块化 | 可维护/可测 | 中；保持单一入口 |
| 自写公式求值器 | 观察 | 保留或轻量表达式库 | 语法限制（无三元/clamp） | 低 |
| 截图回归作为“主质量门” | 降级为补充 | 先加单元/几何不变量断言 | 截图慢、跨机不稳 | 低 |
| 本地绝对路径 `/root/3D建模` | 淘汰 | 相对/配置 | Mac 不存在该路径 | 低 |
| Linux x86 ELF LibreDWG | 淘汰 | macOS/通用版本或 Docker | 无法在 M1 跑 | 低 |
| Python 手工散脚本 | 收敛 | 单 CLI + lockfile | 不可复现 | 中 |
| MAICUT 8902 发布耦合 | 解耦 | 独立部署 | 公网 404 / 依赖他人服务 | 低 |
| （不换）three.js / WebGL | 保留 | — | 足够、已沉淀回归 | — |
| （不换）单文件离线产品形态 | 保留 | — | 是产品差异化 | — |

## 6. 优先级（按“价值 × 风险 ÷ 成本”）

1. **P0**：Git remote + CI + 干净工作区 + 文档数字 + Mac 依赖（信任/复现） — 不做这个，后面都不可信。
2. **P0**：JSON Schema + 单元测试 + TS/bundler（工程债）。
3. **P1**：AI 读写契约（CLI/命令/patch/validator）；**不需要先上 LLM**。
4. **P1**：Manifold 布尔内核原型 + 多边形房间。
5. **P2**：Blender headless 真实建筑线；性能压测。
6. **P2**：AI Planner–Validator 闭环 + benchmark；VLM 验收。
7. **P3**：IFC 导出；BIM 精度；多用户协同/云端。
8. **P3**：WebGPU、Web 端渲染升级。

**资源有限时不要做**：换游戏引擎；上 OCCT/IFC 作事实源；自建 LLM；改 3D 渲染为 WebGPU；
加多用户协同后端；重写 furnish 引擎。

## 7. 给 ChatGPT 的问题

- 目标用户/商业模式优先（内部工具 vs 对外 SaaS），决定是否值得做多用户/云端。
- “AI 能读改验”是否作为下一里程碑？是否接受可联网但可降级的 AI 入口？
- 是否接受“几何内核升级”的投入（Manifold→Blender）；要不要切入 BIM/IFC 精度？
- 三个子项目的优先级：维纳乐园/马丁/砚坪乐；是否统一成一个产品。
- 是否迁移到 GitHub / Workbench / CI，谁维护仓库与密钥。
