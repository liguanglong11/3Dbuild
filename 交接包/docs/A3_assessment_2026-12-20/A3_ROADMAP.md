# A3_ROADMAP — 下一阶段建议、依赖、优先级与暂缓事项

> 日期：2026-12-20 · **Assessment only / 建议不是授权**。
> **建议：CONDITIONAL GO。** 可以进入“有界的 A3-1 垂直切片”，但必须带 §2 的前置条件；不是 GO 全阶段，不是启动 A2-1/A2-2。
> 依据：`A3_SCENARIO.md`、`A3_CAPABILITY_MAP.md`、`A3_TOOL_EVALUATION.md`。

## 1. 判断

**CONDITIONAL GO（有前置条件）**

- **GO 的理由**：B1 一层是边界清晰的真实数据；A2-0 已提供可信数据快照、MOP/预览/审批/回滚；现有 furnish_rules/价格/audit 可直接作起点；“理解→方案→陈设→验证→出量→比较→预览→提交”完整任务能暴露真正的缺口，不需要先建大平台。
- **NO-GO（现在直接开全阶段/A2-1/A2-2）的理由**：AI 目前无法直接表达 zone/program/容量/动线约束；验证器也没有几何可行性检查；无真实装修造价依据。MCP 或几何内核不能解决这些。没有 B1 1F 的端到端证据前，6–12 周“专业设计闭环”不宜被批准为宽范围。
- **不是 NO-GO 的理由**：首个场景不需要新的 CAD 解析/精确 B-Rep；所需的是有限的领域模型、检查和可复用的 MBP 基础，可在一个垂直切片内验证。

## 2. CONDITIONAL GO 的前置条件（提交 Human 决策）

1. **只授权一个垂直切片**：`A3-1S`（建议名）B1 一层 146 m² 的概念设计，不扩到 A 栋/全园；**不启动** MCP/Agent API、墙洞几何、IFC、viewer 重写等。
2. **先冻结输入与 brief**：Human 确认 B1 1F 目标、3 个必选功能、风格/营业设定、容量阈值、预算变量 B（可为空）。所有未确认的参数必须记为 `ASSUMED/UNKNOWN`，不能事后冒充已知。
3. **数据口径先立信**：面积用 `宽×深`；**禁止** `__corr.面积`（它是走廊矩形）；在任何测量/评审输出中显示 source、单位、容差、`依据与置信度`；无法验证的值保留未知。
4. **只能做概念设计**：不动结构/外墙/新窗/夹层；不交施工图、不承诺消防/无障碍/节能合规；不做装修总价/施工下料。需要这些时停下、申请专业资源。
5. **领域操作先于 API**：先以内部函数/脚本（记录输入输出、可重复）完成 `zone/program/constraint/metrics` 与 `validate`，跑通一条 end-to-end；不先建 MCP/公开 API。
6. **先做确定性验证再展示**：面积/边界/重叠/门洞前 1m/入口到分区净宽≥1.2m（至少）；失败要呈现，不得只报成功。允许用已有 audit 作起点，但不能把启发式当合规。
7. **数据只写隔离副本**：在 `/tmp`/独立 worktree 的 MBP 副本上 propose/commit/revert；旧 JSON、生产数据、469 dirty 原样；不得改变 A2-0 的 revision/hash/事务语义。
8. **设退出门**：若 A3-1S 无法在不改代码或不做不诚实推断的情况下满足 AC-03/05/06，就停下来重新评估，不把“外观看起来好”当通过。

> 以上条件满足前，建议状态是“等 Human 决定”，不是自动开工。

## 3. 下一轮最值得投入的工作（建议范围：A3-1S）

### 一句话目标

在 B1 一层固定 revision 上，给 AI 一个 brief，让它交付 **2 个有差异、可解释、通过确定性检查、可回滚的布局方案**，
并产出可追溯的面积/数量/家具软装估算、预览和未验证清单。

### 3.1 建议的最小工作包（只包括让这条场景跑通的部分）

| 顺序 | 工作 | 产出 / 验收 | 边界 |
|---|---|---|---|
| 1 | **Design domain v0** | 可在 MBP 中表达 `ProgramRequirement`（功能/面积目标/容量/风格/假设）、`zone` 分配（空间/面积）、`constraint`（净宽/禁放/容量）、`metrics` | 只做 B1 1F 用到的字段；不是整个平台模型 |
| 2 | **measure/check 必需器** | 从 MBP 重算面积；边界/重叠/门洞前 1m/入口到两功能区的连通+净宽≥1.2m；结果逐条可解释 | 2D AABB/矩形/栅格即可；不做 B-Rep/通用碰撞 |
| 3 | **方案 vertical slice** | A/B 两份 changeset；至少 3 个功能各≥1 zone；2 个方案通过几何/动线检查；有对比表 | 不靠图像生成来证明约束；LLM 仅给候选/说明 |
| 4 | **陈设 MOP** | 在 preview 内批量 move/remove/add；利用现有规则/资产；结果可回滚 | 不引入 Blender/Manifold；不重写 viewer |
| 5 | **quantity & cost scope** | 从最终 revision 重算面积/件数；用现有价格库给“家具/软装” low-high；列未定价项 | **不做装修总造价**；不编人工/辅材/机电单价 |
| 6 | **预览/报告** | 固定机位截图（现有 viewer）；设计报告 + comparison.csv + validation_report + open questions | 预览只作视觉；不替代正确性证据 |
| 7 | **复核** | 只有 AC-01 已实测；其余 AC 做出来后逐条记 pass/fail；未验证写未验证 | 先 proof，再推广 |

**时间盒**：建议先按 1–2 周可丢的 spike 估；若超出，不自动扩展。实际工期 Human/团队决定。

### 3.2 明确不做（至少本切片内）

- 不改 MBP 核心：revision、canonical、分片存储、WAL/journal、审批、回滚。
- 不做 A2-1 MCP/公开 Agent API、接口服务器、身份认证/多租户。
- 不做 A2-2 Manifold/OCCT/Blender 验证；不做真实布尔、新墙、开洞、非矩形房间。
- 不做 IFC/施工图/合规审查/能耗/机电/结构/疏散仿真。
- 不重写 three.js viewer/陈设引擎；只调用现有 viewer 出图。
- 不迁移生产旧 JSON，不碰 469 dirty，不改旧数据歧义（703/15）。
- 不把原始照片/视频/旧 DWG 突然当正式输入；先登记来源和标定，没做完只能参考。
- 不做“全自动设计万物”的泛化；先一条 vertical slice。

## 4. 依赖关系与阶段（建议）

```
已接受基线: A2-0 (round 04, 4ee5ff9)
        │
        ├── [现在] A3 Assessment (round 05, 本文档, no code)
        │
        └── CONDITIONAL GO → A3-1S: B1-1F vertical slice
                ├── depends: Human confirms brief/data/conditions
                ├── deliver: design domain v0 + measure/check + 2 options + qty/cost scope + preview
                └── exit gate: AC-01..12 with honest pass/fail/unknown
                          ├── pass → decide whether to broaden A3 (other buildings / more automation)
                          ├── needs new geometry → proposal for a bounded A2-2 spike (not automatic)
                          └── fail → stop, adjust; don't jump to MCP/geometric kernel
A2-1 MCP/Agent API: 后置。依赖: stable operation vocabulary + domain validators + prompt/plan trace；不是 A3-1S 的默认依赖。
A2-2 geometry:       后置。依赖: a real task needing geometry changes（B1-1S 不需要）。
A3-2 动线/仿真:      并入 A3-1S 的基础检查；复杂人流仿真另立以后。
A3-3 陈设 v2:        部分复用旧规则；全量迁移不做，先把 B1-1F 所需规则打通。
A3-4 工程量/造价:    本期只做面积/件数/家具软装价；真实装修造价另立、需专业输入。
A5 IFC/协作:         在真正有外部交付/协作需求时再评。
```

## 5. 优先级（按“解锁这条场景”的顺序）

### P0（必须，未做就不算端到端）

1. **`ProgramRequirement` + `zone` + `constraint` + `metric` 语义 v0**（可表达不只是 UI）
2. **measure/check**：面积、边界、重叠、门洞前 1m、入口→分区连通/≥1.2m 净宽
3. **可回滚的批量陈设 MOP**（现有 ops 上封装；用 preview/approval/journal）
4. **两方案及同口径 comparison**
5. **数量重算 + 价格来源 + 未定价清单**
6. **Report/Preview 与人工审核记录**

### P1（紧接 P0，可做最小）

- 把旧 `furnish_rules` 中与 B1-1F 有关的风格/尺寸/规则迁到可调用的输入（不整体重写）；
- 固定 seed、可重现 run 记录；
- 单一 query/measure API 的清晰实现（内部先有函数，不急着 HTTP）。
- 固定相机 preview/缩略图 + 设计说明模板。

### P2（暂缓；没有真实需求不动）

- MCP/Agent API、外部 Agent 接入、多用户；
- Manifold/OCCT/Blender/IfcOpenShell/CAD 解析；
- 通用几何、复杂曲面、非矩形、新墙/新洞口；
- 人流仿真、结构/能耗/照明/声学/法规；
- 10k/100k 压测、云缓存、分布式；
- 全园/多建筑全自动设计、图像生成直接转施工。

## 6. 风险登记（A3 新增；不覆盖 A2 已披露风险）

| 风险 | 后果 | 缓解/Stop |
|---|---|---|
| **面积误用 `__corr`** | 把 28.57 当房间面积；设计/成本全错 | 校验宽度×深度；`__corr` 归为派生字段，不算量 |
| **照片推定/旧数据精度** | 把概念方案当可施工 | 数据说明写明“不作为施工或下料依据”；不承诺合规/施工 |
| **没有结构/墙/窗数据** | 改墙改窗会导致不安全方案 | 本切片不做结构/外窗；要改先停、要有实测文件 |
| **功能/预算全是假设** | 交付不是用户要的 | Human 在开工前确认；假设显式；不把假设当事实 |
| **旧规则与 MBP 脱节** | 两套规则/口径漂移 | 先做适配层；规则输入有版本和来源；旧 JSON 只读 |
| **动线检查是假合规** | 1.2m 不是消防法规；可能误导 | 叫“内部设计校核”不是“合规”；无规范数据就不签合规 |
| **成本/工程量假精确** | 估算被当报价 | 家具估价范围 + 未定价清单；不报装修总价；来源版本化 |
| **AI 数量幻觉** | 面积/数量/价格不可信 | 数字一律由工具重算 + IDs；LLM 只能解释 |
| **VLM/照片被当测量** | 误差不可控 | 需标定/来源/日期；没有就 UNKNOWN；只作参考 |
| **范围蔓延** | 切片失控，变成全平台 | 固定场景/文件/验收；越界需重新授权 |
| **GPL/LGPL 许可** | 分发义务/法务风险 | 不引入 Blender/OCCT/IfcOpenShell；未来引入前做法务确认 |
| **A2-0 未解决限制** | 性能/GC/极端故障 | 在 A3 文档与验收中保留；不把它们说成已解决；先不扩大规模 |

## 7. 下一轮验收断言（Exit Gate；建议写进 A3-1S 任务）

**Pass 必要条件**（全部满足才算 A3-1S 通过；建议由 ChatGPT/Human 审查）：
1. 输入/revision 固定；`rev_5bf…`、146.01 m²、3 空间/39 摆件可复算；旧 JSON/hash 未变。
2. 至少 2 份布局，每份 3 个必选功能都有 zone；面积合计 ≤146.01；无重叠；所有数字有来源/ID。
3. 通过边界/重叠/门洞前 1m/入口→两区连通和 ≥1.2m 净宽检查；给出检查记录与失败项。
4. 有 `preview → approve → commit` 的可回滚 change set；revert 回到 base；不出现重复事件。
5. 家具/软装成本是 low-high 区间并标未定价；没有编造装修总价/预算通过语句。
6. 提供预览、对比表、设计说明、假设/未知/未验证清单；不把预览/视觉当证明。
7. 未越界：无 A2-1/A2-2、无产品代码无关修改、无生产/469 dirty 改动。
8. 可重复运行：命令/版本/输入 hash 可复现；两次跑 output hash 一致。

**未达条件时**：报告未达，不自动加大范围；若需新授权（如结构改造/几何内核），提交评估与申请。

## 8. 必须留给 Human 的决定

- 是否接受 A3 的 **CONDITIONAL GO** 以及上面的 8 条前置条件。
- 是否批准 `A3-1S` 这个有限 vertical slice；如果不批准，建议停在 Assessment 状态，不自动进入开发。
- B1 1F 的用途/风格/目标容量/预算 B 是否认可；若不认可，换场景/重新 brief。
- 是否允许将来把参考照片、旧 DWG 纳入“验证过的输入”；需要谁做来源/标定/坐标确认。
- 是否最终要 IFC/图纸/施工图/合规——这些会改变技术路线和采购/法务。
- **A2-1 MCP、A2-2 几何仍未获得授权；本路线不在建议中请求立即启动。**
