# A3_CAPABILITY_MAP — 从 B1 1F 场景反推能力依赖

> 日期：2026-12-20 · Assessment only。场景见 `A3_SCENARIO.md`。本文件不设计完整 API，也不实施 MCP。
> 事实基线：A2-0 fixed `4ee5ff9…`、round 04（Human 已接受，待独立 review 记录）；MBP 当前 59 tests pass；
> Vena MBP：9 building、17 level、51 space、129 opening、1337 prop、1657 relations、2 assets；`constraint` 实体 0 个。

## 1. 一句话结论

**A3 首場景最缺的不是“更快的存储”，也不是“几何内核”，而是把“设计意图”变成可检验的领域操作：zone / program / capacity / 动线 / 数量与成本口径。**

AI 可直接操控的前提是：每个专业工具都提供**语义化、确定性、可验证、可回滚**的操作和返回凭证；不是让 AI 学鼠标点 UI，也不是先把所有工具接到 MCP。

## 2. 依赖图（A3 场景视角）

```mermaid
flowchart TD
  U[用户 brief<br/>用途/预算/风格/边界] --> P[规划: ProgramRequirement<br/>功能/面积/容量/约束]
  M[MBP canonical state<br/>rev + entities + relations] --> R[读取/查询<br/>building·level·space·opening·prop]
  S[legacy rules / price registry<br/>furnish_rules / asset_registry] --> D[设计规则适配]
  U --> R
  R --> P
  P --> Z[Zone / Program 分配<br/>area quota·service adjacency]
  R --> Z
  D --> Z
  Z --> L[摆放/移物/改属性<br/>批量 MOP 预览]
  L --> V[确定性验证<br/>边界·重叠·门洞净空·动线净宽·容量]
  V --> C[方案比较 A/B<br/>面积·容量·动线·件数·成本·未决]
  C --> H{Human 选择}
  H --> K[preview → approve → commit]
  K --> O[预览图/CSV/报告/回滚]
  R --> Q[quantity<br/>面积·件数·门窗]
  Q --> O
  V -. 失败 .-> X[列出未满足/需授权的改进]
  GEO[几何内核/布尔] -. 本场景不涉及 .-> L
  IFC[IFC/施工图] -. 本场景不交付 .-> O
```

## 3. 现状 → 缺口（逐项）

图例：`必需`=B1 1F 首場景必须；`可组合`=可由现有原语组合；`暂不需要`=本轮不做。
“现 A2-0”仅指已有代码/测试已证明的能力，不把 A0 愿景算进去。

| # | 能力 | 场景 | 现 A2-0 实况 | 缺口 | 应该由谁提供 |
|---|---|---|---|---|---|
| 1 | 项目/版本读取 | 必需 | `loadState`、manifest revision、files；cache/verify | **字段级理解层**（来源/置信度/单位）未统一 | **MAIBuild** |
| 2 | 语义查询 | 必需 | QueryIndex 按 type/building/level/space；`get` 局部读；L0 summary | 查询粒度较粗（容量/面积汇总、任意约束查询没有） | **MAIBuild** |
| 3 | 空间/面积量算 | 必需 | 旧 `schedule` 有 `宽×深`；MBP 空间 `attrs` 有尺寸；A3 已核 146.01m² | 需 MBP 原生 `measure`（统一口径、单位、容差），并防 `__corr` 误用 | **MAIBuild**（原生小工具） |
| 4 | 几何边界/重叠 | 必需 | 旧 audit 有简单 AABB；MBP 有 rect/polygon geometry | 需可解释的 geometry checker（包含门洞净空）；不是法规合规几何 | **MAIBuild**（A3 范围） |
| 5 | **zone / program 语义** | 必需 | **没有**：当前只有 `space`/`opening`/`prop`；`constraints` 为 0 | **最大缺口**：设计分区、功能、面积配额、容量、目标/约束 | **MAIBuild 原生领域模型** |
| 6 | 设计约束/目标 | 必需 | 通用 `constraint.add` 存在但没有领域语义/求值器 | 需约束类型：面积、相邻、容量、净宽、禁放；校验器 | **MAIBuild**：能表达；计算可外部 |
| 7 | 批量陈设/移动 | 必需 | `applyOps` 有 entity.create/update/move/delete、relation add/remove；op 数组在 1 个 preview 内；可回滚 | 缺“摆放”语义（吸附、避让、风格、固定区），需建立在通用 ops 上 | 规则/布局可外部库；**提交/权限/回滚必须 MBP** |
| 8 | 动线/可达性 | 必需 | 旧 audit 有“动线受阻”等 12 条启发式；全局净宽 1.2m、门禁放 1.0m | 无图/栅格可达性检查、无“从入口到全部分区”的证明；旧 audit 不能当合规 | **MAIBuild** 原生路径/净宽检查（先用简单栅格/图）；可选外部算法 |
| 9 | 方案比较 | 必需 | 可有两份 revision/预览；无结构化指标比较 | 需“方案 = 差异 + 指标表”，同口径；不是两套截图 | **MAIBuild** 记录/比较；展示可外部 |
| 10 | 预览 | 必需 | 现有 viewer 可载入/查看/截图（不作为正式 API） | 无自动化渲染/截图协议；首切片可用人工/固定脚本 | 现有 three.js viewer 先用；不改写 |
| 11 | 面积/数量清单 | 必需 | 旧 schedule 有 51 间 7706.61m²、类别/件数；MBP 可算 | 需对**新 revision** 从 MBP 重算，有 source ID；旧脚本当前读旧 JSON | **MAIBuild** 原生；算量规则可共享 |
| 12 | 家具/软装成本 | 必需（有限） | `asset_registry.单价表`：现陈设 19,480–54,900（B1 1F）；只有材质价 | **无装修工程量/人工/辅材/机电单价**；不能报“装修总价” | 初期 MAIBuild 输出“家具软装估算”；装修成本需外部专业库/人工 |
| 13 | 价格库/税率/损耗 | 必需（可后置） | 旧规则有单价，来源/日期/地区不明 | 需版本化价格表、税率、损耗、有效期；不得静默当市场价 | 后续外部数据；可先记录 source |
| 14 | 规格正式/文字说明 | 必需 | 已有 design/评审文档能力 | 需与 revision 绑定的 `DesignBrief`/report 输出；可先用 markdown | MAIBuild 导出；LLM 写解释 |
| 15 | 回滚/审计 | 必需 | A2-0 preview 状态机、tx journal、recovery、approval、changeset | 无“按方案比较后选择并 commit”的当前 UX/API；但底层可用 | **MAIBuild** |
| 16 | 可重现/seed | 必需 | 规则引擎旧版已 seed/幂等（旧代码）；MBP ops deterministic | 无独立带 seed 的“布局 run”记录（旧 furnish 规则尚未迁到 MBP） | 设计工具 run manifest；MBP 记录 |
| 17 | 材质/风格/资产库 | 必需（简版） | 旧 `furnish_rules` 4 风格/13 卡/48 尺寸；MBP 有 material 22、template 12；VIEW 可渲 | 旧规则没有与 MBP 领域/版本关联；两套数据需适配，不应改唯一事实 | 规则先适配；后续并入领域 |
| 18 | 图片/视频/REF 理解 | 参考 | 旧目录有 12 JPG/1 DWG/视频记录，未纳入 repo/MBP；无坐标/ID 绑定 | 无多模态管线；没有图→测量的可信校准 | 外部 VLM 可读；**不得当测量真值**；先做“可引用参考层” |
| 19 | DWG/DXF → 空间 | 不入首批 | 当前 MBP 无 CAD 解析；旧 Vena 只留了一个 36KB DWG，未注册 | 需格式/版本/坐标/单位/ID 映射；要用外部解析器 | 外部（LibreDWG/ODA/ezdxf 等）并产出 provenance |
| 20 | GLB/OBJ/FBX 资产 | 可后置 | manifest 有 2 个 asset blob（145,940B + 2,168,324B），但无 name/media type 字段 | 资产语义/单位/坐标系/lod、归属与可渲染映射缺失 | 外部渲染/几何；MBP 管引用 |
| 21 | 几何实体建模/布尔 | **暂不需要** | A2-0 无 wall/slab/column/beam 实体（Vena byType=0）；无布尔 | 若需要新墙/开洞才立项；需先授权/调查 | Manifold/OCCT/Blender 候选，**本轮不定案** |
| 22 | BIM / IFC | **暂不需要** | MBP 不是 IFC；无 IfcOpenShell 集成 | 首场景不交付 IFC；等有外部验收者再评估 | IfcOpenShell/Bonsai（外部） |
| 23 | 施工图/合规审图 | **禁止** | 无规范库、无资质、无实测 | 必须专业机构；本场景不承诺 | 外部专业 |
| 24 | MCP/Agent API | **暂不需要** | 未实施（A2-1 未授权） | 先验证操作语义，再暴露；否则只是把空壳协议化 | 延后 |
| 25 | 网络/多用户/权限 | **暂不需要** | 无身份认证；本地单机 | A3 首场景 local 单用户；留到平台阶段 | 延后 |

## 4. “AI 直接操控专业工具”的最小模型

不是让 AI 操作鼠标；是让 AI 提交**可检验的操作意图**。本场景需要的互操作契约（概念级，不是最终 API）：

```
输入 Context：project revision、relevant query、单位(m)、来源/置信度、用户 brief、规则版本
LLM 产出 Plan：功能需求 => zone 分配 => 陈设操作 => 需要运行的检查
确定性工具执行：measure → validate → 生成 diff/preview → 给出指标与失败原因
Human：选方案 / 批准高风险 / 接受最终
提交：previewId + baseRevision → commit → revision + changesetId（可 revert）
凭证：previewDigest、校验结果、warnings、失败项、数据来源、该次操作 IDs
```

三条必须坚持的原则：
1. **LLM 不能直接写 canonical state**：必须经 MBP 的 propose→preview→validate→commit/revert（A2-0 已有）。
2. **数字由工具算**（面积、容量、净宽、价格、数量）；LLM 只负责选择/解释/生成方案候选。LLM 给出的数字必须可重算。
3. **未测的就说未测**：未知尺寸/来源/法规/预算必须用 `UNKNOWN` 或 `ASSUMED`，不能补默认值后当事实。

现有数据模型没有 `zone`；所以下一步若做 A3-1，首先要把 `zone/program/constraint/metrics` 作为**设计态数据**加进 MBP，而不是把设计意图塞进 prompt 或临时 JSON。

## 5. 需要的操作：按优先级分级

### P0 — 首个垂直切片必需（按依赖顺序）

1. `project.read/query`（已有） + `measure.space`（宽×深、走廊、合计；显示单位/容差/来源）。
2. `design.brief.interpret`（LLM）→ `ProgramRequirement` + 显式假设。
3. `zone.create / zone.assign / zone.set_program`：把空间划/配给功能；面积配额；禁止重叠。
4. `furniture.place/move/remove`（批量）和 `constraint.add`（容量/净宽/禁放）。
5. `check.run`：面积配额、边界、重叠、门洞前 1m、入口→分区净宽≥1.2m；输出每条证据。
6. `option.compare`：同指标两方案；`diff` + 指标表。
7. `preview/render` 固定相机、输出 PNG；不需要重写 viewer。
8. `preview→approve→commit` / `revert`（已有）。
9. `report.export`：数字、来源、失败项、未验证项；成本仅家具/软装。
10. 人工审核节点记录。

### P1 — 可组合操作（不要先做成单独巨大服务）

- 批量/规则陈设（重用 furnish_rules 旧规则），固定 seed；
- 批量移动/删除；尺寸/面积汇总；容量统计；
- 按 zone 引用/视图、搜索；差异检查；
- 报告模板；固定相机截图。
- “同空间重排”仍用 P0 ops 组成，不需要新内核。

### P2 — 暂不需要 / 要等真实需求

- 通用墙体/门窗/楼板建模、布尔、非矩形房间；
- Blender 头显/渲染农场、OCCT B-Rep、IfcOpenShell IFC 导出、DWG 批量导入；
- 人流仿真、结构/能耗/照明/消防法规；
- 多用户、云端、MCP、外部 Agent 接入；
- 全自动采购/下单/施工下料。

## 6. 每一步的依赖与可验证性

| 步骤 | 依赖 | 验证（不靠“看起来对”） |
|---|---|---|
| 读/量 | manifest+空间几何 | 重算 revision；146.01 m²；字段来源 |
| 需求→program | user brief + LLM | 每条需求有结构化 ID；假设显式 |
| zone 分配 | program/space | zone 面积≤空间面积；合计≤146.01；无重叠 |
| 陈设 | zone/规则/资产 | 边界、重叠、门前1.0m、通道≥1.2m；无遗漏 |
| 动线 | zone/空间门/几何 | 图连通；最小净宽≥1.2m；给出路径坐标 |
| 数量 | final revision | 与实体计数差=0；每项有 ID |
| 成本 | 价格表版本 | 只有能定价的项算；未定价列清单；不编装修总价 |
| 比较 | 两方案同指标 | 同一算法；差异及权衡可读 |
| 提交/回滚 | A2-0 MOP | preview digest/approval；revert后 hash=base；事件不重复 |
| 报告 | 以上 | 可溯源、可重跑、未验证段写全 |

## 7. 现有 A2-0 中**不能动**的边界

- MBP 是唯一语义事实，外部工具（three.js、Blender、Manifold、Ifc）不能直接变唯一来源。
- revision/part hash、logical parts、preview 状态机、journal、approval：已经接受的设计；不改其语义。
- A2-0 剩余限制（全量验证、QueryIndex first load 回退、shard GC、断电/多 Host 未测）**仍存在**，本轮不把它们算解决。
- A3 评估不是代码授权：不创建 zone 实体、不改 schema、不写产品代码。
