# MAIBuild Alpha 09 · Professional Visual Breakthrough

**Round:** `3DBUILD-PROFESSIONAL-VISUAL-BREAKTHROUGH-ALPHA-09`  
**Date:** 2026-12-21 · **Design:** KILN & CO（Alpha08 同一设计，未重做方案）  
**Baseline commit:** `ed67ae6a859619b0b4f514d6767d77f38875b040`  
**Worktree:** `.agents/worktrees/design-capability-transfer-alpha-06`

## 0. 结果先行

- **做了实际视觉工作，不是文字方案**：直接审计 Alpha08 的 7 张静帧、两段视频抽帧与源码；冻结 4 个机位；真实执行 **A（PBR/HDRI/灯光）**、**B（真实资产与内容）**、**C2（纯 2D 后期对照）** 与 **D′（非生成式 3D+2D 混合）** 4 个出图比较臂，并保留失败迭代与 blocked 记录。
- **最佳可执行臂 D′ 相对 Alpha08 是明显突破**（自评/工具辅助）：视觉 8 维平均 **2.38 → 7.30 / 10**；平均高光裁剪像素 **19.9% → 0.64%**；4 个视图高光裁剪均在 0.48–0.75%，曝光不再爆。
- **但这不是“已通过专业评审”的合规作品**：D′ 仍明显是高质量 3D 渲染而非照片；没有人物/真实运营；**一名盲审的 fresh-context 同模型子 agent** 做了辅助核验（视觉 8 维 7.25；photo 6/10；仅凭图像无法确认布局保真，给 design fidelity 3/10），但这不是独立人类/外部专业评审。**不得声称 client-grade photograph / 独立质量门通过。**
- **AI 路线实际阻塞**：`edit_image` 返回“需要 Google Gemini API key”；没有配置图像提供方、canvas 未连接。没有生成任何 AI 图像；没有调用或花费任何付费视频/API 额度。**C_AI / 原 D(3D+AI) = BLOCKED_BY_EXTERNAL_DEPENDENCY；付费视频 = NOT_AUTHORIZED。**
- **设计保真不是靠口头保证**：45/45 个建筑 mesh 的 bounds/几何哈希与原模型一致；69/69 个设计家具 x/y 锚点校验通过（最大误差 0.01m）；主体水平面宽深匹配到 0.021m。相机 gallery/tea 为了去掉原 Alpha08 前景绿植遮挡而重新取景，**未移动墙、洞口、柱或家具**。
- **发现的 Alpha08 技术复现缺陷**：用其原始 `render_kiln.py` 重渲保存的 `kiln-co.blend`，hero 与 Alpha08 交付 PNG 的 MAE = **26.56/255**（R/G/B 均值 216.8 vs 190.3）。同一输入的新渲与我们的 control 完全一致，说明差异在“交付的旧图 vs 保存的旧 blend”，而非控制代码。我们记录而不追改旧文件；详见 `evidence/reproducibility.json`。
- **视频**：先完成静帧。没有重做完整 walkthrough/promo；只做了一条 7.667 秒的 **非叙事 motion study**（4 个轻推镜，1280×720/6spp，纯 3D 预览，非 AI、不是 walkthrough/promo）作为可播放媒体，文件 `generated/video/alpha09-motion-study.mp4`；完整动态门未评。

> 评分/记录均明确是 **模型自评/工具辅助**；不要把它当独立评审或校准过的行业分数。原始素材、脚本、seed、哈希、日志、失败图都可复核。

## 1. 范围、边界与继承

- **对象**：Alpha08 的 KILN & CO 设计（20×12m、11 分区、13 开口、69 件设计家具/设备；窑在中心、玻璃窑墙）。本轮**不重新设计**，不改布局、功能、面积、开口。
- **不做**：不清洗原仓 470 项脏工作区；不改 Vena JSON；不部署；不做外部发布以外的上传/营销；不碰真实客户数据；不主张施工/法规/成本合规；不重复 Alpha07 MAICut 迁移或适配器研究；不大改 Design Core/几何内核/图纸系统。
- **工作区**：原仓主分支工作区保持不动；本轮只在既有 design-capability-transfer worktree 的独立分支提交。原文件 `kiln-co.blend` / 7 帧 / 视频保持原样；本轮基线 COPY 在 `generated/baseline_original/` 且只读。
- **成本**：没有使用付费图像/视频 API。Blender CPU 本地时间：A 每张 89.8–119.9s，B 每张 93.5–105.3s（1400×900/64spp，Apple M1）；control 每张 37.9–50.9s（24spp）。
- **模型/评审**：当前会话模型为 DeepSeek-V4.1-Flash；可用的子 agent 模型族与之相同；没有跨模型评审。**独立专业评审 BLOCKED_BY_EXTERNAL_DEPENDENCY。**

## 2. Alpha08 实际审计 → Alpha09 决定

完整审计见 [`ALPHA09_VISUAL_AUDIT.md`](ALPHA09_VISUAL_AUDIT.md) 与 `evidence/audit.json`。关键事实：

- 7 张 1400×900 静帧经视觉桥逐张查看：hero/entry/studio/tea 都是“干净但简化 3D 模型”的读感；`k-detail` 的白色圆柱被读成“蜡/塑料/陶瓷”不确定；`k-axon` 是有用体块索引但不是成品图。
- `build_kiln.py` 的 19 个材质全是纯色 Principled；仅 6 个加了 Noise→Bump；**0 张颜色/法线/粗糙度/置换图**；家具/陶器/植物是 primitive 堆叠（608 对象不是细节）。
- 5 张静帧的高光裁剪率 11.86–29.51%；hero 平均亮度 0.854（0–1 近似 sRGB），画面过曝。
- gallery/tea 两机位分别离设计中的 plant 仅 0.2m/0.4m，视觉桥都报告大块虚焦绿色前景；gallery 右侧还有未查明来源的黑色大块。
- 视频抽帧：大标题/暗色覆盖占画面很大，同一套简化渲染；抽帧没有照片级进步。walkthrough 1920×1080/10fps/165 帧/16.5s；promo 1920×1080/24fps/585 帧/24.4s。
- 决定：先修相机遮挡，再做“材质+光+内容+呈现”的真实视觉升级；**不把对象数/贴图数/代码量当结果**，只以图像和可检查对比为准。

## 3. 基准与实验设计

**固定 4 视图**（`evidence/benchmark.json`，1400×900，Cycles CPU）：

| 视图 | 内容 | loc → target | 镜头 |
|---|---|---|---|
| hero | 入口 + 核心展廊 | 9.6,0.6,1.55 → 16.5,4.2,1.25 | 22mm（同 Alpha08） |
| studio | 制陶教学区 | 1.0,5.6,1.55 → 6.5,9.5,1.1 | 22mm（同 Alpha08） |
| gallery | 展廊 + 作品陈列 | 19.2,1.7,1.55 → 13.5,3.1,1.2 | 24mm（避开 (19.4,0.6) 绿植） |
| tea | 茶吧 + 连接 | 6.05,1.7,1.55 → 1.9,3.3,1.30 | 24mm（避开 (6.2,0.6) 绿植；抬高目标看清标识） |

A/B/D′/control 在同一冻结机位下对比；Alpha08 原图（旧 gallery/tea 相机）保留为历史对照，因此 gallery/tea 的原始并排是“历史基线 vs 新呈现”，**同机位隔离因果的图是 `*-same-camera-control-vs-best.jpg`**。A/B/D′ 共用同一 69 项布局与 45 项建筑；control 只改相机。单变量并不完美（B 是从 A 累积而来，D′ 是 B 后制），但已明示顺序，不伪装成严格消融实验。

**已执行臂 (4 + control)**：

- **A**：原几何不变；20 张 Poly Haven CC0 PBR maps（color/OpenGL normal/roughness/displacement 用作 bump）覆盖 concrete、plaster、white oak、terrazzo、marble、linen；HDRI `kloofendal_43d_clear_puresky` + sun + 原 fixture 功率缩放 + 2 个窗光 portal；AgX exposure 1.5；64spp+OIDN；f/6.3 DoF。**未移动建筑/家具。**
- **B**：A + 精修家具/灯具/陶器（lathe 双壁轮廓、四腿凳、格栅吧台、黄铜细节、背光层架、吊灯、窑炉细节等）+ 14 个 Poly Haven CC0 扫描模型（4 个陶瓷瓶、陶瓷罐、黄铜瓶、茶具、胡萝卜蛋糕、2 个盆栽、笔记本、木碗、雕花盘、巧克力蛋糕；24 个实例）+ 3 张原创海报/品牌字 + 茶具/蛋糕/书/工具/泥料/海绵/毛巾/菜单卡/陶器阵列 + 茶座编织地毯。重建 22 个灯（pendant/linear/track），3 个 invisible fill（35.2/52.8/7.7W）；exposure 2.0；64spp。没有添加人物。
- **C2**：对 Alpha08 原图执行确定性 2D 后期（S-curve、split tone、局部 clarity、轻柔华光、细颗粒、暗角、锐化），不改内容/几何；用来显示纯滤镜的边界。
- **D′**：B 的 64spp PNG + 同一 2D 后期。**非生成式混合**，不是 AI。
- **C_AI**：实际调用 `edit_image`（对一张 B 测试图，提示不改结构/布局/镜头）→ 返错缺 key；无输出；未花付费额度。**原 D(3D+AI) 随之 blocked**，未冒充。

**保留的失败迭代**：`generated/iterations/`（10 张测试图）+ `evidence/iterations.json`：A00 过暗 0.124 → A01 0.224（仍暗）→ A02 贴图提亮 0.324 → A03 0.364；B00 0.286（新几何遮光）→ B01 0.338（曝光不足）、B02 0.609（补光过亮发平，否决）→ B03 0.439（平衡）→ B04 tea 标识被吊灯挡/裁切（vision 只读 “& CO.”）→ B05 标识移到 z=2.95、target z=1.30 后完整可读。

## 4. 结果：真正变了什么

**曝光/高光（相对 sRGB 诊断，不是照度计）**

| | Alpha08 平均亮度 | D′ 平均亮度 | Alpha08 裁剪率 | D′ 裁剪率 |
|---|---:|---:|---:|---:|
| hero | 0.854 | 0.416 | 18.64% | 0.48% |
| studio | 0.820 | 0.412 | 29.51% | 0.68% |
| gallery | 0.764 | 0.426 | 11.86% | 0.65% |
| tea | 0.772 | 0.432 | 19.57% | 0.75% |
| 均值 | 0.803 | 0.421 | **19.90%** | **0.64%** |

- B→D′ 后制造成的像素差约 **MAE 8.87–9.61/255**（4 视图），是适度调色/质感，不是靠换图。
- A 的 hero/studio 视觉桥明确说：混凝土/木纹可读、曝光可控，但“perfect cylinders/boxes, sterile, uncluttered”仍像早期 3D；A 的视觉 8 维 4.00。**材料升级本身不足以突破。**
- B/D′ 视觉桥读到：陶器层架、窑炉、茶具/蛋糕、桌面工具、植物、品牌字，整体“photo-realistic / high-quality 3D architectural visualisation”；同时仍指出完美几何、均匀纹理、部分小字读不清、左侧座椅区偏暗平。**没有把“用 CC0 资产/对象多”当作结果，而是作为可见内容变化。**
- 并排图：`generated/compare/all-views-original-vs-best.jpg`；每视图 6 格：`generated/compare/{hero,studio,gallery,tea}-all-routes.jpg`；同机位：`generated/compare/{view}-same-camera-control-vs-best.jpg`。

**可直接查看（相对路径）**

- D′ hero: [`generated/route_d/d-hero.png`](generated/route_d/d-hero.png)
- D′ studio: [`generated/route_d/d-studio.png`](generated/route_d/d-studio.png)
- D′ gallery: [`generated/route_d/d-gallery.png`](generated/route_d/d-gallery.png)
- D′ tea: [`generated/route_d/d-tea.png`](generated/route_d/d-tea.png)
- 交互式图册门面：[`media.html`](media.html)（相对路径本地可开；Workbench 的 L2 另嵌 raw 图链接）

## 5. 十维自评（模型自评仅辅助；非独立专业评审）

量表：0–10，5=可用概念表现，7=专业视觉传达，9=可信照片级/出版级且需独立评审。**权重不用，平均只作透明摘要；不是质量门。**

| 维度 | Alpha08 原图 | control | A | B | C2 | **D′** |
|---|---:|---:|---:|---:|---:|---:|
| 材质真实感 | 2.2 | 2.2 | 5.0 | 7.1 | 2.2 | **7.2** |
| 灯光 | 2.0 | 2.8 | 5.5 | 6.6 | 2.4 | **7.0** |
| 尺度/透视 | 5.0 | 5.5 | 5.5 | 8.0 | 5.0 | **8.0** |
| 家具/产品细节 | 1.8 | 2.0 | 2.3 | 7.5 | 1.8 | **7.5** |
| 场景完整度 | 1.0 | 1.5 | 1.5 | 8.0 | 1.0 | **8.0** |
| 构图 | 3.0 | 5.0 | 4.9 | 7.2 | 3.4 | **7.2** |
| 色彩/氛围 | 3.0 | 3.0 | 4.8 | 7.4 | 4.0 | **7.7** |
| 照片级真实感 | 1.0 | 1.1 | 2.5 | 5.4 | 1.2 | **5.8** |
| 设计保真 | 9.0 | 9.0 | 9.0 | 8.5 | 9.0 | **8.5** |
| 跨视图一致性 | 8.2 | 8.4 | 8.5 | 8.5 | 8.2 | **8.5** |
| **视觉 8 维均** | 2.38 | 2.89 | 4.00 | 7.15 | 2.62 | **7.30** |
| **十维均** | 3.62 | 4.05 | 4.95 | 7.42 | 3.82 | **7.54** |

**辅助盲审**：子 agent `blind-visual-review` 在未读报告/证据、只读 8 张图的情况下，把 D′ 评为“从示意概念到 polished professional visualization 的实质提升”，但 photorealism 只有 6/10；并且**仅凭图像无法验证**墙/洞口/家具布局/相机保持，gallery/tea 原图的旧相机/遮挡使基线与新图不可直接对照，因此它给 design fidelity 3/10。该分数与源码级 45/45 建筑哈希、69/69 锚点校验**并不矛盾**：前者衡量图像证据的不可验证性，后者证明布局/建筑没动；同时它也提醒我们，家具造型与材质/陈设外观确实被有意升级，不能宣称“视觉上完全没变”。两个结论都保留。

**分开判定**（不能用一个总分抹平）：

- **视觉**：`SUBSTANTIAL_IMPROVEMENT_SELF_ASSESSED`（2.38→7.30）；仍是 CG，不宣称照片级通过。
- **设计保真**：`PASS_WITH_NOTES`（8.5/10，源场景校验；盲审仅凭图给 3/10）：建筑 45/45、家具 69/69 锚点、主水平面 w/d 通过；加的是陈设/材质/软装，不是搬墙或移家具。规格化新陈设不是采购认证；台面最多 2cm 挑檐；造型/材质升级不可从照片直接验证，必须看源场景证据。
- **技术复现**：`PASS_WITH_LIMITS`：资产 URL+sha、脚本、seed、日志、blend sha、manifest 在；Alpha08 delivered still 自身不可完全复现（见上）；新的 64spp 渲染未做第二次逐像素复现。
- **独立评审**：`BLOCKED_BY_EXTERNAL_DEPENDENCY`。只有同模型 fresh-context 盲审（辅助），没有外部人类、设计师、工程师、摄影或建模专家签字。
- **AI 图像路线**：`BLOCKED_BY_EXTERNAL_DEPENDENCY`（缺 key）；**付费视频/AI**：`NOT_AUTHORIZED`。

完整评分/观察见 `evidence/visual-evaluation.json`；门禁状态见 `evidence/gate-results.json`、`gate-output.json`。继承的 Alpha08 七组门**未**追认为通过。

## 6. 设计保真（细节）

`evidence/design-fidelity.json` + `architecture-invariance.json` + `furniture-invariance.json`：

- 原设计数据 `design.json` 与本轮副本 sha 完全一致（未改动 240m²/11 区/13 洞口/69 件家具）。
- 45 个建筑对象（floor/wall/ceiling/glass/mull/column/door frame）在 original、A、B 三者 names/bounds/5 位小数顶点哈希一致。
- A 的 mesh 对象名集合与 original 完全相同（581 个）——A 只有材质/灯光/相机变化。
- B 的 69 个家具锚点（x/y）全部落在 design ±0.01m 内；bench/shelf/table/plinth/rack 的主水平面宽深在 ±0.021m 内；5 个植物原坐标不变。
- 新增内容仅在既有桌面/架上/台面/凳边或茶座地毯区、墙上标牌/海报位置；不新增建筑、不删家具。两个 fill 光源 camera-invisible。
- 保留的注意：未做施工级/消防/无障碍/声学/成本/采购审核；CC0 实物只是视觉替身，非客户指定产品；无人物。

## 7. 技术与复现：事实、缺陷与日志

- **工具**：Blender 4.5.10 LTS (6dc0b208d1b5)，Cycles CPU，Apple M1；Python 3.9.6/Pillow 11.3.0/numpy 2.0.2；ffmpeg 9.1.git。详 `evidence/environment.json`。
- **PBR/HDRI/模型**：`fetch_cc0_assets.py` 用 Poly Haven 官方 URL；`asset-provenance.json` 记录 20 张纹理 map、1 个 HDRI、14 个模型及每个 include 的 URL/sha256/bytes；全部 **CC0 1.0**。`make_graphics.py` 的 3 张海报是原创 PIL 排版，无第三方图像。
- **源文件与命令**：`mbp/examples/professional-visual-breakthrough-alpha-09/README.md`（含逐命令复现）。资产 63MB、B blend 67MB 保留在 example 的 `assets/`、`renders/`（**不打进 git 大包**；URL+sha 可拉回；clone 后需运行 fetch 脚本）。交付包内的脚本/证据/最终图均为小文件。
- **哈希/日志**：`evidence/routes.json`（每臂输入/方法/参数/输出/时间/决策）、`render-timings.json`、`file-hashes.json`；A/B 的 blend sha 和 build manifest 在 routes 中；asset licence 证据在 `asset-provenance.json`。
- **未复现/限制**：Alpha08 saved blend 重渲与 delivered hero 亮度不一致（MAE 26.56/255，均值 216.8 vs 190.3）；没有 root cause 就未乱改。新渲染未做第二次同 seed 全尺寸逐像素校验。没有 lux 光度学测量、没有独立评审、没有安全/施工验证。
- **原仓保护**：本轮结束校验 HEAD、脏项数量、Vena JSON sha 不变（见 handoff 的 `checks` 与证据）。

## 8. 失败、新问题与适用边界

**仍失败/不足**

1. **照片级真实感只有 5.8/10**：物体仍完美、太干净、材质均一，无人物、无污渍/磨损/手工误差；D′ 仍读作高质量 CG。  
2. **构图**：hero/studio 稳定但陈旧；gallery 视野干净但前景略显拥挤；tea 左侧座区较暗、左墙空；镜头焦点/景深还可以更有取舍。  
3. **小字/字幕**：1400px 下 gallery 小副标题被 vision 误读（“GALLERY / FIRED BY DAVID” vs 实际 “FIRED BY HAND”）；tea 主招牌完整可读（裁切核对），但小字仍弱。  
4. **没有人物/运营**：没有咖啡师、学员、顾客；没有正在转动的拉坯机、窑温/蒸汽/食物温度等。没有运营能力验证。  
5. **内容来源**：CC0 扫描资产是通用物，不是 KILN & CO 的定制产品；不能当采购/货号/品牌验证。  
6. **AI 路线**：C 未执行，故 D-AI 的“3D+AI 混合”没有结果；只有非生成式 D′。  
7. **视频**：没有 new walkthrough/promo；只 motion study 预览；完整动态质量未评；没有付费 i2v。  

**最佳路线的适用边界**：D′ 适合 **概念阶段视觉传达/内部方案沟通/媒体预览**，可作为下一轮讨论的强视觉底稿；**不适合**作为施工图、法规合规、客户已批准产品、建筑摄影级最终交付、投标/公开发布唯一依据。  
**不适用**：需要严格色彩/照度校核、需要真实指定家具、需要可信人物行为、需要视频叙事或 AI 创意合成、预算/采购核对。

## 9. 下一步（条件化，不自动授权）

1. **先做独立评审**：请人类 art director 或独立多模态评审对 D′ 4 图 + 对照盲评；当前 fresh-context 盲审只是同模型辅助，仍维持“自评相对提升、photoreal gate 未过”的口径。
2. **下一轮视觉**（若继续）：加 2–3 个可信人物/运营瞬间（最好使用有许可的真人或高质量扫描，并做比例/动作核对）；增加局部磨损/灰尘/水渍/釉面差异；调整 tea 左侧光/墙；做 2–3 个机位替代（35mm 中景、细节 50mm）；再做完整 walkthrough/promo（区分动态评估，不用 AI 付费 API 除非单独授权）。
3. **AI 路线只有在提供方可用且单独批准**：先做 mask+line-art 约束的 2D 增强，不做结构/家具改写；所有输出做与 B 的几何对比和人工确认；付费 i2v 仍须明确金额/授权。
4. **技术**：修 Alpha08 baseline 复现差异（找到未记录的 exposure/grade 或场景状态）；把新全尺寸渲染做重复性验证；加自动检查到 CI；输出轻量 GLB/预览（本轮未做）。
5. **产品化**：把 CC0 资产替换为真实选定 FF&E；建立材料/灯具/产品清单与 procurement 规格；补足清洁/维护、照明照度模拟与人工签核。

## 10. 交付索引

| 文件 | 说明 |
|---|---|
| [`ALPHA09_VISUAL_AUDIT.md`](ALPHA09_VISUAL_AUDIT.md) | Alpha08 实际媒体 7 问审计 + 归因 |
| [`ALPHA09_ROUTE_MATRIX.md`](ALPHA09_ROUTE_MATRIX.md) | 多路线对比、参数、失败迭代、新问题、决策 |
| [`media.html`](media.html) | 可直接看的图册/对比/视频门面（相对路径，本地可开） |
| `evidence/benchmark.json` | 冻结机位/路线政策 |
| `evidence/design.json` | 原设计数据副本（sha 不变） |
| `evidence/routes.json` | 每臂输入/参数/输出/耗时/决策；blend+脚本 sha |
| `evidence/visual-evaluation.json` | 10 维自评、三类分开判定、限制 |
| `evidence/design-fidelity.json` + `architecture-invariance.json` + `furniture-invariance.json` | 设计保真与布局校验 |
| `evidence/reproducibility.json` | 复现步骤、通过项、失败/未验证项 |
| `evidence/final-metrics.json`, `delta-summary.json` | 亮度/裁剪指标 |
| `evidence/iterations.json` + `generated/iterations/` | 失败/修改保留 |
| `evidence/asset-provenance.json` | CC0 资产许可/URL/sha |
| `evidence/gate-results.json`, `gate-output.json` | 本轮visual review gate 状态；继承 Alpha08 门不追认 |
| `generated/compare/` | 原图 vs 最佳、同机位 control vs 最佳、6 格路线矩阵 |

**最终状态**：`SELF_REVIEW_PASS`（过程/实验/媒体证据）；相对视觉突破自评成立；**独立照片级/客户级验收未通过（NOT_ACHIEVED / 无独立评审）**；`BLOCKED_BY_EXTERNAL_DEPENDENCY`（AI图像/独立评审）；`NOT_AUTHORIZED`（付费 AI 视频/额度）。不把任何一项模糊成“全部通过”。
