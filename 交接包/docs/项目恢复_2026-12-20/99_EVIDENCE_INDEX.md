# 99 · EVIDENCE INDEX（证据索引 / 复核命令 / 数值）

> 2026-12-20 审计，冻结 `master @ ffd5a82184fd078b310936d8dc42deb972c1de6f`。

>
> **2026-12-20 晚追加**：GitHub 远端 <https://github.com/liguanglong11/3Dbuild> 已建立；Project Workbench 已接入。
> 文中「未配置 remote / 未接 Workbench」是审计当时（`ffd5a82`）的事实，现已补建。
> 本文件是 00–06 中结论的出处。命令都在 `/Users/wang/projects/3D建模` 或 `交接包/` 下执行。
> 本文件里的临时路径（`/private/tmp/...`）不入库；如需复核请重跑命令。

## E-01 环境 / 身份

| 项 | 结果 | 命令/来源 |
|---|---|---|
| pwd/repo root | `/Users/wang/projects/3D建模` | `pwd`; `git rev-parse --show-toplevel` |
| branch / HEAD | master / `ffd5a82…` | `git branch -vv`; `git rev-parse HEAD` |
| commit count | 205 | `git rev-list --count HEAD` |
| other branch | `s1-env-postfx e9b6d33` (4 commits) | `git branch -vv` |
| remote | **无** | `git remote -v` 空；`.git/config` 无 remote |
| head date | 2026-12-17 22:57:03 +0800 | `git log -1` |
| OS / CPU | macOS 27.0.1 / Apple M1 arm64 | `sw_vers`, `uname -m`, `sysctl` |
| node / playwright / three | v20.19.5 / 1.65.1 / 0.186.0 | `node -v`; `npx playwright --version`; `three/package.json` |
| python / venv | 3.9.6；pip 仅 pillow 11.3.0、zstandard 0.25.0 | `pip list` |
| 缺失 Py 依赖 | numpy/ matplotlib/ trimesh/ ezdxf/ shapely 均 ModuleNotFoundError | `python3 -c "import …"` |

## E-02 工作区（2026-12-20）

| 项 | 值 | 命令 |
|---|---:|---|
| status lines | 469 | `git status --porcelain | wc -l` |
| modified tracked | 11 | `git status --porcelain | grep -c '^ M'` |
| untracked | 458（新项目 457 + `交接包/ab_spec.json` 1） | `git status --porcelain -uall | grep '^??' | …` |
| diff stat | 11 files, +5119 / −766 | `git diff --stat` |
| tracked modified list | `交接包/项目产物/MAIBuild-vena.html`; `新项目/out/B03_建筑.glb`; `新项目/out/构件清单_柱墙校正.json`; `新项目/out/构件编号表.csv`; `新项目/out/梁_柱网校正.csv`; `新项目/out/门窗表_修.csv`; `新项目/tools/build_b03_glb.py`; `砚坪乐/out/model_preview.png`; `砚坪乐/out/model_preview_2.png`; `砚坪乐/params/围栏删除.json`; `砚坪乐/params/摆件覆盖.json` | `git diff --name-only` |
| mtimes | 12-07 → 12-16（早于 12-17 mac）| `stat` |

## E-03 GitHub / Workbench

| 检查 | 结果 | 命令 |
|---|---|---|
| `git remote -v` | 空 | 同上 |
| GitHub 公开仓 API | `https://api.github.com/users/liguanglong11/repos?per_page=100` → 5 个，无此项目 | curl + python |
| Workbench registry | `~/.dsh/project-workbench/registry.json` 有 5 个项目（project-workbench / aipm / maisland-studio / maicut / ai-dos），无 3D | 读 json |
| `workbench_status` | “No Project Workbench project matches this workspace” | tool 调用（本轮）|

## E-04 文件与体量 / 哈希（2026-12-20）

| 文件 | 字节 | 行数 | sha256 |
|---|---:|---:|---|
| `交接包/MAIBuild.html`（公版，构建产物）| 3,279,578 | — | `f4298a8e…` |
| `交接包/维纳乐园_园区规格.json` | 3,695,082 | — | `69c7f89b…` |
| `交接包/furnish_rules.json` | 34,807 | — | `1b858820…` |
| `交接包/viewer/viewer.js` | 377,020 | 7,102 | `389c2966…` |
| `交接包/viewer/build.mjs` | 25,177 | 407 | — |
| `交接包/furnish_engine.mjs` | 88,241 | 1,434 | `38a822a5…` |
| `交接包/tools/audit.mjs` / `schedule.mjs` | — | 426 / 333 | — |
| `交接包/regression/run_all.sh` | 12,346 | — | — |
| `交接包/regression/README.md` | 62,908 | — | — |
| 项目产物：vena / martins / yanping | 6,974,745 / 3,603,558 / 4,233,572 | — | — |
| hd/ 素材包 | 2.1 MB, 23 文件 | — | — |

## E-05 数据计数

```
维纳乐园：9 建筑 [A,B,B1,C,C1,D,E1,E2,F]；17 层；51 房；
房间摆件 987 + 园区摆件 350 = 1337；用到的类型去重 46；模板库 12；材质表 22。
furnish_rules：维度通道 12；全局约束 6（另有 _说明）；设计模式卡片 13；
风格包 4；家具尺寸 48；灯具光源 5；常识规则库 6；朝向语义 7。
asset_registry：素材 46；缺口 6；单价 48。
基线：主 26 张（1280×720）；orient 14 张；108 个 theta 数值。
target dirs: regression/baseline (26 png + 25 diff), baseline-mac (21 png), baseline-mac-arm64 (26 png),
orient_matrix/baseline* 各 14。
新项目 out/MAI_spec.json：3 建筑 B01/B02/B03，5 层，14 房间，0 摆件，0 模板。
砚坪乐 out/砚坪乐_渲染器规格.json：3 建筑 Z06/Z07/Z09，0 楼层，123 园区摆件，有园区构件。
```
复核命令：`python3` json 计数脚本（见 `02 §2.2` 的数字；`docs/项目恢复_2026-12-20/` 可重写）。

## E-06 代码锚点（viewer.js 行号为 HEAD ffd5a82）

| 功能 | 位置 |
|---|---|
| 基础几何 helpers | `viewer/viewer.js:12–190` |
| `buildBuilding` | `:260` |
| `roomGeoms` | `:764` |
| `buildRooms` | `:939` |
| `buildSite` | `:1047` |
| `PROP_GENS`（42 个 key：41 参数化 + glb） | `:1653` |
| `genByName` / `tplGen` / `GEN_FRONT` | `:2553` / `:2563` / `:2589` |
| `buildProps` | `:2734` |
| 自然语言摆件 | `:2966` |
| `runFurnish` / `runFurnishAll` / `runSelfCheck` | `:3407` / `:3509` / `:3538` |
| `exportGLB` | `:5156` |
| 撤销重做 | `:5188` |
| 摆件面板 | `:5248` |
| 画质管线 | `:5808` |
| `runAuditExport` | `:6764` |
| `window.__vena` | `:6896` |
| 砚坪乐围栏删除 | `:6986` |
| localStorage 面板折叠 | `:3431–3458` |

## E-07 本轮测试（2026-12-20，VERIFIED）

```
$ cd 交接包 && source ../.venv/bin/activate && bash regression/run_all.sh --fast
→ 基线集: regression/baseline
→ ① 引擎重应用 14 层 OK；告警行数 0
→ ② 构建公版 3.04 MB（--spec=none）
→ ③ 服务就绪
→ ③.3 朝向表 48 类 0 问题
→ ③.34 产物角色断言 4/4（vena 指纹 69c7f89b…）
→ ③.345 规格落地：196 叶 / 未消费 59（元数据30 / 烘焙26 / 允许3 / 未登记0）
→ ③.348 健壮性 4/4
→ ③.35 diff 分类自测 3/3
→ ③.4 托管契约 PASS
→ ③.5 orient 数值 108 PASS（像素 0 张，--fast 模式）
→ EXIT 0 · 快闸门 PASS
```
日志：`/private/tmp/recovery_fast_20261220.log`

其他本轮命令：
```
node tools/schedule.mjs 维纳乐园_园区规格.json --out /private/tmp/recovery_cli
 → 9 栋 · 51 间 · 7706.61 m² · 1337 件（室内 987 + 园区 350）；96.9–256.1 万元；7 CSV
node tools/audit.mjs 维纳乐园_园区规格.json --out /private/tmp/recovery_cli
 → 92 条，高 0 / 中 0 / 低 92；相邻(设计) 79、动线受阻 10、窗墙比 3
node --check 12 个 JS → 全部通过；json.load 4 个 → OK
```
旧 `导出/体检摘要.md` 写「问题 0 条」（12-04）— 已过时/或 `--min 中` 口径；
默认 CLI 的 `--min` 是 `低`（`audit.mjs:391`）。

## E-08 全量回归（2026-12-17，历史实测，本轮引用）

- 对 Linux/SwiftShader `baseline/` 全量（不存基线）：主套件 **15/26 CHANGED**（0.527–7.597%，
  最大 11-f1prairie-day 7.597%）；orient 数值 108 PASS、像素 0.363–0.733% CHANGED。
  差异热图集中在木地板/水磨石纹理 + 轮廓边缘、平均幅度低 →
  跨后端（SwiftShader vs Apple Metal）差异，非内容回归（README「跨机 0.07–10.9%」）。
- `REG_BASELINE=mac-arm64` 重采（26+14 张，1280×720）+ 终验：**26/26 PASS**（最大 0.419%，
  `p4bdorm-d-day` 噪声分类）、orient 108 数值 PASS + 14 像素 PASS（最大 0.091%）。
- 日志：`/private/tmp/mac_arm64_save_baseline.log`、`/private/tmp/mac_arm64_verify.log`（临时）
- 提交/文档：`ffd5a82`；`regression/README.md:131`（v56-mac 条目）；`PROJECT.md:287`。

## E-09 文档行号（HEAD ffd5a82，2026-12-20）

- `docs/PROJECT.md`（已加本包指引后）：一、环境 11；二、命令 30；三、决策 68；五、S1/S2 81；七、现状校正 107；
  八、迁移 122；发布模型 155；2026-12-10 小结 181；待办 201；公网 227；能力 243；
  结构 263；防复发 279；2026-12-17 mac 287。
- `docs/能力总览_三期方向.md`：一、能力地图 10；三、已知限制 57；四、完成度 68；六、建议下一步 92。
- `regression/README.md`：基线集 105；基线版本 130；v56-mac 131；v56 132。
- `交付说明.md`（已加本包指引后）：能力 26；命令 75；数据快照 145；架构 166；已知边界 193；文件地图 206。
- `交接README.md`：这是什么 6；技术路线 53；回归 63；状态 80；下一步 88。
- `待办.md`：P90 在 514–518 行；P91 在 519–522 行；全文 142,293 B。

## E-10 历史来源

- Kimi wire.jsonl：`~/Library/Application Support/kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/sessions/`
  - `wd_18-20-33-59e7b170_cdbf3113daa4`（2026-11-25 18:20，27 prompts）
  - `wd_22-14-51-93aa556f_9a16559622a0`（2026-11-26 22:14，5）
  - `wd_22-44-38-deed4a0f_9a24cb5b6002`（2026-11-26 22:44，118，最大 45,863 events）
  - 读取：解析 JSONL 中 `type == "turn.prompt"` 的 `input[].text`；原话摘录见 `90`。
- 旧 v10 交接包：`~/Desktop/MyDoc/纳维乐园/维纳乐园交接包-v10/00-先读我-交接说明.md`（2026-11-25）；
  `…/维纳乐园园区模型-使用说明.docx`。
- 早期建模：`~/Documents/kimi/tasks/2026-11-25/纳维乐园/modeling/design-brief.md`。
- 源码归档：`~/3d-src-20261214.tar.gz` 内 `.git/config` 同样无 remote。

## E-11 其他本轮查过的事实

| 事实 | 结果 |
|---|---|
| 公网 3 URL | 全部 HTTP 404（`curl -m 8` 返回 404, size 19）|
| `发布/manifest.json` | 生成于 2026-12-09T03:29Z，写 size 6,808,264 / md5 6ca1e389…；当前公版 3,279,578 / f4298a8e… → **过时** |
| `projects.json` martins 路径 | `/root/3D建模/新项目/out/MAI_spec.json`；本机不存在 → `publish_all.sh` 会「跳过 martins」 |
| `新项目/tools/libredwg/dwg2dxf` | `ELF 64-bit LSB pie executable, x86-64, Linux` |
| `.venv` 缺失依赖 | numpy / matplotlib / trimesh / ezdxf / shapely 都不在 |
| `export`/`导入` 等 | 未本轮验证 |
| docs 数字 vs 实测 | 能力总览：v43 / 26 机位 / 46 生成器（应 42 PROP_GENS 项）/ 5.78MB（现 3.28MB）；交付说明：基线 v43 / 提交 47（现 205）/ 体检 0（现 92 低）|

## E-12 复核建议（对 ChatGPT）

1. `git log --oneline | head` 看是否仍是 `ffd5a82`（若有新 commit，需按新冻结重审）。
2. `cd 交接包 && source ../.venv/bin/activate && bash regression/run_all.sh --fast`（约 1–2 分钟）。
3. `REG_BASELINE=mac-arm64 bash regression/run_all.sh`（全量，约 2 分钟；会重写 tmp；不存基线）。
4. `node tools/schedule.mjs … --out /tmp/x`、`node tools/audit.mjs … --out /tmp/x`。
5. 打开 `docs/项目恢复_2026-12-20/` 读 00→06。
