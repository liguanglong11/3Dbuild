# 维纳乐园陈设工具链 · 项目运行手册（PROJECT.md）

> 交接背景、文件地图、技术路线、回归体系见 [交接README.md](../交接README.md)；迭代战史与踩坑见 [待办.md](../待办.md)。
> 本文件只记「接手后新增的事实」：环境、命令、决策、坑。新会话优先读这里，不必回翻历史。
>
> **2026-12-20 全量恢复包**：[`项目恢复_2026-12-20/README.md`](项目恢复_2026-12-20/README.md)
> （00 主上下文 / 01 产品 / 02 技术现状 / 03 路线 / 04 决策 / 05 状态 / 06 ChatGPT 交接）。本文件仍是运行手册。
>
> **2026-12-20 · 下一代架构规划（PROPOSED）**：[`下一代架构_2026-12-20/README.md`](下一代架构_2026-12-20/README.md)
> — AI-Native 产品战略、MBP 项目格式草案、Agent API（MOP）、性能与 A0–A5 路线。

---

## 一、环境事实（2026-12-01 接手时实测）

| 项 | 值 |
|---|---|
| 工作目录 | `/root/3D建模`（**git 仓库根**） |
| 项目根 | `/root/3D建模/交接包`（build/引擎/回归脚本都在这里，脚本内 `cd "$(dirname $0)/.."`） |
| 系统 | Debian 12 Linux 容器；**无 `lsof`、无 `caffeinate`**（run_all 已改为 bash `/dev/tcp` 探活） |
| node | v22.23.5 |
| python | 3.11 + Pillow 9.4（`diff.py` / `check.py` 依赖） |
| playwright | 1.65.1，浏览器在 `/root/3D建模/.pw-browsers`（chromium 1255），需 `PLAYWRIGHT_BROWSERS_PATH` 指向它 |
| three | r186（0.186.0），裁剪包；addons 见 `vena-park/vendor/three-addons/` |
| 回归基线 | **v43（主套件 26 机位 + orient 双闸门）**；机位含 5 个户外人视 + 1 个园路夜景（v24 时代只有 21 个、无户外人视） |

> 渲染器交付物 = `MAIBuild.html`（构建产物，**不要手改**）；正源 `viewer/viewer.js`。

> **2026-12-17 更新**：当前开发机是 macOS 27 / Apple M1，工作区 `/Users/wang/projects/3D建模`；
> 上面「一、环境事实」是 Linux 容器时代的历史记录。macOS 适配与 Mac 基线见文末
> 「2026-12-17 macOS 适配 + Mac 基线集 mac-arm64」。

## 二、常用命令

```bash
cd /root/3D建模/交接包

# 构建（默认：产物逐字节稳定，改渲染器后必跑）
node viewer/build.mjs
# 构建（含 three addons：postprocessing/shaders/RoomEnvironment → window.THREE_ADDONS）
node viewer/build.mjs --addons --out=/tmp/addons.html
# addons 冒烟（headless，验 composer 链 + PMREM 能构造并渲染一帧）
PLAYWRIGHT_BROWSERS_PATH=/root/3D建模/.pw-browsers \
  node regression/headless/addons_smoke.mjs /tmp/addons.html

# 快闸门（约 40s，全自动，无需人工粘贴）：引擎14层重应用 → 重建 → orient 108 件数值闸门
bash regression/run_all.sh --fast

# 全量回归（headless 自动注入，无需人工粘贴；26 机位约 70min）
bash regression/run_all.sh [--skip-apply] [--save-baseline]

# 户外/室内局部快速预览（≈4-8 分钟出 PNG，不比对基线，**不可用于存基线**）
bash regression/preview.sh --fast
PREVIEW_SHOTS="06-a-f1-hall,03-b1f1-room1" bash regression/preview.sh --fast

# 园区相关工具
node tools/park_plan.mjs   维纳乐园_园区规格.json --apply   # 总平面：灯/树/凳/桌伞/花箱/指示牌/车位/景观
node tools/park_edge.mjs   维纳乐园_园区规格.json furnish_rules.json --style minimal --apply
node tools/park_steps.mjs  维纳乐园_园区规格.json --apply
node tools/park_normalize.mjs 维纳乐园_园区规格.json --apply # 园区几何归一化（模数/边界/重叠）

# 契约闸门（已并入 --fast）
node tools/check_orientation.mjs [--check]   # FRONT ↔ 素材注册表一致性（默认自动修）
node tools/test_ownership.mjs                # 托管契约自测（手工件不得被引擎改动）

# 重新 vendor three addons（升级 three 时）
npm pack three@0.186.0 && tar xzf three-0.186.0.tgz -C /tmp/three186
node tools/vendor_three_addons.mjs /tmp/three186/package/examples/jsm
```

## 三、决策记录

1. **addons 走 vendor 目录，不走 `npm i postprocessing`**：产物必须单文件离线、IIFE 内联；npm 版与 r186 内核版本漂移 + ESM 双重实例风险。vendor 目录带 `MANIFEST.json`（入口清单 + 文件清单 + 版本），`build.mjs --addons` 按 import 闭包做拓扑序内联，**闭包里出现非 `three` 的第三方依赖会直接报错**（防止悄悄引依赖）。
2. **`--addons` 默认关**：默认构建必须与基线产物逐字节一致（md5 `f8ec5b62…`），保证「改动 = 0 回归」可验证。S1 落地时改为默认开，并按下面第 3 条重采基线。
3. **S1/S2 的基线策略**：接 composer/环境光会改变颜色管线（ACES 输出要靠 `OutputPass` 复现），21 机位必然全变 → **S1+S2 一次做完、只重采一次基线**（FAIL 轮 → 目检 diff → `--save-baseline` → 终验全 0.0）。
4. **headless 只做数值/结构断言，不做像素基线**（实测结论）：Playwright+SwiftShader 与 GPU 基线差 0.07%~0.40%，超 0.1% 阈值；且单机位约 60s（全量 21 机位 35min+），不可用于日常像素回归。可用的场景：`orient_numeric.mjs`（108 件 theta 数值闸门，秒级）、addons 冒烟、非全黑/几何探测。

## 四、坑（本次新增）

- **`regression/diff.py` 缺基线会静默落盘**：`save_base or not os.path.exists(ref_p)` → 直接写 `regression/baseline/<name>.png` 并报 `BASELINE`。若把 orient 产物（`om-*`/`cu-*`）和主套件产物一起丢进 `/tmp`，会凭空在 `regression/baseline/` 造出 `om-*.png` 假基线。**相位之间必须清 `/tmp/*.raw /tmp/*.b64`**；发现误落盘就 `git checkout -- regression/baseline/` + 删未跟踪的 `om-*.png`。
- **`.gitignore` 带斜杠的 pattern 锚定仓库根**：仓库根从 `交接包/` 上移一层后，`regression/baseline/diff-*.png` 失效，必须写 `交接包/regression/baseline/diff-*.png`。
- 无 `lsof`/`caffeinate`：run_all 的 `caffeinate` 调用已 `|| true` 兜底；端口检测已改 `/dev/tcp`（原 `lsof` 在容器里恒失败 → 会反复"拉起"服务）。

## 五、S1 环境光 / S2 后处理（2026-12-01 落地，基线待重采）

**做了什么**（`viewer/viewer.js` 顶部「画质管线」区块）：
- **环境光**：`makeSkyTexture()` 生成 64×32 程序化天光 equirect（天顶→地平→地面三段渐变，昼/夜两套），经 `PMREMGenerator.fromEquirectangular` 转成 `scene.environment`。**不用 RoomEnvironment**——影棚盒子对室外园区太亮太匀，会让立面发白。
- **后处理**：`EffectComposer`（自建 HalfFloat + `samples:4` 的 RT 保留 MSAA）→ `RenderPass` → `GTAOPass`（接触阴影，radius 0.5m、blendIntensity 0.65）→ `UnrealBloomPass`（仅夜景，threshold 0.85 / strength 0.35）→ `OutputPass`（ACES + sRGB 必须在链尾，否则多 pass 之间丢色彩变换）。
- **单一出图入口** `renderFrame()`：动画循环、首帧、`__vena.renderFrame` 全走它。**回归采集脚本已改为调它**（原来直接 `renderer.render`，接后处理后会拍到"没接后处理的画"，与用户所见不符）。
- **配平**：`ENV_DAY 0.14` / `ENV_NIGHT 0.06`，半球光 `0.85`（日）/`0.15`（夜）——原 1.15/0.28 的补光挪了一部分给环境光，方向感更真实。
- **开关**：工具栏「✨ 画质」= 整条链路开/关（关掉退回直渲，供低配机与 A/B 对比）；`__vena.fxTune({env,hemi,sun,exposure,gtao,bloom,bloomThreshold,…})` 可在运行时调参目检。

**验证与坑**
- 色彩管线用中性灰 + 单色灯箱探针验过：材质路径「直渲 vs 后处理」逐像素一致（51/51、29/34/39 完全相同）；唯一系统性差异是 `scene.background` 走 ACES（直渲不 tone map 背景），夜景背景下可忽略。
- **踩坑：一度以为 composer 把夜景照成白天**。真因是测试脚本里 `setFX(false)` 同时把 `environmentIntensity` 归零，导致"直渲对照图"被压暗；同一次会话里半球光默认值又被我改过，两个变量混在一起。教训：**做 A/B 必须逐项验证**（`__vena.fxTune` 一次只改一个量），并且**像素读回用 `gl.readPixels`，不要用截图**（截图受合成时序/覆盖层影响）。
- 截图脚本的相机飞行要留足 1500ms+1200ms；用 500ms 会拍到未就位的机位（对比图跑偏）。
- SwiftShader 下单帧 50–80s（GTAO 全屏 16 采样），真机 GPU 是毫秒级；首帧因着色器编译在这台机器上是 12–15s，**Mac 上需要实测**（若 >2s 考虑把 GTAO 改成延迟启用）。

**首帧性能（2026-12-01 真机实测后修正）**：接上 composer 后真机首帧从 ~740ms 涨到 2581ms——原因不是 GTAO（软件光栅上 GTAO 只占 8ms/帧），而是**走渲染目标管线时每个材质都要额外编译一套 linear/no-tonemap 着色器变体**。处置：①`prewarmPipeline()` 启动期预编译 pass 着色器；②**首帧走直渲**（`fastFrame`），下一帧（双 rAF）再切到画质链并挂回 IBL——用户先看到画面，编译代价落在已经出图之后；③GTAO 采样 16→8。稳定态实测（SwiftShader）：直渲 4.06ms/帧、composer 无 GTAO 4.24ms、带 GTAO 12ms/帧。
真机复测（Mac）：**首帧 2581ms → 1032ms、共 2822ms → 1250ms**（改动前基线 ~740ms / ~1061ms），剩余 ~290ms 属一次性 RT 初始化成本，可接受。

**基线 v25（2026-12-01，本机 SwiftShader 生成）**：21 机位 + 14 朝向图已按新画面重采（1280×720，DPR 1）。**基线从此绑定本机渲染后端**——macOS GPU 采的图与 SwiftShader 的像素永远有 0.07–0.40% 差，跨机不可比（这也是为什么之前只能在一种机器上跑像素回归）。旧 v24 基线留在 git 历史里（commit 7405756 的 `regression/baseline/`）。

**P30 Bloom 过曝（已知问题，暂关）**：夜景开 `UnrealBloomPass` 会把整屏刷白——近距离点光（床头灯 80cd、台灯 160cd）在 HDR 里远超阈值 0.85，bloom 把大面积亮面当高光累加。第一版基线就拍出了 231 均值纯白图。处置：**默认关 bloom**（pass 保留，`__vena.fxTune({bloom:true})` 可手动试），待阈值调到 2–4 或改成"只对灯具 emissive 做选择性 bloom"再启用。

**采集提速（软件光栅专用）**：GTAO 半分辨率（1/4 成本）、采集 DPR 2→1（1/4 像素）、`regression/capture.js` 支持 `window.__CAP_FILTER` 局部重采、`driver.mjs` 认 `CAP_FILTER` 环境变量。21 机位一轮约 15 分钟、6 张夜景局部重采约 5 分钟。这次改动后 21 机位必然大差异，需在真机走一次 `run_all.sh` → 目检 `diff-*.png` → `--save-baseline` → 终验全 0.0（记为基线 v25）。

---

## 七、2026-12-04 现状校正（覆盖上文过期描述）

> 上文第五、六节写于 2026-12-01（v24/v25 时代）。以下为当前事实，**冲突时以本节为准**。

- **基线 v43 / 26 机位**：21 个室内+全景 + 5 个户外人视（广场/园路/入口/夜景/坡地）。全量一轮约 70 分钟（软件光栅，单张 40–70s）。
- **回归全自动**：`driver.mjs` headless 直接注入采集脚本，**不再需要人工粘贴**；`run_all.sh --fast` 约 40 秒跑完三道路径。
- **bloom 已启用**（选择性辉光）：只对 `lampGlow` 灯罩（`BLOOM_LAYER`）做半分辨率 pass，主链 `combinePass` 加性合成；P30 的"整屏刷白"问题已由图层隔离解决，不再是"默认关"。
- **新增户外整条线**（P52–P63）：园区体检 6 条、园区几何归一化、边界围合绿篱、入口台阶、总平面生成（灯/树/凳/桌伞/花箱/指示牌/车位标线）、景观构件（水池/土丘/坡道）、夜景亮窗、**局部真地形 + 摆件坐坡**。
- **两条架构契约**（P49/P50）：判定同源（`TOLERANCE`/`overlapAreaOf`/`overlapsOf`/`DESIGN_ADJACENT` 只在引擎定义，体检与渲染器都调这一份）；托管契约（`isManaged` 唯一判据，手工件在求解期间是不可动地形，写回时 `assertManualIntact` 直接抛错）。
- **三道快闸门**：朝向表一致性（自动修）、托管契约自测、108 件朝向数值闸门。
- **户外快速预览** `regression/preview.sh [--fast]`：4–8 分钟出 PNG，迭代期用它，**不要**用它存基线（P55 踩过：过滤态页面上下文不同，会把基线存坏）。
- 完整交付口径见 **`交付说明.md`**；最新变更与踩坑见 **`待办.md` P52–P65**。

---

## 八、2026-12-06 磁盘迁移：容器可写层 → NAS 宿主盘

**为什么**：项目原本在 DSH 容器的可写层（`/root/3D建模`），**容器重建即丢失**。

**现在在哪**：`/host/dsh/apps/3D建模`（容器内 `/host` = 宿主 `/vol1/1000`），原路径用符号链接接回：

```
/root/3D建模 -> /host/dsh/apps/3D建模
```

**迁移方式**（与 MAICUT 同款）：`cp -a` 全量复制 → 文件数/大小/git 状态三重校验 → `mv` 原目录为 `.bak` → 建 symlink → 验证 → 删除 `.bak`。

**验证记录**：复制后两边 **15365 文件 / 2.1G 完全一致**；`git status` 两边一致；快闸门五道 PASS（在 `/host/dsh/apps/3D建模` 上实跑）。

**两个必须记住的坑**：
1. **宿主盘会把权限位翻译成 700/755**，导致 `git status` 把近 500 个文件报成 mode change。处置：该仓库设 `git config core.fileMode false`（内容级比较仍然有效）。**如果哪天 git 突然报一大堆文件被修改，先看是不是 mode 而非内容**。
2. 项目里写死的 `/root/3D建模/...`（尤其是 `PLAYWRIGHT_BROWSERS_PATH=/root/3D建模/.pw-browsers`）**靠 symlink 继续可用**。容器重建后若 symlink 丢失，要么重建链接 `ln -s /host/dsh/apps/3D建模 /root/3D建模`，要么把这些硬编码路径改成 `/host/dsh/apps/3D建模`。

**已消除对 symlink 的硬编码依赖（2026-12-06 追加）**：全仓代码里已无 `/root/3D建模` 绝对路径——
- `regression/run_all.sh` / `preview.sh`：`PLAYWRIGHT_BROWSERS_PATH` 默认取 `$ROOT/../.pw-browsers`（脚本自身位置推导）。
- `test_vena_demo.mjs`、`砚坪乐/tools/test_renderer.mjs`：改为 `path.resolve(import.meta.url 的目录, …)` 推导项目根，并在 import 前用 `process.env.PLAYWRIGHT_BROWSERS_PATH ||= <项目>/.pw-browsers` 自举（配合 `await import('playwright')`）。
- 这些脚本原先写死 `file:///root/3D建模/交接包/维纳乐园_离线渲染器.html`，**渲染器改名后已整体失效**，一并改为 `交接包/MAIBuild.html`。
- 验证：`env -u PLAYWRIGHT_BROWSERS_PATH bash regression/preview.sh --fast` 正常出图；`node test_vena_demo.mjs` 正常（构建 469ms / 首帧 560ms）。

**路径速查**：

| 视角 | 路径 |
|---|---|
| 容器内 | `/host/dsh/apps/3D建模`（或经 symlink `/root/3D建模`） |
| 宿主 NAS | `/vol1/1000/dsh/apps/3D建模` |

**相关注意**：宿主用户 `MartinNas`（uid 1000）直接改文件可能遇到 root 属主，必要时 `chown -R 1000:1001`。`.dsh-created-plugins/` 可忽略（真正注册的插件在 `~/.dsh/profiles/web/created-plugins/`）。

## 发布模型：公版渲染器 + 项目交付产物（2026-12-07 定）

> 来源：用户明确要求。MAIBuild 是**公版渲染器**，能打开任意项目 JSON；我们所有渲染能力更新都落在
> 这一份公版上。每个项目调整完模型后，交付的是**内嵌该项目 JSON 的独立产物 + 链接**。

| 角色 | 产物 | 构建命令 | 打开行为 |
|---|---|---|---|
| **公版** | `MAIBuild.html` | `bash tools/publish.sh` | 欢迎页，可拖入/打开任意项目 JSON；**不得内嵌任何项目规格** |
| **项目交付** | `项目产物/MAIBuild-<项目键>.html` | `bash tools/publish_project.sh <键> <规格JSON>` | 直接进该项目模型 |

- 项目键必须 **ASCII**（`vena` / `yanping` …）：中文文件名走 URL 会被中间层二次编码成 404。
- 发布脚本会打印**已 URL 编码的链接**与绝对路径。
- 现有交付：
  - `项目产物/MAIBuild-vena.html` ← `维纳乐园_园区规格.json`（指纹 69c7f89b…）
  - `项目产物/MAIBuild-yanping.html` ← `砚坪乐/out/砚坪乐_渲染器规格.json`（指纹 a3fc5d9c…）

### 为什么必须显式钉 `--spec`

`build.mjs` 不传 `--spec=` 时会**默认内嵌砚坪乐规格**。若拿这样的产物当公版发布，打开会显示砚坪乐模型；
而 26 机位回归是显式 `loadFile(park-data.json)`，**像素比对完全抓不到**这类角色错位。

因此：
1. `tools/publish.sh`、`regression/run_all.sh` 的构建步骤都显式 `--spec=none`；
2. 快闸门新增 `③.34 产物角色断言`（`regression/check_embedded_spec.mjs`）：
   公版必须无内嵌规格、项目产物必须内嵌且**指纹与内容一致**（指纹用于"存回服务器"判断基线版本）。

## 2026-12-10 阶段小结（渲染质量 + 打开速度）

### 做了什么

| 方向 | 内容 | 结果 |
|---|---|---|
| **摆件几何** | 树：Lathe 锥度主干 + Tube 分枝 + 噪声树冠；小汽车：侧面轮廓挤出；展示柜/书架/吧椅精修；书架书本按材质合并 | 基线 v53；书架 mesh 90→24 |
| **材质细节** | 屋面按栋色差、窗玻璃四档色调、浮点 HDR 天空 | 基线 v54 |
| **真实天空** | Poly Haven CC0 照片（110KB）替换程序化天空，兼作环境反射源 | 基线 v55 |
| **打开速度** | 项目产物去掉冗余演示园区、公版改欢迎页、brotli、部署体积门禁 | 公版 2.97MB→**0.80MB** gz；维纳乐园 5.14→2.97MB |
| **分步展示** | `hd/` 素材包：4K 天空 + 真实 PBR 贴图（墙面/屋面/沥青/草地），构建后渐进替换 | 单文件不涨，展示上限提高 |

### 关键经验

1. **先删冗余再加素材**：项目产物曾同时内嵌演示园区与项目规格，白背 3.58MB。
2. **体积要变成门禁**：写进 `deploy_web.sh`，否则每次"就加一点点"最终会失控。
3. **采集必须确定性**：HD 素材在 `window.__CAP_W` 存在时跳过，否则基线不可复现。
4. **调参有上限**：单平行光 + 全局环境强度的架构下，材质/HDRI 调参空间已用尽（见 `docs/材质与HDRI_结论.md`）。
5. **HD 包是承载体不是万能药**：它决定"能加多好"，素材质量和机位距离决定"看起来多好"。

## 待办（2026-12-07 收口时留的两件）

### 1. 让并行会话改用统一的部署入口（否则公版持续被覆盖）

现象：另一条线仍会「带内嵌规格构建 → 直接 cp 成 `maicut/web/MAIBuild.html`」，
把公版换掉。本次已发生 3 次。`tools/deploy_web.sh` 的断言能**拦住自己的部署**，
但拦不住别人直接 `cp`。

要求对方改成：
```bash
cd /root/3D建模/交接包
node viewer/build.mjs --spec=<该项目规格> --out=项目产物/MAIBuild-<键>.html
bash tools/deploy_web.sh
```
禁止：`cp 任意构建 maicut/web/MAIBuild.html`；禁止 `node viewer/build.mjs` 不带 `--out=`
（默认写 `MAIBuild.html`，会污染公版）。

### 2. 重采回归基线（v49 之后已落后 7 笔视觉改动）

未入基线的改动：空气透视 + GTAO、路缘石、树木造型、路灯造型、沙发/挂画、地毯/茶几、长椅条板。
```bash
cd /root/3D建模/交接包
bash regression/run_all.sh --save-baseline   # 约 105 分钟（主套件 26 + orient）
bash regression/run_all.sh                   # 终验
```

## 公网交付现状（2026-12-07）

入口：`https://fnos-nas-1-2.tail2b10a6.ts.net/`（Tailscale Funnel → 127.0.0.1:8902 → `maicut/web/`）

| 路径 | 内容 | 首次 / 再次 |
|---|---|---|
| `/maibuild-index.html` | 落地页（自动生成） | 1.1s / — |
| `/MAIBuild.html` | 公版（不得内嵌项目规格） | 14s / 1.8s |
| `/MAIBuild-vena.html` | 维纳乐园 | 30s / 1.8s |
| `/MAIBuild-yanping.html` | 砚坪乐 | 13s / 1.8s |
| `/maibuild-manifest.json` | 版本清单（md5 / 规格指纹 / 生成时间） | — |

- 发布：`bash tools/publish_all.sh`（读 `projects.json`，一条命令全量重建 + 部署）
- 服务端：`maicut/src/server/static.ts` 支持 gzip 直发与 ETag/304；新增文件名要先加进 `WEB_FILES` 白名单，改完重启 8902
- 带宽：NAS 上行约 220 KB/s，首次下载 13–30s 是硬上限；再次打开走 304（0 字节）

## 能力：版本对比（2026-12-07）

`tools/spec_diff.mjs` — 两份项目规格 JSON 的差异报告，交付时回答"这一版改了什么"。

```bash
node tools/spec_diff.mjs <旧.json> <新.json>              # 文本报告
node tools/spec_diff.mjs <旧.json> <新.json> --json       # 结构化（给程序用）
node tools/spec_diff.mjs <旧.json> <新.json> --html=out.html  # 可交付的 HTML 报告
node tools/spec_diff.mjs <旧.json> <新.json> --tol=0.05   # 位置容差（默认 5cm）
```

**匹配策略**（决定"移动"能否被识别，而不是"删一个加一个"）：
- 建筑按 id；楼层按名称（缺省底标高）；房间按名称；摆件在**同一容器内按类型 + 就近位置**贪心配对
- 配对成功但坐标差 > 容差 → 判定为「移动」并输出 Δ 距离；参数（长度/颜色/层数等）逐个比对
- 覆盖：建筑/楼层/房间增删、房间尺寸与定位变化、摆件增删移与参数、园区摆件、材质表、场地、门窗记录条数

**退出码**：0 有差异 · 3 无差异 · 2 参数错误（可直接用于 CI 判断"这一版到底改没改"）。

实测：跨项目对比（维纳乐园 vs 砚坪乐）识别 402 处；合成改动（移一件 + 改房宽 + 删一件 + 加一件）4 处全部命中。

## 结构构件落地（2026-12-07，P0 完成）

数据源 `新项目/out/构件清单_柱墙校正.json` → 合并工具 → `园区.建筑.<id>.结构` → 渲染/清单/改造视角。

| 环节 | 落点 | 验证 |
|---|---|---|
| 合并 | `新项目/tools/merge_structure.py`（u,v→场地坐标；柱墙按层切分；门窗回填过梁） | 269/269 门窗命中；柱跨层切分后数量 ≥ 源 |
| schema | `docs/规格字段_结构.md` | 字段清单 + 已知限制 |
| 渲染 | `viewer.js` buildBuilding：柱/梁/墙按 (楼层,类型,承重/可拆) 合并；炸散随层、剖切可见 | B01/B02 各 2 层×3 类；只显结构件时柱网清晰 |
| 清单 | `tools/schedule.mjs` → `07-结构构件.csv`（柱/梁/墙/板 出量） | 柱 90/梁 108/墙 64/板 1 |
| 改造 | 工具栏 `⬚ 结构` / `🧱 可拆`（绿=可拆、红=承重） | 截图验证 |

**其余遗漏项同批修完**：楼板厚/玻璃内凹读 `全局建模规则`；门窗 `过梁` 按数据画；
砚坪乐楼梯 `扶手高_m`/`踢面` 读数据；C 栋南凸出从 `南凸出_m` + 轮廓推导（不再硬编码）；
E1 按 `外立面构造` 挂 `tex.corrugated` 波纹铁皮。

## 防复发机制（2026-12-07 定）

新增 `tools/spec_coverage.mjs`：列出「JSON 里有、消费方（viewer.js / schedule.mjs）不消费」的字段，
按 元数据 / 已烘焙 / 允许清单 / **未登记缺口** 四类判定；`--strict` 已接进快闸门（③.345），未登记即 FAIL。
允许清单 `docs/coverage_allowlist.json` 每条必须写原因与复核日期。

流程规则见 `交接包/AGENTS.md` 的「五步落地检查表」：数据产出 → schema → 渲染器 → 清单/UI → 回归固化。

## 2026-12-17 macOS 适配 + Mac 基线集 mac-arm64

当前开发机：macOS 27.0.1 / Apple M1（arm64）/ ANGLE Metal；工作区 `/Users/wang/projects/3D建模`。
容器时代的 `/root/3D建模`、SwiftShader 基线是历史记录。

**适配**（commit 88a1b2e）：bash 3.2 花括号、`wc -c` 替 `stat -c`、去 setsid、
`PLAYWRIGHT_BROWSERS_PATH` 前置、`regression/headless/browser.mjs` 统一启动
（macOS 用完整 Chromium + ANGLE Metal，非 headless-shell）。
验证：`source ~/projects/3D建模/.venv/bin/activate && cd 交接包 && bash regression/run_all.sh --fast` PASS。

**换机 → 新增第三套基线 `baseline-mac-arm64/`（+ `orient_matrix/baseline-mac-arm64/`），1280×720**：

- 先用 Linux/SwiftShader 基线（默认 `baseline/`）跑一轮全量（不存基线）：主套件 26 机位 **15 张 CHANGED**
  （0.53–7.60%，最大 `11-f1prairie-day` 7.597%）、orient 数值 108 PASS、像素 14 张 CHANGED 0.36–0.73%。
  差异热图集中在木地板/水磨石纹理区 + 轮廓边缘、平均幅度低 → **跨后端纹理过滤/抗锯齿差，不是内容回归**
  （与 README「跨机 0.07–10.9%」一致）。
- 用 `REG_BASELINE=mac-arm64` 重采并 `--save-baseline`（26 + 14 张）；随后再跑一轮全量终验：
  **26 机位全 PASS（最大 0.419%，噪声分类）、orient 108 数值 + 14 像素全 PASS**。
- 命令：

  ```bash
  REG_BASELINE=mac-arm64 bash regression/run_all.sh --save-baseline   # 重采（改视觉后也要重跑）
  REG_BASELINE=mac-arm64 bash regression/run_all.sh                    # 终验
  ```
- `baseline-mac/`（2560×1440，v24 时代）仍只作历史参照；`baseline/`（Linux/SwiftShader）不动。
