# MAIBuild — Agentic Professional Design Alpha 02
## Edith Farnsworth House · River Pavilion（概念改造）

> **Round:** `3DBUILD-AGENTIC-PRO-DESIGN-ALPHA-02`  
> **Date:** 2026-12-21 · **Base main:** `a4a8bb4b42e13a2343613f17d45f63b106d13d84` (A0+A1 + Commercial Alpha 01)  
> **授权:** Human 本轮授权网络公开资料研究、实验代码、图纸/模型/渲染/视频，禁止生产部署、付费、真实项目数据写入。  
> **结论先行：** 本轮交付了可打开的**概念设计成果包**：真实建筑公开资料、来源台账、简化现状重建、A/B 两套不同策略的 2D 方案、3 个 GLB、模型驱动截图、28.4 秒 MP4、15 页 PDF 图册、查看器与证据。**它不是专业设计质量通过，不是测绘/结构/消防/遗产批准，也不能证明独立 LLM Agent 已通过盲测。** 最重要的边界都写在每一种成果上。

## 0. 最终状态

- **`SELF_REVIEW_PASS`（受控 alpha 交付）**：本 Harness 会话实际完成来源研究、案例选择、简化重建、概念设计、图纸/模型/渲染/视频/PDF 生成与自审；文件实际存在并经过可打开/可解析检查。
- **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**：独立专业评审、真实测量/现场访问、正式规范审查、独立 LLM Agent 盲测、真实运营/市场/预算资料 —— **NOT RUN**。没有具备资质的专业人员确认；不能称专业签章/合规。
- **`BLOCKED_BY_HUMAN_DECISION`**：下一步（继续产品化/招标/专业深化/下一阶段）等待 Human。
- **`NOT_AUTHORIZED`**：施工、法定申报、生产部署、对外商业发布、付费 API/服务、修改 Vena 生产数据/A3-2 分支。
- **设计质量总评：`NOT_VERIFIED`。** 这是设计概念和证据链展示，不是“可以交付给真实客户”的施工设计。

## 1. 真实建筑案例与选择

**选定：Edith Farnsworth House（伊迪丝·范斯沃斯住宅）**，14520 River Road, Plano, Kendall County, Illinois；Ludwig Mies van der Rohe，1945–1951；玻璃与钢的单一亭式住宅，现为博物馆。选择原因：公开的 HABS 实测图集完整（场地/平面/立面/剖面/详图），体量简单便于从真实资料走到三维；位置、层高、柱网等有公开标注。这是**假设性的再利用/商业概念**，不是受委托的项目；遗产与原洪泛环境使其实际商业使用须专业论证。

**候选桌面筛选：**

|候选|资料|选择|
|---|---|---|
|Farnsworth House (HABS IL-1105)|7张 HABS measured drawings + 公共领域照片；简单单一平面|**选**|
|Schweikler-Langsdorf House & Studio (HABS IL-340)|LOC 有平面图多张|未深入；多体量更复杂|
|Quarry Visitor Center (HABS UT-138)|LOC HABS 访客中心图|未深入；NPS/不同 typology|

筛选只是桌面可获取性；不是场地或商业可行性研究。选择前的过程见 `evidence/evidence-and-assumptions.json#candidateScreen`。

**关键来源（实际下载/查看）：**
- [Library of Congress HABS record IL-1105](https://www.loc.gov/pictures/item/il0323/)（记录页/搜索元数据；直接抓取返回 403）
- [公共领域副本 github.com/EduardoAndreu/ai_fundamentals_3D_modelling](https://github.com/EduardoAndreu/ai_fundamentals_3D_modelling)（README 声明 drawings/images 为公共领域，courtesy Library of Congress；照片 credit Highsmith / Schwartz）
- [Edith Farnsworth House official](https://edithfarnsworthhouse.org/)（背景/官方链接；本轮只读搜索摘要，未做官方访谈）
- 本地副本：`sources/habs/` 7张 HABS 图纸、`sources/photos/` 4张参考照片；每文件 URL/大小/sha/许可见 `sources/source_manifest.json`。

## 2. 现状重建：哪些是资料，哪些是推算

| 数据 | 来源及状态 |
|---|---|
| 整体矩形 **23.57 × 8.74m**（77′‑4⅜″×28′‑8″，含西侧 upper terrace） | **HABS 图纸标注**（02_General Arrangement Plan 可读）|
| 标高 **下层露台 0 / 主地面 0.71m / 天花 3.58m / 檐口 4.11m** | **HABS section 标注** |
| 约 1,500 ft² (≈139.4m²)住宅、60英亩场地、8根钢柱、约22ft柱距；住宅为1945–51年 Mies 的周末住宅、现为博物馆 | **公开二手资料/记录**，不是本轮测量；未完全独立核验 |
| 西侧 upper terrace 起线 x≈4.99m；core 约 [11.0,5.8]–[18.4,8.74]m，面积≈21.76m² | **我们根据平面图像/比例读取的近似**；缺少原始CAD与现场测量，low–medium confidence |
| 简化后内包络 23.57×8.74−西露台−core ≈140.63m² | 与公开约1,500ft²的≈139.4m²数量级接近，仅作 sanity check；不是精确重建证明 |
| 门、窗扇、幕墙分格、柱截面、结构连接、浴室/厨房隔墙、finish、基础、洪泛面 | **未验证 / 未建模/模型示意** |
| 设计中的 zone、颜色、家具、步行动线、标志、木鳍/琥珀屏风 | **全部是 AI 设计假设，不是现有建筑事实** |

**模型：** `generated/3d/existing.glb` — 矩形楼板/顶板、8根方柱、近全高玻璃、一个简化 core、壁炉块、场地与河；`A.glb`/`B.glb` 在同一外壳上加入方案区色块、家具、A木鳍/ B琥珀屏。GLB 是 Y-up、单位米；节点名含 `existing.*`、`A.zone.*`、`B.zone.*` 等。可打开、旋转、缩放；**不是测绘/BIM/施工模型**。

**未能得到的：** 真实 CAD/DWG、原始测量、现场照片采集、地形/洪泛/结构/机电资料、合法场地边界、正式停车/交通/客流数据、业主访谈。因没有这些，不能说“与真实资料吻合度已量化”；只能说**可读 HABS 图上的整体尺寸与标高 datum 被采用，其他大量为简化/近似**。

## 3. 设计：A/B 两种策略

**共同前提**：保留现有柱、屋面、楼板和核心筒作为不可动边界；所有新增为可逆的轻质展具/家具/可拆外挂构件，未经遗产/结构/消防批准。可用内包络 140.63m²（近似），A/B 程序面积分别为 120.63/120.15m²，其余 20.01/20.49m²作为 circulation residual。检查：六/七区 allInsideAvailable=true、overlaps=[]。设计数据 `evidence/geometry.json`；平面 `generated/drawings/plan-A.svg` / `plan-B.svg`；说明标签是双语。

### A — The River Reading Room / 河畔阅读客厅（体验/内容优先）
- **商业假设**：小型设计书店 + 茶饮 + 临河阅读 + 展陈 + 偶尔的工作坊；靠内容、选品与停留时长，而不是高翻台。
- **程序(㎡)**：入口5.28；设计书店37.40；临河阅读18.84；茶饮吧27.25；展陈16.65；工作坊15.20；circulation20.01。
- **动线**：入口 → 书店先形成浏览 → 临河阅读/茶饮；工作坊在东北后端。
- **外立面（概念）**：西侧上露台增加**可拆木鳍门廊**，暖色低标识带；无固定到历史玻璃上。属于概念图，不是许可文件。
- **优点/缺点**：安静、停留型体验强；阅读/茶饮大；但零售+餐饮的运营门槛高，工作坊容量小，公共事件弹性较少。
- **成本/风险**：参考家具 16,300–41,200 CNY（仅14/15件有价，茶吧柜台未计价）；洪泛、历史建筑审批、能耗、实际经营未验证。

### B — The Community Design Atelier / 社区设计工坊（制造/共享优先）
- **商业假设**：社区设计工坊/资料库 + 可出租展陈与市场 + 咖啡推车 + 小会议；靠社区活动、会员/工作坊、展陈租赁与轻餐。
- **程序(㎡)**：入口/信息6.40；展览/社区市场31.16；社区工坊17.64；设计资料库19.76；咖啡吧16.03；atelier13.96；小项目室15.20；circulation20.49。
- **动线**：入口 → 展陈/市场 → 资料库/工坊；咖啡推车位于入口侧边作为社交触点；项目室在东北。
- **外立面（概念）**：东侧南向跨间的**琥珀色可拆屏板**（半透明、概念）。
- **优点/缺点**：多用途、灵活、社区参与强；但需要运营内容/活动供给，较吵，商业零售收入稳定性未验证，储物/清洁后勤未测。
- **成本/风险**：参考家具 15,800–40,000 CNY（仅12/13件有价，咖啡推车未计价）；其余同上。

**实质差异**：不是改色或挪一两把椅子。A/B 的业态组合、面积分配、主要空间、家具系统、顾客旅程与外部措施不同；B 的展览+社区工坊+资料库为 A 所无，A 的书店+临河阅读+茶吧显著大于 B。**但“substantive”的专业/商业判断本身没有独立评审，也未做真实运营/用户测试；只能称“有实质程序差异的概念方案”。**

**视觉成果与 version**：全部 generated 文件由同一套 alpha-02 本地坐标、Zones/furniture（`geometry.json`）和 GLB 文件生成。渲染截图通过 `viewer.html?model=...` 对同一 GLB 的 WebGL viewport 捕获；PDF 直接引用同一 SVG/PNG；视频从这些 PNG 制作。没有使用外部/生成式 AI 建筑图像，也没有把历史照片当作我们方案的效果图。所有为 **CONCEPT ONLY / NOT FOR CONSTRUCTION**。

## 4. 交付清单（状态）

| G8 要求 | 实际文件 | 状态 |
|---|---|---|
| 场地分析/总平面 | `generated/drawings/site-analysis.svg` | **概念示意，有限**；无地界/交通/洪泛数据，非survey |
| 建筑平面（现状及A/B） | `generated/drawings/plan-existing.svg`, `plan-A.svg`, `plan-B.svg` | **概念方案图**；区域/面积/尺寸/图例/方向；家具/动线为示意 |
| 立面+剖面 | `elevation-south.svg`, `section-long.svg` | **示意图**；标注HABS datum；非施工图 |
| 可打开三维模型 | `generated/3d/existing.glb`, `A.glb`, `B.glb` | **可打开**（trimesh reload）; 简化、节点命名；无施工细节 |
| 3D互动查看 | `generated/3d/viewer.html` + `standalone-A/B/existing.html`（内嵌GLB，离线可开/旋转/缩放） | **通过文件打开验证**；低细节 |
| 模型驱动效果图 | `generated/renders/*.png` 12张1600×900 | **低保真** schematic WebGL；不是 photoreal/high-quality; no lighting simulation |
| 漫游 | 简单 2D pan/zoom teaser；无独立 3D first-person walkthrough | **未完成完整漫游**；替代为模型动画/多视角 |
| 建筑宣传视频 | `generated/river-pavilion-concept-teaser.mp4` | **可播放**，28.4s、1280×720、15fps；字幕/剪辑/Ken Burns；由GLB截图组成，非真实项目现场 |
| 完整PDF图册 | `generated/design-book.pdf` | **15页**，已读取验证；可读但非专业排版签章 |
| 入口HTML | `portfolio.html`, `README.md` | 可浏览，包含链接 |

**PDF目录**：封面；定位/已做与未证；案例来源；重建证据；场地；现状模型；A；B；对比；立面/剖面；模型渲染；3D viewer；成本；验证矩阵；结束。

**视频内容**：封面 → A外观/室内 → B外观/室内 → aerial → 结束；有镜头缩放、字幕与场景切换。没有音乐/音效（版权无问题）。它**不是**从实时相机在模型中逐帧漫游的动画，只是模型多视角静帧剪辑；不能冒充更高级的成品。

## 5. G1–G10 清单——实际做到哪里

| 工作包 | 本轮状态 / 说明 |
|---|---|
| G1 真实 LLM Agent 自主设计 | **部分**：本 Harness LLM 本身用 web_search/web_fetch/bash 做案例选择、假设、设计、编码；真实外部 LLM API/独立自主Agent对照基准 **NOT RUN**；没有 token/context/调用对比。`evidence/agent-trace.jsonl` 记录实际选择，不是固定脚本假扮。|
| G2 JSON/MBP数据架构 | **部分**：JSON保存来源/假设/几何/清单；GLB保存几何；SVG/HTML/MP4/PDF为媒体。未做JSON vs SQLite/JSONL的集成基准；旧MBP/DesignCore未改；不宣称完整数据架构验证。|
| G3 Python/多语言 | **实际**：Python Shapely几何/zone检查；Python trimesh GLB建模；Node/three.js浏览器查看；Pillow+ffmpeg视频；Playwright截图/PDF。未做同题多语言精度/性能全矩阵；Blender未装/未用（`bpy` 未验证）。 |
| G4 专业商业空间设计智能 | **概念部分**：定位/客户/功能/动线/陈列/成本叙述和 A/B 程序；但没有2026新 DesignMethods通过A0/A1 lifecycle；未实现新的完整专业方法链/多方案 solver/验证。沿用上一轮方法库的既有证据，不把它们冒充本轮新验证。 |
| G5 外部工具协作 | **部分**：HABS→structured JSON→GLB→three.js/WebGL→PNG→ffmpeg→PDF 真实链路；Blender/CAD往返/语义回传 **NOT RUN**。GLB节点名是简化语义，不是完整BIM。 |
| G6 综合商业+住宅泛化 | 商业A/B完成（概念）；**AR-01住宅本轮未重新执行**——时间与资源优先投入到 G7/G8，上一轮住宅仅limited synthetic；不能把它算本轮新结果。 |
| G7 真实建筑重建 | **完成概念级重建**：HABS来源、23.57×8.74整体、0.71/3.58/4.11标高、8柱模式、core近似、玻璃外壳；**不足**：非测量、无CAD、形状简化、未做独立校验；详见§2。 |
| G8 视觉交付 | 见§4：图纸、GLB、低保真渲染、视频、PDF已交；没有专业高保真渲染/完整实时漫游。|
| G9/Core extensions | **未做新的DesignCore扩展**；本轮主要是文件/几何/可视化 pipeline。此前A0+A1和Alpha01保持原样。 |
| G10 失败/负面经验 | 保留：HABS PDF直接fetch403；Blender不可用，改用trimesh+three.js；渲染非photoreal；立面/剖面/现场资料不完整；Agent独立性/专业评审未跑；没有伪造这些通过。 |

## 6. 验证记录（客观可复核）

- `node --test mbp/test/*.test.mjs`：**112 tests /112 pass /0 fail**（新增 `23_agentic_pro_design_alpha02.test.mjs` 验证文件存在、GLB magic、PDF页数/文件、视频时长等；原111保留）。
- `evidence/geometry.json`: A/B allInsideAvailable=true `/` overlaps=[]；A zone sum120.63+residual20.01=140.63available；B120.15+20.49=140.63。
- `model-manifest.json`: GLB三件分别重新载入成功，节点32/77/58（existing/A/B）；bounds含场地；三件生成后 fixed geometry。
- `media-checks.json`: video 28.4s、stream h264、尺寸；PDF 15页/4.2MB；standalone-A通过 file:// 加载窗口`__ready=true`与setView/拖拽测试（截图临时）；PDF在Chromium打印生成。
- **未验证**：survey accuracy、门洞/净宽/障碍/人员动线/视线/展陈/灯光/结构/消防/无障碍/洪水/遗产/造价；没有专业签章、没有现场专家、没有独立盲评。
- **重要**：测试与预览只证明文件存在、部分数学/几何一致、模型可载入；**不证明设计专业质量**。测试数量不是质量。
- **证据深度**：HABS annotations有可读来源；其余 design/家具/动线是假设。`evidence-and-assumptions.json`逐条记录。原文来源版权公共领域；设计产物为原始alpha-02工作；未绕过付费墙/登录。

## 7. 对最终15问的直接回答

1. **Agent真实自主？** 部分是：本Harness LLM自身发起搜索、选案例、定概念与几何/编码决策，`agent-trace.jsonl`可查；没有外部独立Agent/API对照或独立重复，不能称“已独立验证”。
2. **现状模型吻合度？** 整体矩形、三处标高、8柱节奏来自HABS可读标注；core/西露台/玻璃/细节是简化近似。没有测量精度数值证明；不能称重建准确。
3. **哪些尺寸有证据？** 23.57×8.74总体、0.71/3.58/4.11标高、约22ft柱距、1,500ft²/60acre（二手）。核心[11.0,5.8]-[18.4,8.74]和露台起线4.99是读图推算。
4. **哪些是推算/假设？** core尺寸/位置、窗格/门、柱位置精确、所有色彩/区域/家具/动线/外挂构件/成本；详证据台账。
5. **MyBuild哪些能力真实验证？** 本轮验证了：真实资料→JSON/来源台账→GLB→3D viewer→截图/视频→PDF的**alpha素材管线**及基础区域几何检查；未新增或检验专业DesignCore方法。不能把旧A1/Alpha01全算本轮。
6. **JSON与Python角色？** JSON是来源/假设/程序参数/几何清单的透明记录；Python做Shapely/trimesh/图像/视频；JS/three做viewer；没有验证JSON优于SQLite或Agent token成本。
7. **Blender实际价值？** 本环境未安装/未使用Blender；`bpy`不可用；用trimesh GLB + three.js替代。Blender集成/对比 **NOT RUN**。
8. **商业设计有专业意义？** 有清晰概念和空间策略，但未经专业/运营/法规确认；专业质量 **NOT_VERIFIED**。
9. **A/B实质差异？** 业态、程序面积、空间组织、家具系统、外立面措施均有差异；并非仅颜色；但是否足够专业/有市场依据未验证。
10. **图纸可用？** 作为概念展示/评审可读；不是施工图、未按制图标准完整标注，不能用于报建/施工。
11. **模型可开/继续编辑？** 可打开/旋转/缩放；GLB可被支持工具编辑；我们验证了reload和viewer，不证明Blender编辑流程。
12. **效果图与模型一致？** 来自同一 GLB 的 WebGL 截图，颜色/构件/布局一致；是低保真，不是高质渲染，更非实景。
13. **视频基于设计成果？** 是，逐场景取同一模型截图+Ken Burns+文字；不是预渲染真实项目现场，不含AI伪造建筑图。
14. **哪些仍未验证？** 见§6；包括测量、结构/消防/无障碍/洪水/遗产、暖通采光、真实成本/运营/用户、独立agent与专业盲评。
15. **距真正可交付平台差什么？** 真实测量/CAD+BIM管线、可信建模精度、专业设计方法库与硬约束、人流/无障碍/消防/结构/成本工具集成、Blender/工业级渲染/MCP工具契约、可复现独立Agent基准、专业签审与责任体系。

## 8. 明确失败与诚实限制

- 不满足“高质量渲染效果图”：没有Blender/路径追踪，仅为低细节WebGL图片；不把它包装成photoreal。
- 不满足“完整建筑漫游”：只有多视角静帧概念视频；没有在3D中连续镜头飞行。
- 不满足“完整专业设计链”：没有新可执行 DesignMethod 生命周期验证，没有可验证的人流/碰撞/视线/结构/消防/成本体系；G6住宅未重跑。
- 不满足“独立Agent证明”“独立专业盲评”“隐藏变体”：**NOT RUN / BLOCKED_BY_EXTERNAL_DEPENDENCY**。
- 不满足“精确现状重建”：仅公开图纸标注+简化假设；缺环境测量/CM。
- 无音乐/无付费资源；未修改原项目/Vena数据/真实A-B/A3-2 branch；未部署。

## 9. 入口与文件

- 本 PDF/HTML：`generated/design-book.pdf`, `portfolio.html`
- 3D viewer：`generated/3d/viewer.html`（通过本地HTTP服务）或 `standalone-A.html` / `standalone-B.html` / `standalone-existing.html`（内嵌GLB，直接双击）
- 3D模型：`generated/3d/existing.glb`, `A.glb`, `B.glb`
- 视频：`generated/river-pavilion-concept-teaser.mp4`
- 图纸：`generated/drawings/plan-existing.svg`, `plan-A.svg`, `plan-B.svg`, `site-analysis.svg`, `elevation-south.svg`, `section-long.svg`
- 渲染：`generated/renders/` 12张
- 证据：`evidence/geometry.json`, `evidence-and-assumptions.json`, `evidence/agent-trace.jsonl`, `model-manifest.json`, `media-checks.json`, `cost-and-quantity.json`, `tests.tap`
- 来源：`sources/source_manifest.json`, `sources/habs/`, `sources/photos/`

**最终状态：SELF_REVIEW_PASS（concept/prototype deliverables delivered and self-reviewed）· professional design quality NOT_VERIFIED · independent review/Agent/measurements BLOCKED_BY_EXTERNAL_DEPENDENCY · next stage BLOCKED_BY_HUMAN_DECISION · production NOT_AUTHORIZED.**
