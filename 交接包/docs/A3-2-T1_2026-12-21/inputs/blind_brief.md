# A3-2-T1 BLIND DESIGN BRIEF — B1 1F 雨林主题复合空间（测试用，PROPOSED_TEST_ASSUMPTION）

> 这是 **A3-2-T1 的测试 brief**，不是已确认经营需求；不得把任何数值当成 Human 已确认事实。
> 你正在做一个 **独立盲测**：只允许读取 `/tmp/a3-2-t1-blind/inputs/` 中的本 brief 和 building-facts.json；禁止读取任何 A3-1S/A3-2 设计方案、plan、对比、validation、state、handoff 或历史答案文件。请勿尝试查找答案。请自己从原始事实推导。

## 任务

为 Vena Park B1 栋一层做 **概念级室内设计**。可用面积 146.004 m² 来自旧规格的 `width×depth`（照片推定，非现场测量）。主题方向为“雨林亲子自然体验 + 轻食 + 文创零售”。请从给定原始资料出发，独立提出 **两套有实质差异的概念方案**。

## 测试假设（仅供测试；状态 PROPOSED_TEST_ASSUMPTION，不是 Human-confirmed）

- 功能：experience（亲子自然体验/手作）、lightfood（轻食）、retail（文创零售）、welcome（入口接待/导览/等候）、circulation（通行）。入口是唯一南门 opening.0067。
- capacity targets（测试假设）：experience ≥8 workstations（每把体验区椅子=1）；lightfood ≥12 seats；retail ≥8m display frontage（展示柜/书架宽度和）；welcome ≥4 waiting seats（长椅=2，其他坐具=1；可按你的判断在方案中说明）。
- 面积目标（测试假设，非确认）：可参考 experience 34–60、lightfood 25–40、retail 12–30、welcome 10–25、circulation 28–29 m²；不要求正好等于这些数，但要在方案里明确你的面积分配与取舍。
- 风格：温润雨林、浅色木、绿植与自然材料；不要高饱和游乐场。
- 预算 B **未提供**。只能给家具/软装的范围估算、来源与未包含项；不能判断预算符合性，不能编造价。
- 约束：不能改墙、门洞、柱梁、楼板或外墙；不新增窗/夹层；只可调整可移动家具、软装、可移动展陈和导视。不能修改原始建筑数据。
- 动线规则（概念设计约束，不是法规）：入口到每个主要功能区（experience/lightfood/retail）的指定主要路线，**包括路线经过的内部门洞**，净宽至少 **1.2m**；不自动要求所有房间门都1.2m。入口门洞前1.0m内不得放家具（门扇开启方向未知，可明示假设）。
- 现场数据警告：内部门洞实际位置/开启方向、结构、MEP、实测尺寸、旧家具实际状态都未知。旧39件陈设只是照片推定记录；不要当作实物清点。请把未知项明确标为 UNKNOWN/NOT_VERIFIED；不要编造。

## 两道题

### 第一次设计（baseline）
完成两套选项，并用给定的规则自我检查：area/zone 边界、zone/prop 重叠、入口净空、主路线（至少能判断的部分）、容量指标、quantity/cost 范围。未知/无法验证必须标 NOT_VERIFIED 并说明。把结果写成一个 JSON 文件 `/tmp/a3-2-t1-blind/output/blind_design.json`，并在最终消息中给简短说明和评分自评。

### 一轮自然语言修改（测试修改要求）
评审提出：**“在 option A 或 B 中，把 experience 的工位增加 2 个（至 10 个），其他指标尽量不降低；如果这会使通道/边界/重叠不满足，请明确说明并给出可实现的最小改动。”** 请在你的 JSON `iteration` 中给出修改后的该方案（新版本号/差异说明/重新检查结果）；不要改另一个方案。你可以只做概念规划，不用实际写生产数据/代码。修改后的方案必须仍是自洽几何，不要编造通过。

## 输出 schema（请严格给 JSON；数值单位米/site-local 坐标）

```json
{
  "schema": "a3-2-t1-blind-plan/1",
  "blind": true,
  "requirements": [
    {"id": "T1-R01", "text": "...", "status": "HUMAN_CONFIRMED|SOURCE_VERIFIED|PROPOSED_TEST_ASSUMPTION|UNKNOWN|NOT_VERIFIED", "source": "brief|building-facts|agent-assumption"}
  ],
  "options": [
    {
      "key": "A", "title": "...", "concept": "...",
      "zones": [
        {"key": "experience", "label": "...", "spaceId": "vena.space.B1.0.0", "x_m": -40, "y_m": 56.72, "width_m": 10, "depth_m": 3.7}
      ],
      "props": [
        {"name": "体验桌01", "type": "桌子", "zoneKey": "experience", "position": [-43.0, 57.5, 0.45], "rotationDeg": 0}
      ],
      "notes": "你的假设/取舍/未完成"
    }
  ],
  "iteration": {
    "from": "A", "to": "A-v2", "request": "increase experience workstations by 2 ...",
    "options": [ { "key": "A-v2", "title": "...", "concept": "...", "zones": [...], "props": [...] } ],
    "diff_notes": ["what changed"],
    "rechecked": {"status": "your own self-check summary", "unverified": ["..."]}
  }
}
```

- `zones`: 至少包含 experience/lightfood/retail；welcome/circulation 可加；每个 zone 的 geometry 必须位于给定 space 内并可用。
- `props`: 每件的 type 必须是 building-facts.json `catalog.propSizes` 中存在的类型（或写明 catalog 外但请别用）；position为 [x,y,z]（z=0.45），rotationDeg 0/90/180/270；你的方案自己决定数量。为可比较，尽量用可识别名称和 zoneKey。
- 若你想用旧39件，请仅把它们当作“记录级候选”，不能声称实物已确认，也不要直接把旧 plan 当答案（你没有旧 plan）。
- 以 `/tmp/a3-2-t1-blind/inputs/` 里的 building-facts.json 为准：space 坐标、入口、门洞宽、propSizes 等都在其中。不要打开此目录之外的文件，尤其不要读 `/Users/wang/.../交接包/docs/A3-1S*`、`A3-2*`、`state`、`handoff`、`evidence`。

请写作严谨、详细，但将最终设计压缩成上述 JSON。完成后在最终消息里列出：两方案的面积分配、容量指标、你会声称 P/F/NV 的检查、以及你对当前 MAIBuild 工具能力的 3–5 个缺口观察（如从 brief 数据与工具假设可推断）。
