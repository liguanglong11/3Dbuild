# 06 · CHATGPT HANDOFF（L1 交接报告）

> 给 ChatGPT 总体负责人：**读完本文件即可接住项目**；需要细节再翻 00–05、90、99。
> 冻结：`master @ ffd5a82184fd078b310936d8dc42deb972c1de6f` · 审计日 2026-12-20
> 本地仓库：`/Users/wang/projects/3D建模`

## 1. 项目名称及仓库

- **名称**：维纳乐园陈设工具链 / 产品文件 **MAIBuild**（“维纳乐园 · 离线三维陈设工具”）。
- **仓库**：本地 git 仓库 `/Users/wang/projects/3D建模`；审计快照 `ffd5a82`（当时 master，205 commits）。
  **GitHub 公开仓库：<https://github.com/liguanglong11/3Dbuild>**（默认分支 `main`，2026-12-20 建立并推送全历史）。
  - **Project Workbench 已接入**：`handoff/current.md` →
    <https://github.com/liguanglong11/3Dbuild/blob/handoff/handoff/current.md>。
  - 恢复包 GitHub 入口：
    <https://github.com/liguanglong11/3Dbuild/blob/main/交接包/docs/项目恢复_2026-12-20/README.md>。
  - 工作区 **脏**：11 个 tracked 修改 + 458 个 untracked（审计时既有，未随本次 push 提交）。

## 2. 软件最终产品目标

**用户明确说过的**（HISTORICALLY_CONFIRMED）：
一份 `园区规格 JSON` 要被**其他 AI 能直接读、原样复刻、生成/修改模型、做建筑设计/商业规划/动线规划**；
配一个**本地不联网、不依赖 AI、秒级打开**的 3D 渲染器；改参数要写回 JSON；按“计算设计”（不是拍脑袋）
自动陈设；视觉初始界面就接近真实。

**当前产品口径**：单 HTML、完全离线、数据驱动的三维园区工具——**看三维 / 改陈设 / 出清单 / 做体检 / 跑回归**。

**综合愿景（PROPOSED）**：AI 可读写的园区/建筑数据模型 + 规则化设计 + 可验证渲染的工作台。

## 3. 当前真实开发阶段

**内部可用的成熟原型 + 多真实项目数据生产；三期只完成一部分。**

- P1–P27（一、二期）全部 ✅（`待办.md`），P28–P91（工程化、视觉、户外、结构、发布、mac）基本 ✅。
- 最后的产品级工作 2026-12-10（v56 基线）；之后 12-11–12-12 是**砚坪乐照片还原**，12-17 是 **macOS 适配**。
- 基准读数：9 栋 / 17 层 / 51 房 / 1337 摆件 / 12 模板 / 4 风格 / 13 卡 / 6 模板 / 48 家具尺寸。
- **测试**（本轮/近轮实测）：`--fast` 2026-12-20 PASS；全量 `REG_BASELINE=mac-arm64` 2026-12-17 终验
  26 机位 + orient 108 + 14 像素全 PASS。**没有单元测试/CI**。
- 文档数字多数停在 v43 → **已过期**（本包 02/05 是最新实测）。

## 4. 当前技术架构（一句话版）

`维纳乐园_园区规格.json（唯一事实）` → `furnish_engine.mjs`（纯 JS 同构规则引擎）+
`furnish_rules.json` → `viewer/build.mjs` 把 three r186 + viewer.js(7,102 行) + 规则/引擎/工具
内联成**单文件 `MAIBuild.html`**（3.28 MB）→ 浏览器 WebGL 渲染/编辑（无后端）。
数据生产用 Python 脚本（新项目/砚坪乐）；回归用 Playwright headless Chromium + 页内 readPixels + PNG 基线
（Linux `baseline/`；当前 Mac `baseline-mac-arm64/`，1280×720）。AI 只在离线造件（Tripo→GLB→模板）。
**没有几何内核**：自写参数化几何（three Extrude/Shape/Lathe），无布尔/CSR/NURBS。

## 5. 已完成的核心功能（可讲给用户听）

- 单文件离线 3D 查看：四层下钻（园区/建筑/楼层/房间）、逐层虚化、标注、剖切、建筑炸散、室内漫游；
- 面板编辑：建筑/楼层/房间/摆件的参数、尺寸、颜色、位置、旋转，**写回 JSON**；撤销重做；吸附；
- 摆件：41 个参数化生成器 + 12 个数据模板 + GLB 导入；实例化；自然语言（本地规则）批量摆件；
- **furnish 引擎**：4 风格包、13 张设计卡、6 功能模板、5 通道、14 层陈设、幂等 `eng-` 托管、几何求解；
- **计算设计**：体检（室内外）、5 CSV 清单+造价估算（本轮实跑 1337 件、7706.61 m²、96.9–256.1 万）；
- 版本对比（spec_diff）、规格落地检查（spec_coverage）、健壮性冒烟、diff 分类器；
- 质量门：26 机位像素 + 108 朝向数值 + 14 朝向像素；快闸门 7 道（本轮 PASS）；
- 发布：公版/项目产物分离、角色断言、gzip/brotli、HD 素材包（3 批）；
- AI 造件：Tripo→GLB→JSON 模板 12 个（6 原 + 6 风格变体）；
- 三条数据线：维纳乐园（9 栋）、新项目（B01–B03 规格）、砚坪乐（3 建筑 + 123 摆件 + 园区构件）。

## 6. 尚未完成的核心功能

- **AI 读改验闭环**（用户愿景）：无 schema、无给 AI 的读写命令/校验、无自动验证/回滚、无 benchmark。
- **真实几何内核**：无布尔/精确几何；非矩形房间不支持；真开洞靠 Shape.holes 近似。
- **工程化**：无单元测试/CI/类型、viewer.js 7k 行单文件、手写 brittle build、无 schema 版本。
- 视觉写实化后半 (S3/S4) 未做；材质参数已到瓶颈。
- 会客区（实现未启用）、非矩形房、全局地形、夜间 IES、素材量产、渲染器内 AI 入口。
- 3D 数据的可复现：Mac 缺 numpy/ezdxf/trimesh、LibreDWG 是 Linux ELF、`projects.json` 有 `/root` 路径。
- 发布：公网 3 个 URL 实测 404；`发布/manifest.json` 过期。

## 7. 已确认的历史产品决策（挑最重要的；全表见 04）

1. **JSON 是唯一事实**；面板编辑写回；保存=覆盖，导出变另存为（用户 2026-11-27 原话）。
2. **单文件、离线、不依赖 AI、秒开**（用户原话）。
3. **园区→建筑→楼层→房间** 父子结构，逐级独立呈现/编辑（用户原话）。
4. **室内漫游默认关闭**；每一级都可加模型（用户原话）。
5. 摆件 = 参数化 JSON + 复杂件 GLB；AI 造件（先挂待办，后来落成 P19–P24）。
6. **R3F 暂不采用**，设触发线（面板多标签/撤销升级/drei/多人协作时再议）——用户原话。
7. 设计=**计算/规则驱动**；风格覆盖布局/色彩/材质/光线/空间材质；“四件套”先做文档。
8. **布艺永保布**（床垫/沙发），风格差用颜色；木纹只上木框架（用户 11-29 纠错）。
9. 公版/项目产物分离，项目键 ASCII，禁止手工覆盖公版、部署走 `deploy_web.sh`。
10. 五步落地检查表 + spec_coverage；基线不可顺手更新；确定性；托管契约；判定同源。
11. 三个子项目独立；新项目红线/规划约束待补、未录入立面=实墙；砚坪乐照片 SOP 三表。

## 8. 已确认的技术决策（同上）

- 单文件离线 + 数据驱动 + 确定性（mulberry32 固定种子）+ 风格包即插即用 + 朝向语义单一来源；
- 托管契约 `eng-`；手工件=不可动地形；判定函数同源 `furnish_engine.mjs`；
- 三套像素基线按机器：`baseline/`(Linux/SwiftShader)、`mac-arm64`(当前 Mac，1280×720，v56-mac，2026-12-17)、
  `mac`(v24 旧 2560×1440 仅历史)；`REG_BASELINE` 选择；
- macOS 用完整 Chromium + ANGLE Metal；`PLAYWRIGHT_BROWSERS_PATH` 本地 `.pw-browsers`；
- 3D 渲染 three r186；`viewer.js` 是正源（HTML 勿手改）；GLB 导出；BIM 化 = CSV 非 IFC；
- AI 只在创建期 Tripo；运行时零 AI（铁律）。

## 9. 未来技术路线（PROPOSED；详见 03）

**保留** three.js 单文件形态、JSON 事实、规则引擎、回归体系。
**下一步（建议先做，不写新功能）**：修 repo/trust（Git 远端+CI+tag、清 469 脏、修 Mac 链、文档数字对齐）→
JSON Schema + TS/模块化 + 单元测试 → **AI 读写契约**（CLI/patch/validator，不必先上 LLM）。
**中期**：Manifold/WASM 布尔 + 多边形房间；Blender headless 做真实建筑生产支线；
性能压测；**Planner–Executor–Validator** 的 AI 闭环 + benchmark。
**长期**：IFC/BIM 导出（先导出，不动 JSON 事实）；多用户/云端；WebGPU 等。
**不建议**：换游戏引擎；现在就上 OCCT/IFC 作事实源；为 AI 推翻离线铁律；重写 furnish 引擎。
**必须验证的重大假设**：LLM 读改 3.7MB JSON 的成功率；Manifold 可行性；Blender 精度；IFC 价值；
AI 闭环 pass rate；跨机截图稳定性；1 万摆件性能。

## 10. 当前最大技术风险

1. **无 CI / 无 tag**（GitHub 远端已于 2026-12-20 晚补建；`ffd5a82` 审计快照 → main `48e25ae`）→ 交付仍需自动化验证。
2. **469 项脏工作区**（11 M + 458 ??）→ 归属不明、易冲突/丢失，**不能当成果**。
3. **Mac 数据链不可复现**（缺 numpy/ezdxf/trimesh/shapely、LibreDWG 是 Linux x86 ELF、`/root` 绝对路径）。
4. **文档过期/数字矛盾**（v43、47 提交、46 生成器、0 体检 → 本轮实测不同）。
5. **7,102 行单文件无类型/无单测** + **无几何内核**（无布尔/精确几何）。
6. 公网 404 / manifest 旧 / 发布耦合 MAICUT。
7. 跨机像素基线不稳定；数据置信度未强制；性能未测。

## 11. 下一阶段建议目标（PROPOSED）

**阶段 0（2 周）**：可复现/可信任——Git 远端+CI+tag、清脏区、修 Mac 依赖、文档数字对齐、公网恢复。
**阶段 1（2–6 周）**：工程底盘 + AI 读写契约——JSON Schema、TS+esbuild、Vitest、CLI validate/diff/apply-patch。
**阶段 2（1–3 月）**：几何内核 + 编辑能力——Manifold 布尔、多边形房间、Blender 支线、性能。
**阶段 3（3–6 月）**：AI 闭环 + BIM 导出 + benchmark。
**最终**：AI-native 园区/建筑设计交付工作台。
（验收条件见 03 §3。）

## 12. 需要 ChatGPT 判断或用户确认的问题

- Q-01 新项目红线 / Q-02 规划约束 / Q-03 项目名。（缺 → 无法正式落位）
- Q-05 `新项目/out/MAI_spec.json` 只有 B01–B03 三栋（文档早先说七栋）——其余栋去哪了？要补吗？
- Q-07 要不要**联网的 AI 入口**？怎么与“离线铁律”共存（可插拔/降级）？
- Q-08 下一阶段主线选哪个：**工程化 / 几何内核 / AI / 视觉 / 素材**？
- Q-09 是否要 BIM/IFC 精度？ Q-10 三个子项目合不合成一个产品？
- Q-11 是否建 GitHub / Workbench / CI？ Q-13 公网 404 怎么办？ Q-15 92 条“低”体检是否接受？
- 是否把 `llm` 用于自然语言建模或只做规则/检索建议？（不建议先上自动写回）
- 是否允许按 03 的建议替换 build/加类型/拆模块（需批准；目前没有动）。

## 13. 完整证据与文档入口

| 入口 | 路径 |
|---|---|
| 本包导航 | `交接包/docs/项目恢复_2026-12-20/README.md` |
| 主上下文 / 产品 / 技术 / 路线 / 决策 / 状态 | `00` / `01` / `02` / `03` / `04` / `05` |
| 历史用户原话 | `90_HISTORICAL_USER_QUOTES.md` |
| 证据索引（命令/数值/出处） | `99_EVIDENCE_INDEX.md` |
| 运行手册 | `交接包/docs/PROJECT.md`、`交接包/交付说明.md`、`交接包/regression/README.md`、`交接包/待办.md` |
| 结构字段 | `交接包/docs/规格字段_结构.md` |
| 老 Kimi 对话（本机原始） | `~/Library/Application Support/kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/sessions/…/wire.jsonl` |
| 旧 v10 交接包 | `~/Desktop/MyDoc/纳维乐园/维纳乐园交接包-v10/` |
| git | `git log`；关键 commit `d42e3f3`(v56)、`0cdc002`(v43)、`88a1b2e`(mac)、`ffd5a82`(mac baseline) |

**外部可点击链接（2026-12-20 晚已建）**：
- GitHub 仓库：<https://github.com/liguanglong11/3Dbuild>
- 恢复包：<https://github.com/liguanglong11/3Dbuild/blob/main/交接包/docs/项目恢复_2026-12-20/README.md>
- Workbench 交接页：<https://github.com/liguanglong11/3Dbuild/blob/handoff/handoff/current.md>
- 本轮 round：<https://github.com/liguanglong11/3Dbuild/blob/handoff/handoff/rounds/3DBUILD-20261220-01/handoff.md>

---

**一句话交给下一个 ChatGPT**：主产品是离线单文件 `MAIBuild.html` + “JSON 即真相”的园区陈设工具，
已完成 1–2 期且质量门通过；下一步不要盲目加功能，先把**可复现工程基线（远端/CI/干净树/Mac 依赖）**、
**schema+单测** 和 **AI 读写验证契约** 补齐，再谈几何内核与 AI 闭环。
