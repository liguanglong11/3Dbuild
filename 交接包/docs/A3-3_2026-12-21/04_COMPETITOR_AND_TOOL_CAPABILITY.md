# E. Competitor and Tool Capability Research

> 研究原则：学习可达到的结果，不复制传统GUI流程；区分官方能力/厂商宣传/社区经验/本项目实测。**本轮未安装/未实测任何外部软件**（A3-2-T1本地探测也显示 Blender/Shapely/OR-Tools/IfcOpenShell/trimesh/ezdxf/numpy 均不在环境；S-24）。官方文档≠本机可用性；厂商博文≠独立验证。来源见 `evidence/research-sources.json`。

## 1. 主要软件/生态（概括）

| 系统 | 能实现的专业结果 | 核心/API/自动化 | 主要边界 / Agent限制 | 许可/部署注意 | 对MAIBuild的可借/不借 |
|---|---|---|---|---|---|
| **Blender** | 通用3D建模/矢量曲线/几何节点/修改器/渲染/动画/脚本 | Python `bpy`、`--background`、as Python module、Geometry Nodes；大社区/插件 | GUI中心；场景状态大；bpy进程重/易变；建模质量看操作者；不是BIM/规范数据库；headless易集成但需worker；API/版本依赖 | GPL-3.0-or-later；若链接/打包bpy有分发义务；外置worker仍需法务确认（S-12/13/14） | 借：无头复杂几何/渲染、Geometry Nodes/参数化研究。不要：把Blender当产品核心状态/内部truth，不把其当BIM |
| **SketchUp** | 快速体量/室内概念/常用建筑建模 | Ruby API、组件/动态组件、Extension Warehouse；桌面/Web生态 | 桌面/许可；自动化/尺度精确靠插件；BIM/工程分析弱；社区资产多但质量参差 | 商业订阅/许可；插件各自license | 借：快速概念/易用组件库与Ruby扩展模式；不把free web当企业API |
| **Rhino + Grasshopper** | NURBS/B-Rep精确建模、参数化/算法设计、Grasshopper复杂脚本生态 | RhinoCommon/.NET、Python、Grasshopper组件/插件、Rhino.Compute/headless可研究 | Rhino商业license；Grasshopper是视觉数据流图，Agent直接生成/理解图成本高；模型依赖插件；不自动有BIM语义 | 商业许可+插件条款；需组织部署 | 借：参数化设计/精确几何/算法生态；不照搬节点图UI给Agent；可作为外部几何适配候选 |
| **Revit** | BIM构件/族/参数/文档/协同/工程量/机电/施工图 | Revit API(.NET)、Dynamo、APS/Forge等 | 重、专有格式/授权；API版本/许可复杂；需BIM成熟流程；不是轻量AI环境；数据提取二次开发；不能当通用互联网服务 | Autodesk商业订阅/云；开发条款 | 借：BIM语义/族/参数/工程交付；不要内部truth=RVT/IFC；优先交换/适配；当前无BIM数据 |
| **ArchiCAD** | BIM建筑/文档/IFC开放协作（Graphisoft） | GDL/API(C++、Python等)；BIMcloud/teamwork；IFC支持 | 商业；学习/插件/版本；BIM数据在模型；自动化需API；本报告未验证具体API/价格 | 商业 | 借：开放BIM/IFC协同思路；不要过早绑定 |
| **IfcOpenShell** | IFC读写、对象/属性/几何/2D图纸等（开放IFC工具链） | Python/TS/C++；大量高层API；Bonsai | 未实测本机/版本/性能；IFC版本/几何质量；非内部语义模型；接口大/学习成本 | LGPL-3.0（前轮核实）；需法务 | 未来IFC I/O/几何适配首选候选（需spike）；不把IFC变唯一内部状态 |
| **OpenCASCADE (OCCT)** | 精确B-Rep/NURBS/布尔/STEP等工业CAD内核 | C++及bindings；大API；精确几何 | 重、学习曲线；无建筑语义；未实测性能/部署 | LGPL-2.1+exception；合规审查 | 当需精确B-Rep/制造级几何再评估；不是首个缺口的解法 |
| **Manifold** | 稳健三角网格布尔/变换 | JS/WASM、Python、C++；API窄；mesh | 无B-Rep、无建筑语义；mesh精度/拓扑边界；未实测 | Apache-2.0 | 若需快速网格布尔，作可替换内核候选；不要先引入 |
| **OR-Tools CP-SAT** | 约束/整数/组合优化（离散），可求可行/最优/证明不可行 | Python/C++/Java/.NET/Go；文档有建模/求解器api；确定性（设seed/参数） | 只解决形式化的数学问题；如何编码空间/视觉/体验是产品责任；连续/几何/非线性需其他方法；本地未装未测 | Apache-2.0（需核实版本） | **下一步隔离实验候选**：布局/面积/容量/邻接；既不是产品核心身份，也不是唯一选项 |
| **three.js** | 浏览器3D渲染/现有Viewer | JS API/WebGL；现成viewer/离线HTML | 渲染不等于正确性/测量；无工程语义；视觉测试成本；现有viewer不是通用API | MIT | 保持view层，不重写；将渲染结果与state/checks绑定 |
| **AI/site planning**（Autodesk Forma, TestFit, Finch3D, Snaptrude） | 厂商声称：site automation多种方案/可行性、adaptive plan生成、chat→program/massing/BIM/drawings等（S-20..23） | 云端GUI/SaaS；部分API/AI chat；自动生成平面/site/指标（以官方为准） | 厂商宣传/定价/地区/数据层/输出质量未独立测；多为特定地产类型；不是通用建筑知识；模型/数据可锁定；无法拿其厂商benchmark直接比MAIBuild | 商业SaaS，条款/隐私；未知 | 值得做短scale UX竞品pilot：看他们用一次意图/参数→多少候选；不照抄界面或直接依赖其AI作为truth |

## 2. 传统工作流 vs 真正需要的操作（每能力）

**几何建模**
- 传统：打开软件→选择工具→手绘/挤出/布尔/调材质；几十–数百次界面操作。
- 真正需要：给Agent带unit/CRS/constraints的**参数化几何意图**/可验证mesh或B-Rep结果；质量指标（体积/闭合/manifold/面积/层高/碰撞）。
- 最短：external kernel API/script批量生成（若已有）、参数化+程序化算法；一次提交 intent+constraints+output schema。**保留人工**：审美/异常/许可检查。
- 自研：仅当工具接口不满足、许可/成本或需要新语义。B1阶段自研2D谓词/几何 checks足够；不要自研B-Rep。

**参数化设计**
- 传统：Grasshopper node graph/Dynamo/族参数；人拖滑条调。
- 真正需要：变量+目标+约束+版本/敏感度；Agent可用solver/枚举提出候选、解释tradeoff；无需把整个节点图当上下文。
- 最短：定义参数化参数模型（参数/依赖）→ solver/optimizer（CP-SAT/MILP/采样）→生成/验证几何；human影响权重。Rhino/Grasshopper作外部adapter。

**BIM/文档**
- 传统：Revit/Archicad建模→视图/明细表/图纸→协同/审阅。
- 真正需要：一套可交换BIM entity/关系和来源；增量同步/ID；IFC作为开放交换；文档/工程量从同一truth导出。
- 最短：内部领域模型→IFC adapter→外部BIM；不重造全部BIM UI。**保留人工**：专业责任/构造/法规/签章。

**渲染**
- 传统：布光照/相机/材质/后期—美术反复。
- 真正需要：可靠、可重现、与state/检查一致的见视；可选高保真渲染用于评审，不作为验证。
- 最短：现有three.js（2D/3D state preview）→按需Blender headless渲染worker；固定相机/seed，缓存；don't let image审美决定correctness.

**结构/环境仿真**
- 传统：专业软件/工程师导入模型、设规范/边界，计算与审图。
- 真正需要：数据完整性/边界/方法版本/结果可追溯，signoff chain；Agent不能当工程师。
- 最短：spike一个外部solver adapter（如IFC→分析模型/结构或能耗）用于可行性筛查；只返回clearly scoped results; 专业复核。不建议自研FEM/CFD。

## 3. AI-Native 对标评价（定性，非 bench）

> 不以“调用次数少”单独胜利；相同结果质量+更低总成本/时延/风险为准。以下为provisional ranking：●强/◐中/○弱/?未测。

| 候选/路径（概念） | 结果能力 | Agent操作路径 | API/自动化 | 上下文/成本 | 可验证/可复现 | 可组合 | 许可/维护风险 | 当前建议 |
|---|---|---|---|---|---|---|---|---|
| 结构化Design Core + 外部工具（本报告建议） | ●（分工具） | ● intent→skills | ● typed API/MCP later | ● 按需仅传metrics | ● evidence/version | ● | 中：适配器多 | **首选方向，需做adapter prototypes** |
| 直接GUI Computer Use（Blender/SketchUp） | ● potential | ○ 多个坐标/点击 | ○ screen actions | ○ 截图/tokens | ○ 不稳定 | ○ | 中/高（许可） | 只fallback，不作默认（用户原则） |
| Blender headless python | ●几何/渲染 | ● script bulk | ● bpy/background | ◐ | ◐（输出需验证） | ◐ | 高:GPL/版本 | 外部worker候选（后续spike） |
| Rhino/Grasshopper | ●精确/参数化 | ◐ Gh图复杂 | ● RhinoCommon/host | ◐ | ◐ | ● | 商业+插件 | 后有精确几何/参数化需求时试点 |
| Revit/ArchiCAD BIM | ●BIM/文档 | ◐ API重 | ◐ | ○ | ● model但依赖 | ◐ | 商业+锁 | 只在BIM交付客户/数据时适配；不早绑 |
| OR-Tools CP-SAT | ◐仅约束求解 | ● math model | ● | ●只传约束/结果 | ● | ● | 低(Apache) | 先做隔离benchmark，不作产品本体 |
| Vendor AI tools (Forma/TestFit/Finch/Snaptrude) | ?–●（宣传） | ● chat/param | ? API/export | ? | ? | ? | 商业/锁/未测 | 做竞品pilot/UX对照；不能拿marketing当ground truth |

**结论**：没有“一个软件解决全部”；MAIBuild最值得做的是**设计意图→专业能力网关→证据/评价**，后端工具可换。AI-native goal: 让Agent一次提交完整意图+约束+可接受标准，工具返回结构化候选/证据；相比逐UI操作减少不必要的上下文/步骤，但保留专业审查/安全/数据验证。**不能因为现有工具开源/已装就用；也不能因为没方便API就忽略**——按实际结果、成本、许可和维护评估。

## 4. 外部工具/技术生态候选（无默认选择）

- 几何内核/网格：Manifold, OCCT, Blender Geometry；适合不同精度/任务。
- 参数化：Grasshopper, Dynamo, Geometry Nodes,自研参数模型；先做小接口验证。
- 布局/优化：CP-SAT；其他MILP/启发式/模拟退火等需小bench；不是CP-SAT唯一。
- BIM/IFC：IfcOpenShell/web-ifc/Revit/ArchiCAD adapter；IFC4.3/ISO16739-1:2024（S-01/02）。
- 结构/环境/声学/客流：专业外部软件/顾问；本报告不选具体品牌；需license/验证。
- 渲染：现有three.js→后续Blender worker或其他offline。
- 资产/材料：本仓库 asset_registry/furnish_rules为初始参考（无日期）；未来需EPD/供应商/价格治理。
- Agent协议：MCP/CLI/JSON schema/typed function call，等设计操作语义稳定后再标准；不要先把空壳协议化。

## 5. 许可证/采购风险速记（需律师复核）

- Blender GPL-3.0-or-later（S-14）；IfcOpenShell LGPL-3.0；OCCT LGPL-2.1+exception；Manifold Apache-2.0；OR-Tools Apache-2.0（需核实版本/发行）；three.js MIT；Rhino/Revit/ArchiCAD/SketchUp商业许可。**本报告非法律意见**；链接/分发/打包方式、云SaaS条款都可能不同，必须做法律/采购审查（J D-17）。
- 数据互操作：外部格式不要直接变内部truth；应有MBP provenance/ID/单位/CRS映射和round-trip测试。
- 版本/维护：开源活跃≠可长期维护/性能合格；vendor API/价格变更风险需contract/pilot。

## 6. 最短路径试验建议（未授权开发，仅研究建议）

1. **Benchmark-0**：用同一B1式小任务，比较“手工GUI Computer Use”“Blender headless worker”“我们的结构化 solver+检查”的end-to-end operations/context/latency/quality（需新沙盒/许可）。只作研究，不进主线。
2. **Layout solver A/B**：CP-SAT vs 自研有限枚举 on 14 assignments & harder case；测量 feasibility/time/解释/证明；只隔离。
3. **BIM adapter spike**：真实IFC样例的import/ID/units/geometry round trip；不要从空数据开始造IFC。
4. **Vendor PoC**：用 Autodesk Forma/TestFit/Finch等做2–3个用例的短期 UX/outcome 评估（许可/数据允许时）。记录输出质量/人工重做/数据lockin，不直接把其商业KPI当benchmark。
5. **度量**：结果质量（专业评审）+总成本/步骤/上下文+失败恢复。不要用“工具调用次数少”单独证明胜利。
