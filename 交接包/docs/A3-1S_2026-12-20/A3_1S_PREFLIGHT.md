# A3-1S Preflight — Gate 0（2026-12-20）

> 状态：**Gate 0 = GO（进入实现），但带已登记的数据限制**。仅 B1 1F 146.01 m² 概念设计切片。
> 证据：`evidence/a3_1s_preflight.json`（本工作树实查）；没有写旧维纳 JSON。

## 0. 授权与工作区

| 项 | 实查 |
|---|---|
| 授权 | Human 2026-12-20 A3-1S 正式实施指令：**仅 B1 1F 垂直切片**，assessment 已完成（CONDITIONAL GO） |
| A3 assessment 基线 | round `3DBUILD-20261220-05`，fixed `a42a0b1d951660cba84e1a2ce5d936856e011ef6`，publication `f8256bb57d1209c16ae91582ec211d532b60713f` |
| A2-0 已接受 | fixed `4ee5ff9ade69f1746e06a09ca9a3f42265369c5f`，base `77157a6`，A2 round 04 |
| main 起点 | `6b73f8577012ae82c5fc7c43230dc3467871cb7e`（A3 assessment 发布记录；GitHub API 一致） |
| A3-1S worktree | `/Users/wang/projects/maibuild-a3-1s`，branch `a3-1s`，base `6b73f85` |
| 原工作区 | `/Users/wang/projects/3D建模`，`master` = `6b73f85`；**469 dirty 仍为 469**；未清理/未提交 |
| 旧维纳 JSON sha256 | `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`（未变） |
| Workbench before | current r12、plan r6、current_phase `A3-AS`（assessment only）；本轮开始更新 A3-1S 状态 |
| A2-0 tests | 本 worktree `node --test mbp/test/*.test.mjs` → **59/59 pass** 之前基线；实现后要求仍通过 |
| A2-0 limits | 仍存在：QueryIndex 第一次 29.85ms vs 26.07ms；commit 全量 validate/hash；无 shard GC；同 revision 外改 cache 盲区；无多 host/断电 | 

A3 遗留 Findings（本轮输入，不修改其文字；状态由 Workbench 管理）：
- `A3-F-01` `__corr.面积` 是走廊矩形，不是房间面积；
- `A3-F-02` Vena 无 wall/slab/column/beam / `结构` 字段，旧文件“**不作为施工或下料依据**”；
- `A3-F-03` MBP 无 zone/program/capacity 求值、48/51 空间无 `功能`；
- `A3-F-04` 只有家具/软装价（B1 1F 19,480–54,900），无装修人工/辅材/机电等；
- `A3-F-05` 照片/旧 DWG 不在 repo/MBP 且未标定；源视频未找到；
- `A3-F-06` Manifold/Blender/OCCT/IfcOpenShell 等仍只是候选，未实测。
（另：本轮禁止引入这些工具。）

## 1. B1 一层几何与空间的重新核实

数据从当前 A2-0 `importLegacyVena` 到临时项目后读取（不写生产）：

| 空间 | MBP ID | 几何 `x_m, y_m, width_m, depth_m` | 宽×深 | 现有陈设 |
|---|---|---|---:|---:|
| 房间1（南） | `vena.space.B1.0.0` | `-46.2, 56.72, 15.87, 3.70` | **58.719 m²** | 17 |
| 走廊 | `vena.space.B1.0.1` | `-46.2, 60.42, 15.87, 1.80` | **28.566 m²** | 5 |
| 房间2（北） | `vena.space.B1.0.2` | `-46.2, 62.22, 15.87, 3.70` | **58.719 m²** | 17 |
| 合计 | — | — | **146.004 m²** | **39** |

- 相邻：房间1 的 `y+depth=60.42` = 走廊 `y`；走廊 `y+depth=62.22` = 房间2 `y`。三矩形无缝相邻（无重叠）。
- 面积与旧 `01-房间面积表.csv`/`05-造价汇总` 的 58.72/28.57/58.72 → 146.01 m²（四舍五入）一致。
- `manifest.units = { length: 'm', angle: 'deg' }`；`crs = site-local`；所有空间几何用同 Site-local 2D 坐标（x east, y north，旧数据约定）。
- 全 Vena MBP：1583 entities / 1657 relations / 2 assets；9 building/17 level/51 space/129 opening/1337 prop；`wall/slab/column/beam` 实体数都是 **0**；Vena 无 `结构` 字段。
- 旧规格文件说明明确：**“照片推定第九版…供 AI 或建模程序完整复刻园区 3D 粗模型；不作为施工或下料依据”**。

### 1.1 面积口径（防 `__corr` 陷阱）

A2 `legacy-vena` 已跳过 `__corr` 派生字段。本 preflight 再次确认：
`furnish_engine.mjs` 把**走廊矩形**赋给本层每个房间的 `__corr`；B1 1F 三者的 `__corr.面积` 都是 28.566。
因此本切片所有 area 由 `space.geometry.width_m × depth_m` 计算；**不读取 `__corr`**，也不把它当房间面积。
（`__corr` 只在旧 viewer 门朝向上用，不是 MBP canonical 字段。）

## 2. 南立面入口（唯一入口）的几何核实

对应 MBP opening：`vena.opening.0067`（`type=opening`，attrs 中 `建筑=B1, 楼层=一层, 立面=南, 构件=玻璃双扇门, 洞口宽_m=1.8, 洞口高_m=2.2, 水平定位_m=14.72, 洞口底相对道路标高_m=0.45, 依据=用户确认, 置信度=高`）。

- 旧 `viewer.js` 的立面定位表：`B1|南`：`s0=0→s1=16.4675`，from `[-46.4971,56.417]` to `[-30.0296,56.417]`。
- 用“**洞口中心到本立面起点的距离**”计算：center x = `-46.4971 + 14.72 = -31.7771`，y=56.417。
- 门洞宽度 1.8 → `x ∈ [-32.6771, -30.8771]`，**在房间1的 x 范围 [-46.2,-30.33] 内**。
- 房间1 南内边 y=56.72 与立面 y=56.417 相差 **0.303 m**（旧 viewer 的墙厚/内缩；数据未给“墙厚”字面值）→ 可用性判定用房间1内边；不把它称建筑墙厚。
- 1 层仅此 1 条门窗记录；无独立窗。门**实际开启方向/门扇摆向未在数据中**（不推断）；本切片门净空取“模型内侧地面 1m × 门洞宽”，并在结果中标 `ASSUMPTION_BASED`。

**内部门（重要限制）**：数据里的每个房间有 `门洞:{宽_m:0.9,高_m:2.05}`，但没有位置/连接关系。
旧 `viewer` 用 `roomDoorSpec` 从走廊中心夹取位置；B1 1F 的推导值是：
- 房间1：北墙、x 中心 `-38.265`、宽 0.9 m；
- 房间2：南墙、x 中心 `-38.265`、宽 0.9 m。
这是 **viewer 的确定性规则/假设**，不是现场测量事实。**0.9 m < 本轮 1.2 m 通行净宽**：如果字面把内部门宽计入，则不可能满足 1.2m；本轮不修改门，也不声称满足，检查将标 `ASSUMPTION_BASED` 或 `NOT_VERIFIED`，并在 findings 提出让 Human 澄清（1.2m 是否适用于内部门；是否允许改内部门/隔墙需另行授权）。

## 3. 39 件现有陈设

- 全为 `vena.prop.B1.0.{room}.{i}`：房间1 17 件，走廊 5 件，房间2 17 件。
- 全为 `托管: 引擎` / `id` 旧 `eng-` 前缀 → 引擎生成，不是手工/不可替代件（但本轮仍逐件记录）。
- 属性可追踪：例如 `vena.prop.B1.0.0.0` 沙发01，transform `[-38.25,57.27,0.45]`，旋转 180；`...0.1.2` 垃圾桶01，`[-32.85,61.93,0.45]`；具体清单在 `evidence/a3_1s_preflight.json`，逐件 disposition 在最终 `evidence/disposition_*.json`。
- 全 Vena byType 不变；旧 `__corr` 被跳过；旧 `legacy.sourceSha256` 与 path 仍保留（A2 既有）。

## 4. 缺失/不可用数据（明确不在本轮）

- 旧 v10：12 JPG、1 个 36KB DWG 在 repo 外，未注册、未标定、未用；113.7s 源视频本机没找到。
- 无墙体/楼板/柱/梁实体、无 `结构`、无施工/机电/消防/无障碍/节能规范；不能做承重/拆改/合规。
- 无完整经营设备参数、无装修人工/辅材/机电/拆除单价、无明确预算 B；成本只报 `asset_registry` 家具软装区间。
- 无实测尺寸/现场登录；不可把相片/模型当测量真值。

## 5. Gate 0 决定

**GO**（按授权进入 A3-1S；范围/数据限制如下）：

1. 只在 `maibuild-a3-1s` 内用**隔离的导入副本**制作两套方案；不改旧 JSON、不碰 469 dirty、不改生产。
2. 面积只用 `width_m×depth_m`；`__corr` 禁用。
3. 门位置使用立面/水平定位公式；**内部门是 viewer 推导的假设**，不称现场事实。
4. 不引入 Blender/Manifold/OCCT/IfcOpenShell/任何新内核、不安装新依赖；预览只用现有 three.js viewer。
5. 全部修改走 MBP `propose→preview→validate→commit/revert`；设计断言不满足不得绕过。
6. 结果状态只用 PASS/FAIL/NOT_VERIFIED/ASSUMPTION_BASED；不把假设/未验证计入通过率。
7. 若实现中出现“必须改生产 JSON / 必须清 dirty / 必须超范围新内核 / 无法确认门位或边界”的停止条件 → 停止并报告。

**预检未发现“必须停止”的阻断条件**。但 §2 的 0.9m 内部门 vs 1.2m 约束是必须在实现/验收中显式处理的冲突，不得悄悄放宽或修改数据。

## 6. Gate 0 产物与下一步

- 本文件 + `evidence/a3_1s_preflight.json`。
- 进入 Gate 1：新增最小领域语义与验证；A3 Assessment 的既有核心代码不改。
