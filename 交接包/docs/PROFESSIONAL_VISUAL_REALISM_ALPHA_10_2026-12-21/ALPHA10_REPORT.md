# MAIBuild Alpha 10 · Professional Visual Realism & Authenticity

**Round:** `3DBUILD-PROFESSIONAL-VISUAL-REALISM-ALPHA-10` · 2026-12-21  
**Fixed project:** KILN & CO · **Baseline:** Alpha 09 D′  
**Base commit:** `b88b1971ec8325dd87656a928c476f77c450caa3`  
**Worktree:** `.agents/worktrees/professional-visual-realism-alpha-10`

## 1. 结论先行

**实际做了六条路线，但没有一条把画面推到客户级真实摄影。** 最佳静态结果是 **F′（无人物环境强化 + 摄影 finish）**：它比 Alpha09 D′ 多了釉色测试板、货架标签、水果、浅景深等真实细节，仍是高质量 CG，提升是**渐进**而非突破。人物方面：**A** 扫描人体的皮肤/面部纹理最接近真实，但静态 A-pose 与近景 uncanny；**B** 摄影 cutout 的远景/中景轮廓最自然，却只有 2D、光色靠手工、靠近即露馅，且无模特 release；**C** 有真实 Walk_Loop 与骨架，能看基本步态，但角色明显游戏风格化，且 UAL2 idle 动作重定向失败。**D AI 人物生成实际调用失败：缺 Google Gemini API key，无任何 AI 图，不评价 AI 优劣。** E 只能做**非 AI 部分混合**，不是 AI 成果。没有付费 API / 视频调用。

**状态区分**：`SELF_REVIEW_PASS`（仅实验/证据/脚本）；`HARNESS_REPORTED`（见 Workbench 发布）；**专业视觉质量=未达客户级**；**人物真实感=远/中景部分可用、近景未过**；**设计保真=PASS_WITH_NOTES**；**动态=仅短预览，未达专业漫游/宣传片**；**AI=BLOCKED_BY_EXTERNAL_DEPENDENCY**；未解决问题逐项见 §7 与 `evidence/evaluation.json`。

## 2. 实际基线检查（不是只读报告）

已直接读取：Alpha09 D′ 4 张 1400×900 图、四视图对照、六路线矩阵、10 张失败迭代图、Alpha10 继承的 Route B 场景（`route_b_base.blend`）和 design data；Alpha08 实际审计见 Alpha09。Alpha09 D′ 自评为“强概念可视化、仍高端 CG”，本轮沿用其 4 个冻结机位与 69 项设计家具锚点，不新设计。

- 基线副本：`generated/baseline_alpha09_dprime/d-{hero,studio,gallery,tea}.png`，只读。
- 参考机位：hero (9.6,0.6,1.55→16.5,4.2,1.25,22mm)、studio (1.0,5.6,1.55→6.5,9.5,1.1,22mm)、gallery (19.2,1.7,1.55→13.5,3.1,1.2,24mm)、tea (6.05,1.7,1.55→1.9,3.3,1.30,24mm)。
- 工作前检查：当前可用子模型仅 `deepseek-account/deepseek-flash (DeepSeek-V4.1-Flash)`；Blender 4.5.10 LTS / Cycles CPU / Apple M1 可用；图像提供方为空、canvas 未连接 → 实际 `edit_image` 失败；Renderpeople 免费下载被 Turnstile 验证挡住，**没有绕过**，改用开放的 Ten24 / xoio / Quaternius / Poly Haven。
- 未使用昂贵模型、未用付费 API、未用付费视频。

## 3. 六条路线的实际结果

**总览：** `generated/compare/six-routes-hero-overview.jpg`（D 为明确 BLOCKED 状态卡，不是虚构影像）。

### A · 专业扫描人物资产（Ten24）
- 资产：Ten24 free full-body scan 100k OBJ + 8k texture（本地 2k）——free commercial use with credit；无独立签字 model release 核验。
- 方法：导入、平滑法线、身高归一到 1.78m、放在展廊中轴（13.35,2.48）；远=hero 22mm，中=辅助 38mm，近=辅助 60mm；1200×768/32spp。v1 发现近景 faceted、mid 切头、人物偏暗；v2 smooth shading + 22W 暖补光 + 相机修正。
- 结果：远/中景比例可信，皮肤/眼睛/头发有真实扫描细节；近景 modlens 称 high-fidelity digital human，但“uncanny face、rigid fingers、轻微 faceting”；全身是僵硬 A-pose，与 Alpha09 灯光只部分融合。**不能作客户级人物，更不能当动态人物。**
- 文件：`generated/route_a/A_scan_far_hero.png`、`A_scan_mid.png`、`A_scan_near.png`；失败 `generated/iterations/A_scan_near_v1_failed.png`。

### B · 真实摄影人物合成（xoio）
- 资产：xoio 19 free cutout people，选 09 Walking guy（RGBA，2011 Nikon D80）；许可声明允许个人/商业使用，但明确**人物拍摄时未经本人知情/明确同意**、无 model release，原始文件不得再分发。**商用需法律确认。**
- 方法：在 D′ hero 上做 2D 合成；按固定 hero 透视投到 (13.5,2.4)/(12.8,2.0)/(11.3,1.2)，人物高 351/431/831px；v2 做暖色/降对比/降饱和 + 接触阴影与宽软阴影；v1 原始无阴影保存。
- 结果：远/中景有自然行走剪影，尺度/落地阴影在 1400px 下大体成立；近景分辨率/裁切/光照不一致明显，且仍是“平面贴片”。姿势/服装偏冬季户外，合成未做物理重光。
- 文件：`generated/route_b/B_photo_far_hero.png`、`B_photo_mid.png`、`B_photo_near.png`、`B_photo_face_crop_zoom.jpg`；失败 `generated/iterations/B_photo_far_v1_raw.png`。

### C · 成熟绑定人物 + 动作库（Quaternius）
- 资产：Quaternius 65-bone pedestrian female（1.66m，7.5k verts，Walk_Loop，CC0）+ UAL2 Standard（41 actions，CC0）；男性 GLB 保留未渲。
- 已做：导入、摆位、循环步态；远/中/近 3 张 1200×768/24spp；16 个采样帧的 Walk_Loop 800×450/6spp，与 1.2s 标题卡合成 3.833s H.264（无音频）。`Idle_No_Loop` 尝试赋给行人骨架（含 action_slot），**姿态没有改变，仍是走路——重定向失败**。
- 结果：modlens 认为 5 帧 contact sheet 的 contact/passing/opposite contact 阶段可信、有对侧摆臂与膝弯；但角色明显 stylized，衣服下摆锯齿；未做定量 foot-slide/穿插/碰撞/家具交互测试；未验证坐姿、陶艺、售卖、茶吧动作。
- 文件：`generated/route_c/C_rig_{far_hero,mid,near}.png`，`generated/video/alpha10-rig-walk-preview.mp4`、`walk-loop-contact-sheet.jpg`；失败 `generated/iterations/C_rig_near_v1_failed.png`、`C_idle_retarget_attempt_failed.png`。

### D · AI 人物生成与局部重绘
- 实际调用 `edit_image`：输入 D′ hero，prompt 要求“插入自然站立的真实成年人，所有墙/开口/家具/相机/灯光不变”。
- **返回错误**：`edit_image requires the Google Gemini API key; configure it in Settings > Plugins > Image generation.` 无图输出、无付费调用、无 canvas。
- 结论：`BLOCKED_BY_EXTERNAL_DEPENDENCY`；不能判断 AI 是否优于扫描/摄影；本文不把 D 计入质量成果。详见 `evidence/ai-blocked.json`。

### E · CG + AI + 真实内容混合
- AI 腿不可用；实际执行的是**非 AI 部分混合**：A 扫描人物 hero 渲染 + Alpha09 同一确定性 photo finish。输出 `generated/route_e/E_hybrid_scan_post_hero.png`。
- 结果：人物视觉稍融入，但 A 的姿势/uncanny 未解决；**不是 AI 混合成功**，不能用于证明 AI 增益。如果以后有经授权图像 provider，建议只在严格 mask 下做局部重绘并逐视图比对。

### F / F′ · 不依赖人物的环境真实感
- 在 Alpha09 Route B 场景上增加：工作室墙上 15 块釉色测试瓷砖、36 张货架小标签、展廊木碗里 3 个苹果、茶吧 2 个梨 + 1 个 lychee（Poly Haven CC0 1k glTF）；DoF f/6.3→f/4.5；恢复 D′ 的灯光功率（之前试过更暗的 fill，tea 左墙太暗，作为迭代保留）。渲染 4 个冻结机位 1400×900/64spp（99.2–103.9s/张）；F′ 再套同一确定性 finish。F 的原始和 F′ 都保留。
- 结果：modlens 说 glaze tiles / shelf labels 已可见，studio 更可信；茶吧水果合理但略光；hero 仍读作 CG，玻璃外天空盒偏平，左墙暗，小标签不可读。**F′ 是最连贯的无人物静态结果，但提升幅度小，未达到成熟商业摄影。**

## 4. 十维自评（模型自评、不是独立专业评审）

0–10；5=可用概念，7=专业视觉传达，9=可信照片级/需独立评审。**不是质量门；没有用平均分代替观察。**

| 路线 | 材质 | 人物 | 光/影 | 尺度 | 商品/陈列 | 生活运营 | 摄影 | 照片级 | 设计保真 | 多视角/动态 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Alpha09 D′ | 7.2 | n/a | 7.0 | 8.0 | 7.5 | 7.0 | 7.2 | 5.8 | 8.5 | 8.5 |
| A 扫描 | 7.2 | 5.0 | 6.6 | 8.0 | 7.5 | 5.8 | 6.6 | 5.3 | 8.5 | 7.3 |
| B 照片 | 7.2 | 6.0 | 5.8 | 7.8 | 7.5 | 6.3 | 6.6 | 5.9 | 8.3 | 6.8 |
| C 绑定 | 7.2 | 3.0 | 6.8 | 7.8 | 7.4 | 4.2 | 6.2 | 4.0 | 8.5 | 4.5 |
| E 非AI混合 | 7.3 | 5.2 | 6.8 | 8.0 | 7.5 | 5.9 | 6.8 | 5.5 | 8.5 | 7.3 |
| F′ 无人物 | **7.5** | n/a | **7.2** | 8.0 | **8.0** | 7.4 | 7.2 | **6.0** | 8.5 | 8.5 |

**人物近距离分项：** A far 5.0 / mid 5.2 / near 5.5；B far 6.2 / mid 5.8 / near 4.8；C far 3.2 / mid 3.0 / near 2.5。D 无数据。尺度感基于项目比例、家具与脚底接触；“平均”不能抵消某距离的失败。

具体依据：A近景“high-fidelity digital human但uncanny、rigid fingers、轻微faceted”；B远“natural walking, plausible”，near“photographic insertion/soft”；C“clearly game/stylized, jagged hem”；F′“high-quality archviz but still CG；瓷砖/标签可见，fruit slightly glossy，左墙偏暗”。完整证据 `evidence/evaluation.json`。

## 5. 设计保真

继承 Alpha09 的源场景检查：**45/45 architecture mesh bounds+hash identical，69/69 家具锚点通过（最大 0.01m）**；当前工作基于经校验的 Alpha09 Route B scene副本。A/C 仅加临时人物测试对象与辅助机位（不替代 4 个固定机位）；B 是 D′ hero 的 2D 合成；F 只加墙砖、货架标签、水果，DoF/灯光回归 D′ 数值。**无墙、门窗、柱、家具锚点移动**；非建筑或家具的展示/软装细节调整限于表面与既有碗/台面。模型未写施工/消防/无障碍/成本/采购合规声明。详见 `evidence/design-fidelity.json` 及继承的 `inherited_{architecture,furniture}-invariance.json`。仍无独立设计审查；Alpha09 的盲审提醒“仅凭像素不能证明布局保真”。

## 6. 技术复现 / 成本 / 许可

- **环境**：Blender 4.5.10 LTS、Cycles CPU、Apple M1、Python3.9/Pillow/numpy、ffmpeg；无 GPU、无付费 API。
- **耗时**：F 四张 1400×900/64spp 共 402.9s（99.2/103.9/100.1/99.7s）；A 三张 1200×768/32spp（未逐张计时，约 1–2 分钟）；C 三张 1200×768/24spp 约 1–2 分钟，16 帧 walk 800×450/6spp 约 1–2 分钟；B/E Pillow 数秒。**这些是本地 CPU 时间，不是云费用。**
- **可复现**：脚本、输入资产 URL/license、每个输出 sha 见 `evidence/image-index.json`、`file-hashes.json`、`routes.json`、`asset-licenses.json`。重资产 55MB（Alpha09 CC0）+ 人物/动作源素材约 25MB 在 ignored `assets/`，不写进 git；复现需要按来源下载（Ten24 对 1.97GB zip 做 Range 取 100k OBJ+8k colour、xoio 下载 212MB zip、Quaternius pedestrian/UAL2、Poly Haven food）。无二次同 seed 全尺寸复验。
- **许可/复用难点**：Ten24 免费商用但要 credit、没有单独 release；xoio 免费商用但**无人物同意**、raw 文件不能再分发；Quaternius CC0 最干净但造型低模；Poly Haven CC0 最安全。若客户级商用，至少需要来源可追溯的 model release/授权、指定服装与姿态、避免公共图库人物被暗示为真实顾客/员工。
- **源素材未入 git**；交付图片属于合成测试结果。生成/渲染脚本保留在 `mbp/examples/professional-visual-realism-alpha-10/`。

## 7. 未解决问题（逐项）

1. **人物近景未过**：A 的扫描面部、手、僵硬姿势仍有 uncanny；B 只有低分辨率平面；C 明显 stylization；D 无数据。
2. **光照匹配**：A 外部扫描光比/对比与内部暖光不完全一致；B cutout 无物理重光与真实遮挡/投影；C 角色与地面接触未物理求解。
3. **动作库/重定向**：UAL2 41 动作导入成功，但 Idle_No_Loop 赋给 pedestrian 后姿态仍是走路；没有可用的坐姿、陶艺、销售、茶吧动作验证。动态无定量 foot-slide/collision/穿插检查。
4. **AI**：Google Gemini key 缺失 → D/ E 的 AI 腿 blocked。需要明确授权和 provider 后才有资格做 API/付费实验；当前不能评价 AI 是否优于扫描/摄影。
5. **多视角一致性**：A/B/C 人物仅 hero 环境内一人；没有 4 个固定视角同一人物一致性的通过结果。C 只有 16 帧循环。
6. **场景真实感**：F′ 仍 CG、没有人物/真实运营、微瑕疵与污染不足；玻璃外环境偏平；标签小字不可读。
7. **独立评审/合规成本采购**：没有独立评审；没有 site/structural/fire/accessibility/cost/procurement 验证；没有真实客户数据。
8. **Alpha08 技术复现异常**（继承自 Alpha09）：delivered hero 对比其 saved blend 重渲 MAE 26.56/255；本轮不改旧文件，仍作为未解决复现问题记录（见 Alpha09 evidence/reproducibility.json）。

## 8. 产品问题回答（结论，不是泛泛而谈）

1. **静态商业空间效果图哪条最好？** 本次最佳是 **F′ 无人物环境**（4 个固定机位）；它仍 CG、不是客户级。有人物需求的静态图中，B 的远/中景剪影最自然，A 的 3D 质感更一致但姿势僵硬；近景无通过者。
2. **近/中/远景各用什么？** 远：**B 摄影 cutout**（自然、快、2D）或 A 扫描（需 3D 视差时）；中：**B**（还需更好光色/阴影）或 A（先换自然姿势/补光）；近：**全部未过**，需专业扫描+自然绑定姿势或匹配镜头的实拍，不应硬用当前三路线。
3. **动态漫游人物？** 现阶段只能用 **C 的 CC0 rig+Walk_Loop** 做 previs；不能作商业漫游。生产级需专业动画扫描/ mocap 资产、可靠重定向、脚底接触/碰撞检查；A 静态扫描和 B 平面不能动。
4. **AI 人物生成是否真的优于扫描/摄影？** **无法回答**：D 无 API，无任何 AI 输出。没有证据就不能排序。需要授权 provider 后，在固定视角做同条件盲测。
5. **何时完全不用人物？** 空间/材质/产品/展陈是主角且人物会引入 uncanny 或 model-release 风险时——本轮 **F′** 证明无人物的商业空间视觉仍可成立，但还达不到成熟摄影；重点应继续放在材质/自然光/真实运营细节。
6. **MAIBuild 自己应掌握？** 设计/几何/布局冻结，镜头与陈设规则，资产 registry/许可核验，合成/阴影/色调流水线，设计保真和 QA、证据打包。
7. **交给外部专业工具？** 有 release 的扫描/摄影素材、专业 rig/mocap/动作库、AI 生成/inpainting（如获授权）、最终专业 retouch 与独立评审。
8. **能否形成可复用系统？** 能，但当前是“路线矩阵原型”而非生产服务。按 **资产等级 + 许可/release 状态 + 距离适用性 + 光照/投影方式 + 独立评审状态** 做 registry 即可复用/替换。

**建议的 MAIBuild 视觉生产组合**：
- **空间/材质/产品主视觉（默认）**：F′ 路线——固定 4 机位 + 真实 PBR/资产 + 微细节 + 摄影 finish；**不硬加人**。
- **需真人远景/中景**：B 路线（取得授权 + release 的实拍 cutout，按相机投影 + 手动画阴影/光色），不作为多视角 3D 人物。
- **需 3D 人物/视差/多角度但静态**：A 路线，但先解决自然姿势、真实材质、光照匹配和 release；当前只适合 far/mid 概念测试。
- **动态/交互**：C 路线仅 previs；投入专业动画扫描 + mocap/retarget + 接触/碰撞验证后再进生产。D AI 路线只在获准 provider 后作为备选，不预设立场。
- **独立评审**：任何客户级声明之前必须有外部 art director/摄影指导/必要法务。 

## 9. 下一步（条件化）

1. 先获得有 release 的商业人物资产或自拍有授权素材；不要公开分发 xoio 原始文件。
2. 对 F′ 继续做真实使用痕迹/物质微细节/局部照明；加入真实摄影师校准或独立评审，不要把 CG 称照片。
3. 修 UAL2 重定向与坐姿/拉坯/茶吧动作；加脚底接触、碰撞、镜头运动稳定性；完成 ~4s 有代表性的镜头样片（非完整 walkthrough/promo）。
4. 若 Human 批准并配置图像 provider，再授权一次低额度 D/E-AI 对比；严格设计保真（mask + 结构 diff），仍保留 D 失败记录。
5. 技术：对 F′ 做第二次同 seed 全尺寸重复；将来源/许可/release 字段并入资产 registry；独立评审后再立客户级质量门。

## 10. 证据索引

`README.md`、`media.html`、`evidence/{routes,evaluation,design-fidelity,asset-licenses,ai-blocked,environment,motion,image-index,final-metrics,render-timings,file-hashes,benchmark_frozen,design,inherited_architecture-invariance,inherited_furniture-invariance}.json`；图片在 `generated/route_{a,b,c,e,f}/`、`generated/baseline_alpha09_dprime/`、`generated/compare/`、`generated/iterations/`、`generated/video/`。原始 Alpha08/Alpha09 媒体未覆盖；主仓 470 dirty 与 Vena JSON 不动。
