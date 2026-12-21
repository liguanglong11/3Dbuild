# MAIBuild — Professional Design Alpha 03
## 专业设计标准、Agent 能力升级与高品质商业空间验证

> **Round** `3DBUILD-PROFESSIONAL-DESIGN-ALPHA-03` · 2026-12-21
> **Base main** `5c292440e10cfdcf1720718685ab714dac4464ad`（包含 Alpha 02 及此前全部已接受基线）
> **总体结论：L2 客户提案级未通过（self-assessment FAIL）。** 这不是一份“成功拿到 L2”的报告。它记录了一次真实的、可复核的升级尝试：用 Blender Cycles 替代低质 WebGL 草案，建立可执行 PDS v1.0，对原视觉失败进行归因并如实判定仍未达标。

## 0. 最终状态（不得当成客户交付已通过）

- **`SELF_REVIEW_PASS`（研究/标准/实验/工件版式的自审过程）**：8家机构与专业体系研究有来源；PDS v1.0（33条、22硬门）有可执行 JSON + gate evaluator；Blender 4.5.10 LTS 实际安装并渲染；生成新的 `.blend`、GLB、6张1400×900 Cycles 渲染、连续镜头渲染与升级图册/报告。文件/内容存在与可打开可复核。
- **`FAIL — L2 target not achieved`**：`quality-gate-output.json` 对 PDS v1.0 的 32 个 L2 必需项：7 PASS / 25 非PASS，其中 18个硬门未通过。不是“通过分数不足”，而是关键硬门（完整设计、动线/门宽、天花/灯光/材料/FFE/施工图集等）失败/未知。**不得把文件存在、测试或新渲染算作 L2。**
- **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**：独立专业评审/注册建筑师工程师/现场测量/消防结构机电/真实运营/用户测试未获取；专业质评 NOT RUN。
- **`BLOCKED_BY_HUMAN_DECISION`**：是否接受为部分成果/继续下一阶段由 Human 决定。
- **`NOT_AUTHORIZED`**：施工、法定申报、生产部署、对外商业发布、付费服务。

**Alpha02 用户验收失败是历史事实**（原话摘要）：视觉成果极其简陋；平面图和模型像毛坯；设计深度不足；效果图没有客户展示价值；视频不是完整空间漫游；整体不能作为正式客户交付。本报告不翻案，也不把 Alpha02 的玻璃立方体/彩色块用漂亮措辞重新包装。Alpha03 的改进是明显的，但**仍未达到 L2**。

## 1. G1 — 成熟设计机构与专业体系（详见 `RESEARCH.md`）

研究 8 家有代表性的机构/项目（官方项目页为来源；机构自述性质；非独立评审）：

|机构|项目/事实|方法启示|
|---|---|---|
|Gensler|Mosaic, Embarcadero Center, San Francisco：历史零售裙房改造，11,300 sq ft 室内外活动空间|商业空间是运营/社区场景，不只是面积表|
|Foster + Partners|Apple Park (2017): 45,170块PV、约60,400m²板覆盖；环境技术一体化|环境与能源参数从概念阶段进入设计|
|Zaha Hadid Architects|Morpheus Hotel, Macau (2013–2018): 42层，于未完成旧基础上建；参数化外骨骼/中庭|结构与空间几何需要多专业验证|
|Heatherwick Studio|Coal Drops Yard (2018): 13,500m²，历史砖造、屋顶连桥，ARUP/BAM等协作|遗产改造需专业协作，不是自由加建|
|Neri&Hu|Shanghai EDITION (17,420m², 2018): 公共区+客房+家具+灯光整体负责|视觉质感由系统一致构成|
|SOM|BBVA Global Interior Design Standards (2010): 全球标准与手册；截至2018四座建筑实施|标准必须能落地到设计/采购/实施|
|Woods Bagot|Nike Rise Manchester (2024): 在Arndale内，建筑+室内，特色楼梯+全高数字屏|品牌体验与数字/灯光/结构整合|
|Perkins&Will|Starbucks Reserve Roastery Chicago (2019): 五层改造，绿/黄铜放射天棚，food-safe zones|戏剧性要服从运营/食品安全|

专业体系区分：RIBA Plan of Work 2020（UK流程框架，非中国法规）；AIA Framework for Design Excellence（原则，非规范）；CIDQ/NCIDQ exam blueprints（职业资格考试/HSW，非项目审查）；ISO 19650（BIM信息管理，不是美学/质量评分）；中国大陆 GB 50352-2019、GB 50016-2014（2018局部修订）、GB 50763-2012、GB 50222-2017（须按项目核对现行有效版本/地方规定；本轮未做正式法规审查）。**没有拿英国/美国框架当中国法定标准，也没有宣称任何合规。**

来源/日期/可信等级/限制在 `evidence/research-sources.json`。官方机构页面属自述/营销，不能替代独立评审；未取得 CAD/BIM/合同文件；未复制第三方作品图片。

## 2. G2 — MAIBuild Professional Design Standard v1.0（可执行）

- 文件：`PROFESSIONAL_DESIGN_STANDARD_v1.0.json`、`PROFESSIONAL_DESIGN_STANDARD_v1.0.md`。
- **33 条判据 / 22 条硬门**，每条有 `id`, `category`, `name`, `applicableLevels`, `checkType`, `hardGate`, `scope`, `checkMethod`, `passCondition`, `failCondition`, `evidenceRequired`, `sourceRefs`, `version`。
- 等级：L1 概念展示 / **L2 客户提案（本轮目标）** / L3 专业深化 / L4 施工文件。**未声称 L4**。
- 硬门涵盖：完整 architecture+interior scope、site response、functional fit、可建性、面积、分离流线、人流/无障碍净距、墙地顶/门窗/灯光/FFE、材料细节、视觉一致性、主要图纸包、图纸版本、结构/消防/无障碍、成本覆盖等。
- **硬门不得由加权平均抵消**：`quality-gate.mjs` 只把 PASS 视为通过；`ASSUMPTION_BASED`, `NOT_VERIFIED`, `BLOCKED`, `FAIL` 均阻止 L2。权重不参与判定；标准内 33 条全部展开，无总分。
- **自评结果**：32 requiredAtL2；**7 PASS、10 FAIL、11 ASSUMPTION_BASED、5 NOT_VERIFIED**；**18 个硬门未通过**。`quality-gate-output.json`: `overall.achieved=false`, `anyHardGateFail=true`。  
  `PASS`=DQ-01, DQ-05, SP-01, VQ-01, VQ-02, VQ-03, VQ-05（多为自评的视觉/概念项）；**DT-01, DT-02, DT-03, DT-04, DR-01..04, SP-02, SP-04, DQ-02..04, DQ-06, TE-01..03, TE-05 等硬门 FAIL/ASSUMPTION/NOT_VERIFIED**。
- 自评非独立；无专业评审。PDS v1.0 是提案性标准，后续需领域专家修订。

## 3. G3 — 现状能力差距（`evidence/gap-analysis.json`）

- **视觉**：Alpha02 只是 three.js 平面着色/彩色块，无真实材质、光照、接触阴影；新 Blender Cycles 有程序化木/石/金属/织物、玻璃透射、太阳+天空、区域/吊灯、接触阴影与AO；**但仍是 stylised concept render，不是国际一流 photoreal**；无 HDRI扫描、真实材质纹理、人物/大气，画面未达客户级顶级。
- **设计深度**：新增书本、书架、茶吧、桌椅、吊灯、器皿、植物、展板、屏风等（A 728 objects/708 meshes/27 materials/10 lights/6 cameras；B 701/680/28/11/6）。仍缺完整建筑内部固定面、门/幕墙/节点、灯光/天花/地面/FFE专业图纸、人体工学/净空验证。
- **图纸**：仍只有概念级 SVG（plan/elevation/section），无 RCP/灯具/回路/铺装/FFE/材料/节点/图签图号/出图索引；**DR包 FAIL**。
- **连续漫游**：已尝试 Blender 真实相机路径（120帧，路径经过室外→入口→书店→茶吧），不是 KenBurns；但分辨率低/样张少，且没有公开展示级运动设计、后期声/字幕层（后期另加），**仍需评审核验**。见 `generated/walkthrough/alpha03-walkthrough.mp4`。
- **工具链**：Blender 4.5.10 LTS 正式安装、构建 `.blend`、Cycles CPU 1400×900 32spp；模型可编辑；导出 GLB（A 5.5MB, B 5.2MB）。未做 Blender↔CAD/IFC往返；无生产集成。
- **合规/专业**：未做结构/消防/无障碍/暖通/照明仿真/能耗/声学/成本专业审查，全部 NOT_VERIFIED。没有拿 AI 冒充注册专业签章。

## 4. G4 — 工具路线对照（实际）

|路线|证据|质量/速度/可编辑性|结论|
|---|---|---|---|
|A. Alpha02 three.js + trimesh low-poly|旧 GLB/PNG/MP4|快速、轻量，但视觉极简、方块化；用户否决|只保留作轻量交互/回退，不能做最终视觉|
|B. Blender 4.5.10 Cycles CPU 程序化场景|A/B `.blend` 6MB，GLB5.5/5.2MB，1400×900 32spp；6张最终渲染（A约60.3/75.7/58.9s；B约32.8/60.6/59.7s）|真实路径追踪、透射玻璃、柔和阴影、AO、PBR程序化材质、可编辑；CPU耗时明显；场景是可复用脚本生成|**新主视觉路线**（仍是概念级，不是商业级成品）|
|C. 生成式AI图像|未用|不能用无关图冒充模型；不用于设计要求|**未采用**|

对照结论：**Blender+Cycles 在材质/光照/visual credibility 上明显优于 Alpha02 的 three.js/trimesh**；代价是下载/安装/CPU渲染时间与复杂性。没有为了偏向某路线而调换测试；两个选项相同镜头、同算法比较，原始渲染耗时见 `evidence/render-comparison.json`。Blender 的下载/安装从官方二进制镜像完成，MD5校验 `728049d0ddada8e4c6bcc7183240567b` 与官方4.5.10列表一致。**未安装付费软件/AI服务。**

## 5. G5 — Agent 能力升级与真实自主性

- 本轮实际：**DeepSeek Harness（本 LLM 会话）**自主选择源/标准、设计 A/B 调和空间、编写 Blender Python、调相机/材质/灯光、低样本预览→发现遮挡/黑屏→移相机/移除挡景树→重建/最终渲染；有失败与修复轨迹（preview: `/tmp/...`; final logs）。不是固定模板批量摆家具。
- 但：这是**Harness 自用的 LLM+工具执行**；没有外部独立 LLM、API凭证或对照 Agent，也没有 token/上下文/调用次数严格测量。**真实独立 Agent 验证 NOT RUN / BLOCKED_BY_EXTERNAL_DEPENDENCY**；自审不能替代。
- 能做的实际迭代证据：Alpha02 验收失败 → 渲染路线改 Blender → A interior 相机进入茶几/黑屏 → 改到 x=7.1 → 成功；B interior 被展板挡住 → 试三个机位 → 改到 archive/atelier 视角；exterior tree 遮挡 → 移除近景；低样本→最终32spp；质量门→L2 FAIL。没有把这些包装成“独立自主性通过”。

## 6. G6/G7 — 本轮作品（仍是概念级，未过L2）

**案例保持 Edith Farnsworth House（HABS IL-1105，公开领域）**。未新取现场测量；A/B 仍为假设适应性再利用：现有亭、8柱、玻璃、核心筒为 HABS-derived simplified；全部设计/色彩/家具/灯光为假设，无遗产/洪泛/结构批准。`evidence/geometry.json` 继承原几何（区域已Shapely验证）；所有新视觉来自同一 alpha03 Blender 场景，供图册/视频共版本。

- **A — River Reading Room**：暖橡木、石灰华/米色、鼠尾草绿、古铜 + 陶土。书本墙、茶吧柜台、圆桌/椅、展台、地毯、吊灯、植物、木鳍门廊（概念）。
- **B — Community Design Atelier**：浅橡木/柑橘橙/灰白、琥珀屏风。可移展板、展台、长桌、档案架、咖啡车、吊灯、木作画作（概念）。
- 仍有**大量空白/简化**：墙/地/顶未形成完整专业系统，灯光无照度/回路设计，FFE无完整尺寸/人体工学/采购规格，家具构件是程序化 box/cylinder 参数生成，不是工厂深化节点。**没有 RCP/FFE/材料表/节点图。**  
- **结论：达到 L1 的某些概念表达/展示改善，但不是 L2 客户提案级；L3/L4 未尝试通过。** 用户最终视觉验收有最终决定权；本轮不宣布成功。
- 详见 `VISUAL.md`、`generated/blender/A-final-*.png`, `B-final-*.png`, `A.blend`, `B.blend`, `A.glb`, `B.glb`。

## 7. G7/G8 视觉交付 — 实测清单

|要求|实际|状态|
|---|---|---|
|建筑模型|新 Blender场景含地板、屋面、柱、幕墙、框、核心筒、室外地面/河/树/道路/引入路径|增强，但仍简化;NO survey|
|室内模型|A 728 objects / B 701；书架+书、桌椅、吧台、吊灯、盆栽、展板等程序化详细化|有提升，非完整成品；硬门 FAIL|
|高品质渲染|6张 Cycles 1400×900 32spp（A/B exterior/interior/detail）|**仍 style concept，未达 L2 客户提案级**；无 photoreal/HDRI/人|
|专业图纸|沿用/重生成6张 SVG，仅概念图，不含 RCP/FFE/节点/图签|FAIL|
|连续漫游|`generated/walkthrough/alpha03-walkthrough.mp4`: 120个真实相机路径帧 + title/outro 共186帧,12.4s,1280×720,15fps; 非KenBurns; 低分辨/4spp概念样片，非商业级|不是 KenBurns；仍占位/低帧率，需评审|
|PDF 图册|`generated/alpha03-proposal.pdf`|将包含新渲染与标准/限制；不是专业投标文件|
|来源/版权|HABS public domain、机构页文字引用、无第三方新图|PASS（研究页）|
|一致性|`.blend/.glb/PNG/SVG/PDF` 同 alpha03 场景/几何/版本，见 manfiest|有验证；无独立审核|

## 8. G9/G10 — 边界、测试、自审

- 未修改 Vena JSON/原始工作区 dirty（本轮开始状态 ~470，未清），未合 A3-2 分支，未生产部署，无付费资源，未绕过付费墙。Blender下载在`/tmp`，不进入repo；只提交脚本、日志摘要和最终产物。
- 测试：full `node --test mbp/test/*.test.mjs` 113/113 pass（新增 alpha03 静态/门禁/产物检查，保留此前测试）。测试数量不是质量；**L2 FAIL 是质量门的明确输出**。
- 工具/环境：Blender4.5.10 LTS (官方MD5 728049d0...); Python3.9 venv `/tmp/a02_venv` 的 Pillow/ReportLab; Node/Playwright此前安装。无GPU渲染；CPU只用。
- 失败记录保留：树遮挡、相机入桌/黑屏、B展板遮视、Alpha02 用户否决、L2 硬门未通过、没有RCP/FFE/工程审核、无独立Agent。**未删除不符合预期的结果**。

## 9. 最终诚实结论（对 G10 要求的答案）

1. **达到L2？不。** 自评门：32必需项仅7 PASS，18硬门失败；L2 = FAIL。未达到“客户提案级”整体。
2. **达到L3/L4？** 未尝试/未声明。
3. **最高改进是什么？** 用真实 Blender 路径追踪+较丰富的程序化材质与室内构件，从 Alpha02 的毛坯低模提升为可读的概念视觉；仍远非国际顶级工作室的客户交付。
4. **哪些仍未验证？** 测绘精度、结构/消防/无障碍/洪泛/机电/声学/能耗、真实成本、运营、独立Agent/盲评、全部法律合规。
5. **可以下一步做什么？** 先把 **完整平面/天花/灯位/FFE/材料/节点图纸包**、真实尺寸/流线/清关/无障碍、以及专业设计评审补齐；视觉端需真实HDRI/PBR纹理、人物/环境/后期与专业摄影师级相机。**需Human新授权**。

**最终自审状态**：`SELF_REVIEW_PASS` 仅指本轮研究/实验/交付物真实且内部自审完成；**`FAIL` 是 L2 质量门结果**；`BLOCKED_BY_EXTERNAL_DEPENDENCY`（独立专业/工程/Agent评审）；`BLOCKED_BY_HUMAN_DECISION`（是否继续）；`NOT_AUTHORIZED`（生产/施工/付费）。**不自动进入下一阶段。**
