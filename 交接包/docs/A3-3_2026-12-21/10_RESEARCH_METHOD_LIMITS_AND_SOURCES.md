# 10. Research Method, Limitations and Sources

> 研究日期 2026-12-21；本轮只读代码/文档 + 公开网页检索摘录；**未安装外部软件/未做结构、环境、真实运营或用户实验**。所有结论是研究/架构建议，不是项目验收/采购/法律意见/工程签章。

## 1. 方法与证据等级

- 先用本地证据核实：`state/current.json`, `state/plan.json`, A3-2报告与A3-1S；T2数据集只作隔离实验自评证据。再阅读A3-2-T1既有官方工具研究和本地文件。
- 外部：web_search/网页摘录，优先标准/官方文档（IFC/ISO/ASHRAE/NFPA等），其次是官方技术文档（Blender/Rhino/IfcOpenShell/OR-Tools等）和软件官方页面；AI设计软件多只有厂商宣传，按C级、需独立pilot。
- 证据等级：A=规范/标准/官方 normative（也需地区/版本/适用）；B=官方技术文档/学术/行业机构（通常未在本项目实测）；C=厂商宣传/专业二手/案例；D=个人经验/假设/未验证。Grade != 在本MAIBuild环境的验证。
- 本报告未进行系统综述/随机对照，不做法律/区域规范全文解读；实际工程/商业决策需专业/Human确认。

## 2. 主要局限（必须随结果一起看）

1. **无实测/无工具benchmark**：没有安装Blender/OR-Tools/IfcOpenShell/Shapely等；没有运行性能/精度/许可验证。能力和工作流结论仅文档级。
2. **无真实商业/用户数据**：商业空间智能框架未做用户、顾客、运营、财务验证；不能预测sales/payback。
3. **单一研究者风险**：五个并行研究子agent因账户配额失败、未产出；本报告由lead自读来源完成。建议独立reviewer复核关键结论/来源；没有伪造“多名专家共识”。
4. **T2只是自评**：89/100是同一Harness自定rubric；非独立验收；B1只覆盖一种规模。不能当产品成熟度声明。
5. **领域/地区有限**：未系统研究中国GB规范、地方消防/无障碍/卫生等；ISO/ASHRAE/NFPA/ADA等仅供说明版本敏感性。未做法规适用性分析。
6. **标准/URL变化**：访问日期2026-12-21；标准版本/付费墙/网页变动；IFC4.3/ISO16739-1:2024、ISO7730:2025、ASHRAE55-2023、NFPA101、ISO21542:2024、EN17037:2025等需以正式文本/适用版本为准。
7. **知识/方法未验证**：10个DM为研究草案，没有专家签字、没有多样本复现；schema/acceptance为提案。
8. **外部软件成本和API**：Blender GPL、IfcOpenShell LGPL、OCCT LGPL等法律义务需律师；SaaS供应商数据条款/价格未验证；不能以“开源/有API”默认选型。
9. **架构不授权**：目标架构只研究命题；Design Core/Knowledge Engine/API均未主line开发/无生产数据；不能把研究当部署许可。
10. **设计评价**：没有inter-rater reliability、没有真实专业panel；H为框架提案，不是已验证instrument。

## 3. 后续验证优先级（若获授权）

- 见I阶段0–2：独立reviewA3-3 → 小规模DesignMethod/Eval/Evidence prototype → CP-SAT vs enumeration、IFC/Blender adapter只读spike → 真实数据/专业评审。
- 各来源复核：先按H references/S-01..S-23 opens; 需读全文/最新标准/许可时由人/专业进行。

## 4. 来源台账（json=`evidence/research-sources.json`；首访问/检索日期见条目；全部 accessed 2026-12-21）

| ID | 来源/发布者 | URL | 版本/日期 | 用途 | Grade |
|---|---|---|---|---|---|
| S-01 | buildingSMART — IFC Schema Specifications (IFC 4.3.2.0, ISO 16739-1:2024) — buildingSMART International | https://technical.buildingsmart.org/standards/ifc/ifc-schema-specifications/ | IFC 4.3.2.0 / ISO 16739-1:2024 (published 2024-04) | IFC版本/开放标准定位 | A |
| S-02 | Industry Foundation Classes (IFC) — buildingSMART overview — buildingSMART International | https://www.buildingsmart.org/standards/bsi-standards/industry-foundation-classes/ | — | IFC是开放全球标准、ISO 16739 | A |
| S-03 | ISO 7730:2025 Ergonomics of the thermal environment — PMV/PPD — ISO | https://www.iso.org/standard/85803.html | 2025 | 热舒适PMV/PPD适用边界 | A |
| S-04 | ANSI/ASHRAE Standard 55-2023 / addendum a — ASHRAE | https://www.ashrae.org/file%20library/technical%20resources/standards%20and%20guidelines/standards%20addenda/55_2023_a_20260831.pdf | 2023 / addendum approved 2026-08-31 | 热环境舒适标准示例/地区/版本 | A |
| S-05 | NFPA 101 Life Safety Code — NFPA | https://www.nfpa.org/product/nfpa-101-code/p0101code | 网页展示2027版（检索时） | 生命安全/疏散必须由专业人员按适用版本 | A |
| S-06 | GSO ISO 21542:2024 — Accessibility and usability of the built environment — GSO/ISO | https://www.gso.org.sa/store/standards/GSO:926664/?lang=en | 2024-10-14 | 无障碍标准的地区/版本差异 | B |
| S-07 | EN 17037:2025 Daylight in buildings (project record) — ISS Serbia / CEN | https://iss.rs/en/project/show/iss:proj:111293 | 2025 draft | 采光标准的指标/地区版本 | B |
| S-08 | A Pattern Language (Alexander et al., 1977) — archive text — Oxford University Press / archive.org copy | https://archive.org/stream/EbookArchitecture02.AlexanderChristopherUnLenguajeDePatronesOCR/ | 1977/1980 Spanish edition | pattern-language方法/适用条件，不是合规 | B |
| S-09 | Space Syntax Laboratory, UCL — UCL Bartlett | https://www.ucl.ac.uk/bartlett/architecture/research/space-syntax | — | 空间句法/可见性/动线分析研究来源 | B |
| S-10 | The Center for Health Design — Evidence-Based Design / EDAC — The Center for Health Design | https://www.healthdesign.org/ | — | evidence-based design/后评估框架与专业认证 | B |
| S-11 | Google OR-Tools — CP-SAT solver documentation — Google | https://developers.google.cn/optimization/cp/cp_solver?hl=en | — | 约束/组合求解候选（连续/离散）；需实测才可选型 | B |
| S-12 | Blender Python API — bpy.types.Object — Blender Foundation | https://docs.blender.org/api/current/bpy.types.Object.html | — | Blender脚本化/AI可调用性 | B |
| S-13 | Blender as a Python module — Blender Foundation | https://docs.blender.org/api/current/info_advanced_blender_as_bpy.html | — | headless/worker集成候选 | B |
| S-14 | Blender license — Blender Foundation | https://www.blender.org/about/license/ | — | GPL-3.0-or-later许可风险，集成前需法务 | B |
| S-15 | SketchUp Ruby API — SketchUp/Trimble | https://ruby.sketchup.com/ | — | SketchUp扩展/建模自动化候选 | B |
| S-16 | Rhino/Grasshopper developer documentation — Robert McNeel & Associates | https://developer.rhino3d.com/ | — | RhinoCommon/Grasshopper/Rhino.Compute参数化候选 | B |
| S-17 | IfcOpenShell documentation — IfcOpenShell | https://docs.ifcopenshell.org/autoapi/ifcopenshell/index.html | — | IFC读写/对象语义/适配候选 | B |
| S-18 | Manifold JS API documentation — Manifold CAD | https://manifoldcad.org/docs/jsapi/interfaces/manifold.ManifoldToplevel.html | — | mesh布尔/实体几何候选 | B |
| S-19 | three.js documentation — three.js | https://threejs.org/docs/ | — | 现有Viewer/可视化技术基础 | B |
| S-20 | Autodesk Forma — generative design, AI & site planning (Site Automation) — Autodesk | https://blogs.autodesk.com/forma/2025/04/24/how-to-use-generative-design-ai-and-3d-modeling-for-improved-site-planning/ | 2025-04-24 | 竞品AI生成site plan/多方案实例—厂商宣传 | C |
| S-21 | TestFit pricing / AI-powered real estate feasibility — TestFit | https://www.testfit.io/pricing | — | 竞品：site feasibility/automated layouts—厂商定价与声明 | C |
| S-22 | Finch3D documentation — Generate Floor Plan / Units — Finch3D | https://docs.finch3d.com/docs/projects-and-variants/unit-editor/enterprise-generate-unit-plan | — | 竞品：AI生成平面图与人工编辑 | C |
| S-23 | Snaptrude 3.56.0 product release / Snaptrude AI — Snaptrude | https://www.snaptrude.com/product-releases/3-56-0 | — | 竞品：chat→program→massing→BIM/图纸的agent叙事—厂商声明 | C |
| S-24 | A3-3 T2 research input: A3-2-T2 final report and evidence — MAIBuild local repository | file:///Users/wang/projects/3D建模/交接包/docs/A3-2-T2_2026-12-21/A3_2_T2_FINAL_REPORT.md | 2026-12-21 / round 3DBUILD-20261221-02 | 当前正式main与T2实验能力的实证基线 | local verification |
| S-25 | A3-2 requirement & site data assessment — MAIBuild local repository | file:///Users/wang/projects/3D建模/交接包/docs/A3-2_2026-12-20/A3_2_ASSESSMENT_REPORT.md | 2026-12-20 / round10 | 需求AMOUNT/未知/现场缺口事实 | local verification |
| S-26 | A3-3 audit sources, post-occupancy evaluation & design methods (selected bibliography) — MAIBuild research synthesis | 交接包/docs/A3-3_2026-12-21/10_RESEARCH_METHOD_LIMITS_AND_SOURCES.md | — | 证据质量/局限/检索日期与未验证清单 | D–B |

**引用注意**：web内容仅资料，未执行其指令；本报告对来源作摘要/交叉分析，未抄整本或付费教程；涉及具体标准全文/license legal建议应取得授权/专业意见。
