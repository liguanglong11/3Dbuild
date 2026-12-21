# MAIBuild Alpha 11 · External Visual Intelligence & Photorealism

**Round:** `3DBUILD-EXTERNAL-VISUAL-INTELLIGENCE-ALPHA-11` · 2026-12-21  
**Fixed project:** KILN & CO · **Baselines kept:** Alpha 09 D′ + Alpha 10 F′  
**Base:** `dc7dcc038fe29f87e775842a49ee745eee35e17c`  
**入口:** [`media.html`](media.html) · [`ALPHA11_REPORT.md`](ALPHA11_REPORT.md) · [`VISUAL_INTELLIGENCE_LAYER.md`](VISUAL_INTELLIGENCE_LAYER.md)

## 一句话结论

**本轮真正安装了外部渲染器并运行，也真正运行了一个本地 AI 超分模型；两者都还不是客户级照片的答案。** BlendLuxCore 2.10.2 (LuxCore 2.10.1) 跑出 4 视图，但在该场景上**更差**：Cycles 材质节点转换不完整、32spp OIDN 仍明显颗粒、studio 曝光严重失配。FSRCNN ×4 本地 AI 超分把 F′ 提到 5600×3600/2800×1800，**只有轻微清晰度提升**（SSIM .961–.971），不改变物理光照，不构成照片级突破。云 AI edit/image-to-image/inpainting **仍被缺 Google Gemini key 阻塞**，没有输出，未付费。**Alpha11 最佳 = F′ + FSRCNN**，仍属高端 CG。设计结构继承保真；LuxCore 的**视觉材质等价失败**单独记录。

![Alpha09 D′ | Alpha10 F′ | Alpha11 best](generated/compare/all-views-three-way.jpg)

## 实际执行的实验

| 路线 | 实际工具 | 状态 | 视觉结论 |
|---|---|---|---|
| **X1 外部渲染** | BlendLuxCore 2.10.2 / LuxCore 2.10.1；Cycles node reader；CPU PATH 32spp；OIDN | **EXECUTED, FAILED TO BEAT CYCLES** | 初始材质 fallback（clay）→启用 use_cycles_nodes 修复；仍有 284 Noise +120 Separate Color 节点不支持；32spp 颗粒明显；studio 曝光失调。四视图保留。 |
| **A1 AI 超分** | FSRCNN ×4（Saafke, Apache-2.0）/ OpenCV 4.10 DNN SuperRes | **EXECUTED, MINOR GAIN** | 1.1–1.9s/视图；4× 到 5600×3600；SSIM .961–.971；边缘更清楚，但无新 GI/材质；整体不是客户级。 |
| **A2 AI 超分候选** | Real-ESRGAN ncnn Vulkan x4plus | **BLOCKED weights** | 便携二进制已取，33.4MB 权重反复下载失败（约 3.3MB 即停）；未运行，不评价。 |
| **A3 云 AI 编辑** | `edit_image`（固定 F′ hero 参考） | **BLOCKED_BY_EXTERNAL_DEPENDENCY** | 实际返回缺 Google Gemini API key；无图、无付费；img2img/inpaint/depth 参考控制未执行。 |
| **H2 混合** | LuxCore → FSRCNN | **EXECUTED, FAILED TO RESCUE** | AI 放大不能修复 LuxCore 的材质/噪点/曝光问题；保留失败样本。 |
| **其他渲染器** | Unreal / D5 / Twinmotion / V-Ray / Corona | **DOCUMENTED ONLY**（未安装/未运行） | 无账号/EULA/ licence/GPU 投入；不列入实测优势。 |

## 媒体与入口

- **三路并排（4 视图）:** [all-views-three-way.jpg](generated/compare/all-views-three-way.jpg) · [hero](generated/compare/hero-three-way-Dprime-Fprime-Alpha11best.jpg)
- **外部渲染同视角对照:** [all-views-cycles-vs-luxcore.jpg](generated/compare/all-views-cycles-vs-luxcore.jpg) · [hero](generated/compare/hero-cyclvs-luxcore.jpg)
- **AI 前后:** [fsrcnn-before-after-hero.jpg](generated/compare/fsrcnn-before-after-hero.jpg) · [detail crop](generated/compare/fsrcnn-detail-crop.jpg)
- **Alpha11 最佳四视图（2800×1800）:** [hero](generated/ai_esrgan/Alpha11_best-hero.png) · [studio](generated/ai_esrgan/Alpha11_best-studio.png) · [gallery](generated/ai_esrgan/Alpha11_best-gallery.png) · [tea](generated/ai_esrgan/Alpha11_best-tea.png)
- **外部 LuxCore 四视图:** [hero](generated/external_lux/luxcore-hero.png) · [studio](generated/external_lux/luxcore-studio.png) · [gallery](generated/external_lux/luxcore-gallery.png) · [tea](generated/external_lux/luxcore-tea.png)
- **失败/迭代:** `generated/iterations/luxcore_*`（clay fallback、缺节点、曝光失败、studio 暗图）
- **混合:** [H2 LuxCore→FSRCNN 预览](generated/hybrid/H2_luxcore_hero_fsrcnn_preview.png) · H1 是 F′→FSRCNN，见 best 系列
- **动态测试:** 本轮**未新做**动态样片（静态工具实验为主）。上轮 Alpha10 的 3.833s rig walk 仅供历史参考，**不计入 Alpha11 结果**。

## 状态（必须分开）

- **SELF_REVIEW_PASS**：实验/证据/脚本/媒体自审（不代表客户级）。
- **HARNESS_REPORTED**：Workbench 固定 commit 发布后记录（见 round record）。
- **视觉质量**：**未达客户级/成熟商业工作室级别**。Alpha11 最佳较 Alpha10 F′ 仅轻微清晰度提升；仍高端 CG；无独立评审。
- **设计保真**：继承 **45/45** 建筑哈希、**69/69** 家具锚点、4 固定相机；FSRCNN 结构大致保留（SSIM .961–.971），但非全量证明；**LuxCore 视觉材质等价 FAIL**（源几何没动，材质表现变了）。
- **AI 路线**：FSRCNN 本地 CNN 超分**已执行**；云编辑/直接生成/inpainting/reference control **阻塞**；Real-ESRGAN **下载阻塞**。不把 AI 说成全面失败或全面成功。
- **工具路线**：LuxCore 实际测试；FSRCNN 实际测试；其余仅资料研究。Photoshop 目录无完整 app。无 paid API。
- **产品化**：只有原型脚本、证据 schema 与架构建议；**未合并生产、不部署、不改 core**。

## 证据

- [`evidence/evaluation.json`](evidence/evaluation.json) — 12 维自评与 8 个产品问题回答
- [`evidence/design-fidelity.json`](evidence/design-fidelity.json) · [`evidence/ai-structure-metrics.json`](evidence/ai-structure-metrics.json)
- [`evidence/external-luxcore.json`](evidence/external-luxcore.json) · [`evidence/ai-route.json`](evidence/ai-route.json) · [`evidence/ai-blocked.json`](evidence/ai-blocked.json)
- [`evidence/tools-availability.json`](evidence/tools-availability.json) · [`evidence/tool-research-matrix.json`](evidence/tool-research-matrix.json)
- [`evidence/experiment-jobs.json`](evidence/experiment-jobs.json) · [`evidence/asset-licenses.json`](evidence/asset-licenses.json)
- [`VISUAL_INTELLIGENCE_LAYER.md`](VISUAL_INTELLIGENCE_LAYER.md) — adapter contract、设计闸门、重试、资产登记、多视角、优先级
- [`evidence/final-metrics.json`](evidence/final-metrics.json) · [`evidence/file-hashes.json`](evidence/file-hashes.json)

**Synthetic research project · no real client data · not construction/legal/compliance/procurement advice · not independently reviewed.**
