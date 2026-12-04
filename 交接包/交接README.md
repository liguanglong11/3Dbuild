# 维纳乐园陈设工具链 · 交接 README（给接手开发的 AI）

> 生成：2026-12-01。读完本文件 + `docs/能力总览_三期方向.md` + `待办.md`，即可理解全部技术路线并继续开发。
> 本项目 27 个迭代（P1–P27）全部完成，回归基线 v24 全 0.0 PASS。

## 一、这是什么

一个**单文件离线 3D 园区陈设工具**：上传一份园区规格 JSON（园区→建筑→楼层→房间→摆件五级），渲染器秒级生成可交互 3D 场景；furnish 引擎按「设计风格包」一键自动陈设（布局/色彩/材质/光照/空间材质五通道）；AI 生成通道（Tripo API）可持续产出摆件模型并入库。全程可保存回 JSON、可导出 GLB，零联网依赖（AI 通道除外）。

## 二、文件地图

| 路径 | 作用 | 改它的情况 |
|---|---|---|
| `维纳乐园_离线渲染器.html`（5.78MB） | **最终交付物**：双击即开的单文件渲染器（three.js r186 + 数据 + furnish 引擎全部内嵌）。是构建产物，**不要手改** | 数据/规则变更后重建 |
| `viewer/viewer.js` | 渲染器真正源码（约 3400 行）：场景构建/面板/摆件系统/实例化/朝向语义/吸附/色彩材质通道/夜景/交互 | 一切渲染器功能开发 |
| `viewer/build.mjs` | 构建器：three core+module 拼 IIFE + GLTFLoader/Exporter + viewer.js + 园区 JSON + furnish_rules + asset_registry + furnish 引擎 → 单文件 HTML | 新增内嵌资源时 |
| `vena-park/node_modules/three/` | three.js r186 依赖（build 用，保留许可文件） | 升级 three 时 |
| `维纳乐园_园区规格.json`（3.6MB） | **数据唯一真理**：园区规格 + 全部陈设结果 + 摆件模板库（12 模板）+ AI 溯源字段 | 数据变更的唯一落点（经引擎/渲染器写回） |
| `furnish_engine.mjs` | 陈设引擎（node、零依赖、同构）：模板匹配/公式求值/落位算子/**13 张布局卡片**/五通道/增补家具机制；**几何判定与阈值的唯一来源**（`TOLERANCE`/`overlapAreaOf`/`overlapsOf`/`DESIGN_ADJACENT`），体检与渲染器都调这一份 | 陈设逻辑开发 |
| `furnish_rules.json` | 规则库：12 维度通道/全局约束/**6 功能模板**（含会客区，当前未启用）/**13 设计模式卡片**/**4 风格包**/增补家具/**家具尺寸表（48 类）**/**灯具光源** | 风格与规则调参（**纯数据即可新增风格包**） |
| `asset_registry.json` | 素材登记处（**46 条**：类别/正面轴/体积预算/缺口清单）＋ **单价表（48 项，造价估算基准）**；渲染器与引擎按 id 引用 | 新增素材类型时登记 |
| `tools/audit.mjs` | **陈设体检**（CLI + 渲染器按钮「🔍 陈设体检」）：室内 5 条（出界/未贴墙/柜面朝墙/窗前遮挡/重叠/动线/窗墙比）+ **户外 5 条**（占路/广场侵占/压草/穿建筑/出场地）→ `04-陈设体检.csv`；判定与阈值全部取自引擎 | 增删检查规则 |
| `tools/schedule.mjs` | **陈设清单导出**（CLI + 渲染器按钮）：房间面积表 / 陈设清单 / 类型汇总 / 造价汇总 → CSV；单价来自 `asset_registry.单价表` | 导出格式或统计口径变更 |
| `tools/park_plan.mjs` | **园区总平面生成**：沿路布灯 12m / 对侧行道树 / 广场坐凳 / 桌伞成组 / 花箱 / 指示牌 / 车位标线 / 景观构件 / 山顶树 | 户外布置规则变更 |
| `tools/park_edge.mjs` / `park_steps.mjs` / `park_normalize.mjs` | 边界围合绿篱 / 入口台阶 / 园区摆件几何归一化（模数·边界·重叠） | 户外几何规则变更 |
| `tools/check_orientation.mjs` / `test_ownership.mjs` | 两道契约闸门：朝向表一致性（默认自动修）/ 托管契约自测 | 已并入 `run_all.sh --fast` |
| `交付说明.md` | **一页纸交付**：能力清单/命令/数据快照/架构契约/已知边界/接手建议 | 交付或交接时先读这份 |
| `tools/glb2tpl.py` | GLB→JSON 模板件转换器：rev 旋转体拟合 / box-v2 聚类 / **box-v3 圆柱拟合**；纹理均值取色 | AI 件入库时 |
| `props/` + `props/styles/` | AI 生成 GLB 原件 + 风格重贴变体 + 预览图（Tripo API 产物，勿删——模板重转依赖） | — |
| `regression/` | 回归体系（见第五节） | — |
| `docs/` | `AI生成通道_立项.md`（AI 通道规格）、`能力总览_三期方向.md`（**能力地图 + 三期六方向完成度对照**）、`PROJECT.md`（环境事实与决策记录，含 2026-12-04 校正节） | 能力或方向变化时同步 |
| `待办.md` | 全部 **P1–P65** 战史 + 沉淀教训（每条末尾的「沉淀：」是踩坑记录，务必读） | 完成新任务时追加条目 |
| `furnish_engine_立项书.md` | 引擎一期立项书（schema v1 设计意图） | 参考 |
| `seed_furnishing.py` / `seed_props.py` / `migrate_hierarchy.py` / `gen_test_glb.mjs` | 历史一次性脚本（幂等，可参考写法） | — |
| `assets/kaykit/` | KayKit Furniture Bits（CC0，107 gltf）——参数化生成器的造型来源 | — |
| `维纳乐园_园区规格_备份.json` | 数据备份 | — |

## 三、快速开始

```bash
# 1. 打开渲染器：直接双击 维纳乐园_离线渲染器.html
#    （或起静态服务：python3 -m http.server 8937 → http://localhost:8937/维纳乐园_离线渲染器.html）
# 2. 数据/规则改完后重建单文件：
node viewer/build.mjs
# 3. 引擎陈设（CLI）：
node furnish_engine.mjs 维纳乐园_园区规格.json furnish_rules.json --building B1 --floor 2 --style chinese-garden --apply   # 先 --dry-run 看规划
# 4. 全量回归（开发纪律，见第五节）：
bash regression/run_all.sh            # FAIL 轮
bash regression/run_all.sh --save-baseline   # 目检确认差异预期后存档
bash regression/run_all.sh --skip-apply      # 纯渲染器改动
```

## 四、技术路线（已经定死的决策，勿轻易推翻）

1. **单文件离线优先**：默认双击即开、零联网、零 AI 依赖。AI 功能必须可开关、可降级。
2. **JSON 即真理**：渲染器/引擎的一切编辑幂等写回规格 JSON；渲染器 HTML 永远是构建产物，正源在 `viewer/viewer.js`。
3. **数据驱动模板**：摆件模板库条目 = 部件表（cyl/box/sph/cone + 材质族 + 颜色），渲染器 `tplGen` 现场生成几何——**模板升级是纯数据操作，渲染器零改动**。
4. **确定性**：引擎零随机数；程序化纹理 mulberry32 种子固定；同一输入必须同一输出（回归体系的根基）。
5. **风格包即插即用**：新风格 = `furnish_rules.json` 加一个风格包块（布局引用/色彩板/材质触感/空间材质/光线/密度/增补家具），引擎渲染器零改动。
6. **语义常识锚**：垫褥永远是布、木纹不上布艺、瓶花不进大开间、茶点不进卧室——生活常识前置写进通道语义，别等用户看图揪错。
7. **朝向语义四线对齐**：`GEN_FRONT` 注册表 + `FRONT_ROT` 全表是渲染器/引擎/自然语言/吸附的唯一约定，改动必须跑 orient_matrix 回归。

## 五、回归体系（每次改代码必跑）

```bash
bash regression/run_all.sh [--skip-apply] [--save-baseline]
```
流程：14 层引擎重应用 → 重建 HTML → 主套件 21 机位像素对比 → orient_matrix 双闸门（108 件朝向数值 + 14 张像素）。
- 工作法：**FAIL → 目检 diff 高亮（regression/baseline/diff-*.png）确认是预期变更 → --save-baseline 存档 → 再跑一轮终验须全 0.0**。
- 采集需人工配合：脚本提示后在渲染器页签粘贴 `regression/capture.js` / `regression/orient_matrix/capture_orient.js` 全文（约 25s/30s），先 `rm -f /tmp/*.raw` 防污染。
- 关键坑（全部来自实战，README.md 基线版本条目有详录）：
  - 像素对比必须走**默认帧缓冲 readPixels**（WebGLRenderTarget 读回不可比）；采集页签必须可见（隐藏页签首帧正常后续全黑，有黑帧守卫）。
  - 改完必须 `node viewer/build.mjs` 重建 + 页签重新 loadFile 喂正式 JSON，否则采到 stale 数据（假 PASS）。
  - `--save-baseline` 后必须再跑一轮终验。
  - macOS 会清 /tmp；采集粘贴必须等脚本相位提示后再贴。
  - JSON 键含生僻字要核码点（「侘」0x4f96/0x4f98 错乱教训）。
  - 引擎公式求值器**不支持三元运算符**，阈值过滤写 `floor(密度/0.6)` 算术形。
- 基线版本史见 `regression/README.md`（v1→v24，每条含变更原因与教训）。

## 六、当前状态快照

- 回归基线 **v24**（21 机位 + orient 双闸门全 0.0）。
- 摆件模板库 12 模板（6 基础 + 6 风格变体「原名·风格」）；props/ GLB 12 件。
- 四风格包挂载：A/B/B1/D=minimal（部分层）、B1=chinese-garden、C=wabi-sabi、F=prairie，共 14 层陈设，全园 500+ 件。
- 渲染器 9 项用户可感知功能见 `docs/能力总览_三期方向.md` 第二节。
- 唯一未清技术债：R3F 触发线（出现面板多标签/撤销重做升级/drei 生态/多人协作信号时再评估；默认不动摇单文件架构）。

## 七、下一步做什么（三期方向，详见 docs/能力总览_三期方向.md 第四节）

按优先级：① 视觉质量升级（S1 光照环境 PMREM+ACES+阴影 / S2 后处理 GTAO+SMAA+bloom / S3 材质法线粗糙度 / S4 几何倒角——注意回归大基线策略）；② 陈设方法论：定量→动线计算/采光分析/户型自适应；③ 大师理念结构化全维度；④ 渲染器内 AI 入口；⑤ 摆件库规模化；⑥ BIM 化导出。

**接手建议：先跑一次 `bash regression/run_all.sh --skip-apply` 走通回归全链路（确认环境 OK），再从三期方向选题开工。**

## 架构约定（P49）

- **托管契约**：`isManaged(p)` 是判断「谁拥有这件摆件」的唯一判据（引擎件 `eng-` 前缀）。引擎只生成/回收托管件。
- **手工件是地形**：房间里的手工件在求解期间进 `FIXED_OBSTACLES`，所有落位、消解、兜底都必须避让——**不要再手工挪手工件去迁就引擎**。
- **判定同源**：几何阈值与判定函数只在 `furnish_engine.mjs` 定义并导出（`TOLERANCE`/`overlapAreaOf`/`overlapsOf`/`DESIGN_ADJACENT`），体检 `tools/audit.mjs` 与渲染器都调这一份，禁止各写一套。

---

> **要做交付/交接，先看 [交付说明.md](交付说明.md)**：一页纸讲清产品是什么、能干什么、怎么跑、当前数据快照、架构契约、已知边界与接手建议。
