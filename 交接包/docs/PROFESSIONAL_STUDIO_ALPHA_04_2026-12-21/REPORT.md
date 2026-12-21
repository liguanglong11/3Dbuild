# MAIBuild — Professional Studio Alpha 04
## 专业设计、视觉表现与双轨视频制作能力综合提升

> **Round** `3DBUILD-PROFESSIONAL-STUDIO-ALPHA-04` · 2026-12-21
> **Base main** `e58906ed743abba9eadb518fce07777c38d0392a`（含 Alpha03 L2 FAIL）
> **最终：不达标。** 设计 L2 仍未通过；新做的设计漫游自评 W2 FAIL；商业宣传片自评 P2 FAIL；跨媒介包 XM FAIL（缺专业级完整包）。本轮确有可观察的新成果（两条独立视频、v2.0标准、原创配乐+旁白、实际媒体验证），但没有用它们把旧的 L2 缺口包装成成功。

## 0. 状态标签与结果

- **`SELF_REVIEW_PASS`**：仅指研究、标准、脚本、媒体生成、自检、自审过程真实完成。**不代表设计 L2 通过。**
- **`L2 design: FAIL`**：继承 Alpha03 的不变自评（32 L2必需项：7 PASS / 10 FAIL / 11 ASSUMPTION_BASED / 5 NOT_VERIFIED；18硬门失败）。本轮未降低标准，也未用新视频/新标准重置它。
- **`W2 design walkthrough: FAIL`**：视频组 8项中 5 PASS/2 FAIL/1 ASSUMPTION；硬门 WV-04（相机穿过未建模玻璃/门洞）与 WV-08（路径为720×405→1080放大、无音轨）失败。
- **`P2 commercial promo: FAIL`**：9项中 7 PASS/1 FAIL/1 ASSUMPTION；硬门 PV-03（主要是静帧慢推，没有新的电影化3D镜头运动）与 PV-05（原创音乐存在但无专业声音设计与混音评估）失败。
- **`XM cross-media: FAIL`**：4项中 3 PASS/1 FAIL；XM-04 客户级完整包缺失（图纸/工程/cost/consents）。
- **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**：独立专业评审/测量、真实外部 LLM Agent 对照、AI增强图像路线（edit_image 缺 Google Gemini API key）；这些是真实阻塞，不是“已通过”。
- **`BLOCKED_BY_HUMAN_DECISION`**：是否接受部分成果或进入下一阶段。
- **`NOT_AUTHORIZED`**：生产部署、施工/法定申报、商业发布、付费 API/服务。

## 1. 本轮实际完成

### G1 深度研究（见 RESEARCH_ALPHA04.md）
- 进一步把 8 家机构/项目（Gensler Mosaic、Foster Apple Park、ZHA Morpheus、Heatherwick Coal Drops Yard、Neri&Hu Shanghai EDITION、SOM BBVA standards、Woods Bagot Nike Rise、Perkins&Will Starbucks Chicago）联系到“概念→空间→材料/细节→图纸/协调→媒体”的交付链。机构官网仍是自述/营销，不是独立评审；未取得内部SOP/完整BIM/video EDL。
- 新引入 [Autodesk University 2026 AI video workflows](https://www.autodesk.com/autodesk-university/de/class/From-Revit-Stills-to-Stories-AI-Video-Workflows-for-Architectural-Communication-2026) 的公开观点：AI运动适合氛围/表达性运动，对精确几何/文字/精确路径/长连续性不够可靠；设计保真优先时应以建模动画为基础。以及 [Dezeen top 10 architecture videos 2025](https://www.dezeen.com/2025/12/31/top-architecture-design-videos-2025-review-videos/) 的案例分析：建筑影片包含访谈、图纸/模型解释、实景、生成叙事等多样结构，不能只等于 Walkthrough+音乐。
- 明确区分：公开资料事实 / 从图像推断 / 本团队假设。没有把机构宣传当成独立专业评价。

### G2 Professional Studio Production Standard v2.0
文件：`PROFESSIONAL_STUDIO_PRODUCTION_STANDARD_v2.0.json`
- **继承 PDS v1.0 全部 33 个设计判据/22硬门原文，不降级。**
- 新增 **21 条**：G4-A 设计漫游 WV-01..08；G4-B 商业宣传 PV-01..09；跨媒介 XM-01..04。总 **54 criteria / 40 hard gates**。
- 新标准按组独立评估（designPDSv1 / walkthrough / promo / crossMedia），**不能用宣传片高分补偿 L2 设计硬门失败**；所有非 PASS 均不能算通过。
- 每条有唯一ID、适用范围、等级/检查方法、PASS/FAIL、证据、来源。来源是有明确标注的（video-standard 是本轮自拟提案，非外部认证标准；Autodesk/Dezeen 是方法参考）。
- 自评结果：`evidence/production-gate-output.json`。所有组 `achieved=false`。

### G3 专业视觉表现 · 工具路线实际比较
- 继承 Alpha03 Blender4.5.10 Cycles CPU 的 6 张 1400×900/32spp 渲染和 `.blend`/GLB。没有对象数量/测试数替代视觉判断。
- 新渲染 `A-dusk-dusk.png`、`A-aerial-aerial.png`（alpha03 A.blend, 1400×900 32spp, 约30/39s）：
  - **dusk** 用于宣传片部分镜头（仍属风格化可读的黄昏外观，不是photoreal）。
  - **aerial** 构图失败（屋面占满画面，看不出场地）——保留，不当作成功图；该失败直接验证“多一帧/更多采样≠更好图像”。
- **AI升级路线尝试**：调用 `edit_image`，源图为 Alpha03 A-final-interior，严格提示“只提升真实感、不改变几何/家具/构图”。工具返回 **缺 Google Gemini API key**。无任何AI生成/重绘图被用作设计渲染；已记录 `evidence/ai-image-experiment.json`。这是真实外部依赖阻塞，不是“AI路线不如3D”的结论。
- 路线结论：当前实际最保真仍是实际3D模型+Cycles + 真实相机路径；AI 可作为未来受限增强候选（需 reference-conditioned、逐镜头一致性检查、标注），不是已证明的当前优势。
- **视觉质量自评仍不如成熟工作室 photoreal**：没有HDRI扫描、没有真实布料/木纹贴图、没有真人、没有校准照明/摄影后期。设计细节/图纸/工程硬门仍未补。

### G4-A 设计漫游视频 — 实际成片
`generated/walkthrough/alpha04-design-walkthrough.mp4`
- **23.6s / 1920×1080 / 15fps / 354帧 / H.264**；由 120 帧真实 Alpha03 Blender 相机路径 + 平面图/章节卡 + 2张细节静帧重新剪辑，**不是 KenBurns**。
- 结构：Title → plan as map → 120帧连续 path（approach→threshold→bookshop aisle→reading/tea，右上角动态平面地图 marker）→ 2张 detail/alternative strategy cards → clear ending qualification。
- 重要缺陷（自评硬门失败）：
  - **WV-04**：相机在入口处穿过了 Alpha03 模型里实际连续的南侧玻璃（模型没有建出可通行门洞），而且没有门宽/净距验证。故不能称空间真实/客户可交付漫游。
  - **WV-08**：路径原帧只有720×405@4spp，后做1080p放大；无音轨、无独立字幕文件；清晰度非客户端。
  - 章节和平面地图（WV-05）只算 ASSUMPTION_BASED：图很小，面积文字难读；其它 WV-01/02/03/06/07 自评 PASS。
- **结论：W2 FAIL。** 它比Alpha03的“raw path”更有组织，但仍不是客户展示级专业设计漫游。

### G4-B 商业宣传片 — 独立创意、独立EDL、实际成片
输出：`generated/promo/alpha04-river-pavilion-promo-with-sound.mp4`
- **36.0s / 1920×1080 / 24fps / 864帧 / H.264 + AAC**；mean volume −18.8dB, max −2.7dB。
- 预制作：`promo-storyboard.json` 先写 creative brief/受众/logline/三幕叙事/13-shot list；**不是把漫游加音乐**。叙事：“A glass pavilion, held above the river → a public reading room → books, tea, trees, warm oak, quiet light → not a new building: a new way to spend time → concept only”。
- 画面：13个镜头，dusk exterior → day exterior → plan → interior → detail crop → B alternative → qualifying card → end card；2.39:1 letterbox，暖高光/青灰阴影调色，标题/结尾品牌卡；镜头来自 Alpha03 Blender 模型静帧 + Alpha04 dusk 渲染；无AI生成画面。S10明确标注是 B alternative。
- 声音：**本地 TTS 旁白**（macOS say Samantha, 11句，按句测时并逐句字幕）+ **原创合成氛围配乐**（numpy pad/bell/air，无第三方采样/无版权风险）；`promo-voice.wav`、`promo-music-original.wav`、`promo-voice-cues.json`。
- 重要缺陷：
  - **PV-03 FAIL**：尽管有完整叙事/旁白/音乐/调色/字幕，画面大多是对静帧的2D慢推/平移；没有新的“电影化3D相机镜头”（没有新的真实运动光/人/手持/镜头语言），与成熟工作室的影片尚有明显距离。因此不能称为“商业级/成熟专业工作室水准”。
  - **PV-05 ASSUMPTION_BASED**：有原创新音乐和基本混音，但无专业声音设计/混音评审、无音效层次。
  - 其他 PV01/02/04/06/07/08/09 自评 PASS（有 brief/storyboard/字幕/调色/真实性；可播放）。
- **结论：P2 FAIL。** 它是一支独立的概念品牌短片，不是“3D漫游+音乐”，但只是概念级自制，不是成熟事务所商业片。

### G5 交付体系/跨媒介真实性
- `evidence/video-approach-comparison.json`: V-A walkthrough (3D camera) vs V-B commercial film (narrative edit) vs V-C AI enhancement (BLOCKED no key) vs V-D Alpha02 three.js baseline (historical reject). 记录 quality/fidelity/continuity/effort/repeatability/failure；没有只选好的一帧。
- `evidence/media-checks.json`: ffprobe/durations/codecs/frame counts/audio volume; 两条视频均实际可解码、分别项目；不是同一个EDL。
- **版本/一致性**：两条视频都来自同一 Alpha03 A（及标注为 alternative 的B）Blender design version；没有改变空间布局/家具/材料；promo中 S10= B 已明确标注；无AI图；但 `XM-04` **FAIL**：没有完整客户级 design package（专业图纸、engineering、成本、批准/场地等）。
- **诚实限制**：视频中的“空间”来自 HABS-derived simplified concept model；**不是测量/施工/遗产审批**；这不是实拍；没有独立专业评审、没有用户接受。
- `evidence/production-gate-results.json` 和 `production-gate-output.json` 是自评，不是独立评估。

## 2. 回答本轮要求

- **设计能力实际提升？** 没有把设计L2改过。新的升级主要是视觉组：Blender Cycles不动，新渲染dusk/aerial尝试、更复杂的两条影像制作/镜头组织能力；设计对象/家具/材质体系基本沿用Alpha03。L2仍然FAIL。G2的“真正设计决策能力”没有新的可验证成果；不能称已实现。
- **距成熟工作室差距？** 仍大：真实设计深度/专业图纸/工程审核/人体工学；高保真材质/光/镜头语言；真实摄影/电影剪辑；独立评审。Alpha04 证明了我们能在已有概念上建立**两套不同目的、独立剪辑的视频**并带原创声音/叙事，但离“成熟工作室的最终交付”还远。
- **Blender仍是核心工具？** 是当前实际最保真、可编辑、可重复的3D/渲染主工具；但不是客户级视觉的充分条件，仍需更好材质/照明/模型/后期。AI增强未评测；three.js可作轻量预览，不作最终图。
- **哪些更适合AI模型/工具？** 目前可确定的是：**ideas/文本/分镜/旁白**可由LLM/本地TTS辅助；**精确几何/镜头连续性**仍适合建模动画。AI图像/视频的保真增强是未来候选，未获得凭据、未验证，不夸为当前能力。
- **设计漫游达到客户展示？** **否**（W2 FAIL；相机穿玻璃/无实测门、低清除、无音轨、不是完整专业参观设计）。
- **商业宣传片达到成熟工作室水准？** **否**（P2 FAIL；叙事/声音/编辑有，但主要2D静帧运动，缺乏电影化真实3D shot、表演/照明、专业后期；只是概念短片）。
- **AI视频破坏真实性？** 未使用AI图/视频；无法测评AI保真；记录外部依赖。已有素材保持同一模型来源，无虚构新空间。
- **已能自主完成？** 研究整理；PDS/质量门脚本；从现有模型/静帧生成结构化漫游与带旁白/音乐宣传片；字幕、调色、媒体验证、诚实质量门；Blender场景脚本。**不能**独立完成专业级设计验证、工程/审批、成熟级 visual/声画品质。
- **仍需外部工具/人工判断？** 测量/注册专业审查/图审/工程；真实摄影/配乐/配音/电影导演/调色；高级材质/HDRI/灯光仿真；客户端用户研究。
- **下一阶段最值得突破？** 第一是补齐设计L2缺口（专业图纸、清关/人体工学、工程/材料/节点/真实数据），不是加视频；第二是**真实镜头与灯光**（电影化的动态 shots、人/环境、专业声音设计与混音）；第三是受控AI辅助管线与评估；第四是独立评审/客户盲评。

## 3. 证据和文件入口

- 核心标准：`PROFESSIONAL_STUDIO_PRODUCTION_STANDARD_v2.0.json`；自评：`evidence/production-gate-output.json`、`production-gate-results.json`
- 研究：`RESEARCH_ALPHA04.md`；预制作：`promo-storyboard.json`；音频：`generated/promo-audio/`（含原始配乐/voice/cues）
- 设计漫游：`generated/walkthrough/alpha04-design-walkthrough.mp4` + `stills/`
- 商业宣传片：`generated/promo/alpha04-river-pavilion-promo-with-sound.mp4` + `stills/`
- 视觉实验：`generated/experiments/A-dusk-dusk.png`, `A-aerial-aerial.png`（失败 framing），`ai-image-experiment.json`, `video-approach-comparison.json`
- 媒体验证：`evidence/media-checks.json`；`evidence/agent-trace.jsonl`；`evidence/tests.tap`
- Alpha03 design stills/model: previous docs ref; alpha04 doesn't modify them.
- 全部 54 criteria 的标准 JSON; 最终状态：**L2 design FAIL / W2 FAIL / P2 FAIL / XM FAIL**；`SELF_REVIEW_PASS` 仅过程；`BLOCKED_BY_EXTERNAL_DEPENDENCY`（独立专业/真实外部Agent/AI image key）；`BLOCKED_BY_HUMAN_DECISION`；`NOT_AUTHORIZED`（生产/施工/付费）。

**不做假的通过。** 两条视频可播放，是真实新成果；但它们不足以反驳设计质量不合格，也不足以让 MAIBuild 成为成熟专业设计工作室。


## 4. 测试
- final full test: `node --test mbp/test/*.test.mjs` → **114/114 pass, 0 fail**, includes new `25_professional_studio_alpha04.test.mjs` which checks the v2 gate, all four FAIL group results, both media files, storyboard, original audio existence, blocked AI evidence. Test count is only artifact sanity, not quality proof.
