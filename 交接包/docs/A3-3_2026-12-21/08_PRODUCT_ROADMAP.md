# I. Product Roadmap — 投入产出最高的分阶段路线（建议，非开发授权）

> 目标：从“B1 1F功能工具链”走向“专业设计决策能力平台”。优先级依据：对真实设计质量的杠杆、当前证据缺口、可验证性、成本、依赖、替换性（Gap矩阵证据）。**不把本轮研究当开发命令；每个阶段需Human批准/预算/真实数据/专业伙伴。**

## 0. 当前阶段（A3-3 结束）

- 现状：main有MBP/事务/旧数据/97 tests + A3-1S设计域；T2 git branch 有集成实验（11? 110tests，25checks），未合main；A3-3为research only。
- 下一入口：ChatGPT审阅A3-3 + Human决定J中 Human choices/预算。不要先写大代码/A4。
- 建议先做1–2周（研究）**Design Core Alpha 研究-spec → 1个小的 prototype**? 只是建议阶段1。 

## 1. 分阶段路线（推荐）

| 阶段 | 产品目标/交付 | 关键技术/内容 | 依赖/前置 | 验收 | 风险/预估 | 可并行/暂缓 |
|---|---|---|---|---|---|---|
| **0. 证据与决策网关**（现在–近期） | 研究转为可审阅产品命题；数据/评价/地区/责任决策；T2独立审查 | A3-3 decision register；A3-2 requirement/site gap；独立reviewer | Human decisions D-08..11, D-20；A3-2-T2 review | decisions recorded; no open P0 ambiguity on strategy | 无需开发；主要风险是继续在没有决定下build | 并行：B1回归/T2研究；暂缓：新内核 |
| **1. Design Core Alpha: 方法/评价/证据**（最高优先，研究验证） | 可执行的 knowledge records + DesignMethod runner + EvaluationRecord/DecisionRecord/Evidence core；一个受控任务（B1）从intent到decision | 7对象最小schema；10方法中选3个实现(面积/动线/比较)；对T2 25 checks包装成method结果；evidence grade/locality/expiry | 阶段0；数据/专业review者；无需几何内核 | 同输入复算、可解释/带限；对3个方法正负测试；独立专业 critiques; no new production feature | 中复杂度/中不确定：schema和知识运营是主要；避免过大本体 | 与阶段2 solver研究并行(用相同测试) ; 外部工具仍可research |
| **2. Agent runtime + 通用布局（CP-SAT对照）** | 统一 Agent intent API/任务状态/预算；多房间/异形/多楼层；多个候选+敏感度/无解解释；比较enumeration/CP-SAT | T2 AgentToolchain hardened；工具gateway；CP-SAT/其他求解；约束/评价/版本集成；in-memory delta perf fix | 阶段1 schema；有geometry/约束样例；可能安装隔离solver；**不授权**先产品线 | 至少4个新任务泛化；solver对比报告；end-to-end两次复测可重复；ops/latency/资源；失败条件诚实 | 中高：solver/产品接口/环境；性能回归待解 | 并行：knowledge method tests；后置：3D高保真 |
| **3. 几何/参数化/BIM适配**（条件触发） | IFC/CAD exchange; 参数化/更复杂几何; use external kernels; 2D/3D preview better | 选定1–2真实场景后spike Blender/OCCT/IfcOpenShell/Rhino等；统一CapabilityManifest/exchange/provenance/units | 有真实项目/数据/许可/专业partner；阶段2 evaluation；Human approval | Round-trip/geometry correctness tests；许可合法；性能/成本 measured；not internal truth. | 高：许可/数据/几何复杂性；不先投入 | 与专业仿真并行only when use case；Blender高保真后置 |
| **4. 真实专业验证/商业智能**（条件） | POE/运营 data/商业fit/professional signoff；真实客户pilot; B3 benchmark | 现场measure/ops KPI/契约/专业panel/真人用户；Commercial Intelligence; commercial hypothesis testing | 客户/预算/数据隐私/DPO；专业人员；阶段1–3 | 专业签认+用户/运营 measures; efficacy with pre-registered; residual risk | 最高不确定性；不能由技术单独完成 | 前期可并行筹备pilot/协议；不要用设计自评当结果 |

**建议优先级（按ROI）**：0→1→2；3/4 conditional。若预算小：投入1的knowledge/eval + independent review，优先于任何新几何。若需商业优势：阶段4真实数据/专业合作才是差异化，不是再写一个渲染器。

## 2. 依赖关系（简化）

```
Human choices/data/ethics (D)
           ↓
Evidence/Knowledge/Method/Evaluation Core (Phase1) ──→ General Layout/Runtime (Phase2) ──→ Geometry/BIM adapters (Phase3) ──→ Real pilots/POE (Phase4)
           ↘ Commercial/ops hypotheses & benchmark definitions (can parallel) ↗
```
- Phase1 core depends on no geometry kernel; can start now.
- Phase2 solver depends on core/brief/method/evaluation, and **actual geometric task data** (otherwise only test fixtures).
- Phase3 must wait for real demand/permission; not because tech is hard but to avoid sunk costs/lockin.
- Phase4 needs legal/DPO/professional data, cannot bypass.

## 3. 技术验证和资源

- **小规模实验（授权允许内）**：CP-SAT vs enumeration（Python安装需求/许可? avoid main; local venv; no production）; IFC roundtrip sample if data exists; Blender headless one simple render (license/legal check) — 只作研究、可弃。
- **需要外部资源**：真实测量/运营数据、licensed professional review、客户pilot、可能外部几何/仿真软件。
- **复杂度/不确定性**：Phase1 medium; Phase2 medium-high; Phase3 high (geometry/license); Phase4 high (data/org). Unknown is okay—don't fake.
- **暂不值得**：完整B-Rep内核、全BIM平台、全建筑法规库、自研高质量render/CFD/FEM、全知知识图谱、multi-agent网络；直到真实用例、ROI/法律可行。
- **可替换/退出策略**：每阶段以CapabilityManifest注册候选；失败可改adapter/换供应商；内部design state/evidence随MBP版本独立。

## 4. 建议下一阶段任务（供Human审阅，不自动授权）

1. **A3-4 research-to-prototype gate**：仅限从A3-3选出3个DesignMethods+EvaluationRecord/Evidence最小schema，做1个受控B1回归的spike（no new geometry/main）；输出数据/验证/失败。
2. **Layout Solver R&D**：隔离环境以T2 B1 +2新任务 benchmark CP-SAT/其他；不得合main。
3. **Benchmark v0**：实现B0/B1/B2任务集与evaluation harness；独立 reviewer protocol；先auto+blind professional。
4. **Data/Professional discovery**：访谈一个真实客户/运营/结构/环境专业人士，取得真实site sample/预算/法规对象；若无则真实合规仍BLOCKED。
5. 只有Human明确批准才 push 到产品主线/采购/部署；本报告不授权。
