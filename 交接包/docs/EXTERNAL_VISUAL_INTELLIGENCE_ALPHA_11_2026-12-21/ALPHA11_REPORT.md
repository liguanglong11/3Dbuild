# MAIBuild Alpha 11 · External Visual Intelligence & Photorealism

**Round:** `3DBUILD-EXTERNAL-VISUAL-INTELLIGENCE-ALPHA-11` · 2026-12-21  
**Baselines:** Alpha09 D′ (4 views), Alpha10 F′ (4 views)  
**Base commit:** `dc7dcc038fe29f87e775842a49ee745eee35e17c`  
**Worktree:** `.agents/worktrees/external-visual-intelligence-alpha-11`

## 1. 直接结论

**真实安装了外部渲染器，也真实运行了本地 AI 超分。没有实现客户级摄影。**

- **BlendLuxCore 2.10.2 / LuxCore 2.10.1** 成功安装并跑了 4 个固定视角。第一轮因 Cycles 节点材质缺少 `use_cycles_nodes` 标志而退回 clay；修复后 284 条 Noise Texture + 120 条 Separate Color 节点不支持，32spp+OIDN 仍明显颗粒，studio 在统一曝光下亮度只有基线的约 1/7，补偿曝光后又高光溢出。**该场景不优于 Cycles，不推荐当前直接换用。**
- **FSRCNN ×4（本地 CNN 超分，OpenCV 4.10）** 实际处理 F′ 四个视角，从 1400×900 → 5600×3600，另存 2800×1800。只有轻微边缘/细节清晰度提升；SSIM .961–.971，不是物理光照/材质/摄影级真实感的质变。**Alpha11 最佳 = F′ + FSRCNN**，仍高端 CG。
- **云 AI 编辑实际调用 `edit_image` 再失败**：`edit_image requires the Google Gemini API key`。无输出、无付费；img2img / inpainting / depth-normal reference control **未执行**。
- **Real-ESRGAN** 便携二进制已下载但 33.4MB 权重多次下载失败（约 3.3MB），**未运行**，不计结果。
- Unreal / D5 / Twinmotion / V-Ray / Corona **未安装未运行**，仅资料研究；Photoshop 目录没有可执行 app。
- **没有新动态样片**；Alpha10 的 3.833s walk preview 只供历史参考，不算 Alpha11 成果。
- 只做隔离 worktree / 实验代码；**未合并生产、未部署、未付费、未清 470 dirty、未改 Vena JSON / 原始文件。**

## 2. 固定条件与继承基线

四个固定相机仍是 Alpha09/10 的 hero（入口展廊）/ studio（制陶区）/ gallery（展廊）/ tea（茶吧）。D′ 与 F′ 四视图逐字节复制为只读 baseline；Alpha10 的 69 项锚点、45 建筑哈希、4 固定相机、原设计证据继承（`evidence/inherited_*`）。外部渲染和 AI 只作用在 `route_f_base.blend` 的**独立副本**或已冻结 F′ PNG 上；没有重新设计、没有移动墙/柱/门窗/家具/相机，也没有覆盖原始 Blender/GLB/图/视频。

完整场景/代码路径：工作目录 `mbp/examples/external-visual-intelligence-alpha-11/`；重资产在 ignored `assets/`、`renders/`。可复现脚本：`render_luxcore.py`、`make_alpha11_comparisons.py`；FSRCNN/评测脚本在报告与证据中有命令记录。

## 3. 外部专业渲染工具：实际测试与资料研究分开

### 3.1 实际测试：LuxCore（BlendLuxCore 2.10.2）

- 来源：<https://luxcorerender.org/download/> / <https://github.com/LuxCoreRender/BlendLuxCore/releases/tag/v2.10.2>；通过 Blender 4.5 扩展安装，自动拉取 `pyluxcore 2.10.1` arm64 wheel。BlendLuxCore manifest 为 SPDX:GPL-3.0-or-later；LuxCore 核心在其发布说明中被列为 Apache-2.0（第三方声明，非法务意见）。
- 实际调用：打开 Alpha10 F 场景副本，设置 `render.engine='LUXCORE'`，PATH/CPU/SOBOL，32 spp，OIDN，AgX；1400×900；不保存 blend。四视图各耗时 39.2 / 47.5 / 39.7 / 43.7s（首次曝光0.4）；studio 二次 48.4s。
- **迭代 1**：不改材质 → `WARNING: Material "concrete": Missing node tree`，材质全部 clay。**修正**：遍历材质设 `material.luxcore.use_cycles_nodes=True`。
- **迭代 2**：修复 clay；仍 284 × Noise Texture + 120 × Separate Color 不支持警告。**迭代 3**：exposure1.0 → 平均亮度 .533（F′ .416），颗粒仍重。
- **迭代 4**：exposure0.4 四视图；hero .476 / gallery .471 / tea .419 的平均亮度接近但明显噪；**studio .063**（几乎黑）。
- **迭代 5**：studio 曝光 2.0→.109、4.0→.207、5.6→.365 且 clipped fraction .044 vs F′ .0067，窗/顶高光过曝。仍未追平。
- 视觉判断（modlens 对 4-view 对照）：LuxCore 栏“extreme noise/grain, rough concrete-like textures on all surfaces, blown-out window/ceiling highlights”，明显差于 Cycles F′。几何形状/物品仍可见；**未观察到移动的设计对象**，但材质外观不等价。
- **判定**：实际测试过，不是“没装所以未测”；**没有明显优势，当前不推荐**。进一步调曝光不是优先项，根因是节点/材质转换与高质量采样兼容。

### 3.2 仅资料研究，未安装未运行

| 工具 | 当前资料判断 | 许可/通行门槛 | 本轮状态 |
|---|---|---|---|
| Unreal Engine | 强实时/电影级；需要大型 GPU 流程与 USD/material 导入验证 | Epic account / EULA；条款可能按用途和收入变化 | DOCUMENTED ONLY |
| D5 Render | 专业建筑可视化；官方系统要求（Windows/macOS、光线追踪硬件） | 专有 EULA、账户；未授权 | DOCUMENTED ONLY |
| Twinmotion | 易用实时；官方 2026 许可资料：年收入<$1M 免费，>$1M $445/座位/年（查到日期 2026-12-21） | Epic account、资格/许可未确认 | DOCUMENTED ONLY |
| V-Ray for Blender | 商业 path tracer，生态成熟 | Chaos 订阅；没有可用 licence | DOCUMENTED ONLY |
| Corona Renderer | 建筑静帧口碑好 | 订阅；Blender 支持与本机可用性未验证 | DOCUMENTED ONLY |
| Photoshop CC 2018 | 本机只有文件夹、无 app/exe；AppleScript 失败 | 不适用 | 探测失败，不能当工具 |
| Python/Pillow/ffmpeg | 本地后处理仍在；无付费 | 开源 | 仅辅助，不是外部渲染器 |

**不能把资料研究当实测优势。** 下一轮若投入这些工具，先验证 licence/账号/GPU 与导入保真，不做“工具知名度”排行。

## 4. AI 图像增强 / 参考控制

### 4.1 实际执行：FSRCNN ×4

- 模型：Saafke/FSRCNN_Tensorflow 的 `FSRCNN_x4.pb`（41,661B，Apache-2.0），OpenCV contrib 4.10.0.84 `dnn_superres`；不是 diffusion，不是生成式补全，也不接收 depth/normal。
- 输入：Alpha10 F′ 的 4 个 1400×900 视图（未修改）；输出 5600×3600，交付 2800×1800。时间 1.6 / 1.9 / 1.1 / 1.1s。
- 执行迭代：OpenCV 5.1.0 无法读 TensorFlow .pb（`model_proto.has_graph()` assertion）→ 安装 4.10.0.84 后成功。此为真实失败→修正。
- 结构度量（FSRCNN输出双线性缩回 1400×900 vs F′）：MAE 1.76–2.02/255，PSNR 37.87–38.56dB，灰度 SSIM .9608–.9706；Canny 60/160 1px precision .971–.979、recall .742–.887。→ 大致保留构图/主要边缘，但不是“每个物件完全不变”的正式证明。
- 观察：全图对比仅“略清晰”；局部边缘更顺更锐；无明显新物件。视觉桥有一次把三画面结果称作“client-grade”，本报告**拒绝**该过度判断：它没有新物理照明/材质生成、仍 CG、无独立评审。
- **判定**：已执行；有价值的是**作为低风险交付分辨率和边缘步骤**，不是摄影级突破。

### 4.2 阻塞或未执行

- **云 edit_image**：实际调用，返回 `edit_image requires the Google Gemini API key; configure it in Settings > Plugins > Image generation.`；无图、无 paid call。**图像到图像、局部重绘、材质/光照、人物/商品融合、depth/normal/material reference control 全部未执行**。具体所需用户操作：在设置 > Plugins > Image generation 配置授权 provider（或批准其他付费/本地大模型）；不得索取密钥写项目文件。
- **Real-ESRGAN x4plus**：二进制 MIT 已取，权重 33.4MB 从 GitHub 多次 timeout，约 3.3MB 停止；**未运行**，不能说它效果差。
- 未进行任何“直接 AI 生成 vs 3D 参考控制”的实测比较；下一轮需授权 provider。注意：FSRCNN 只吃 RGB，不能称为参考控制。

## 5. CG + 外部工具混合

- **H1**：Cycles F′ → FSRCNN×4 → 2800 显示图（即 Alpha11 最佳）。是“CG + 本地 AI 后期”，不是生成式重绘；提升限于清晰度。
- **H2**：LuxCore hero → FSRCNN×4 → 1400 preview：**失败**。AI 没有修复颗粒/材质/曝光；反而只放大已有问题。输出 `generated/hybrid/H2_luxcore_hero_fsrcnn_preview.png`。
- **没有** AI云重绘 / ControlNet / 外部渲染器二次材质混合可用；不能声称完成完整 CG+AI 混合生产。
- 资产侧：沿用 Alpha10 Poly Haven CC0 / Quaternius CC0 等素材；**本轮没有新导入设计家具/商品**，也不重测人物。沿用许可前置：Ten24 需 credit，xoio 无 model release 且 raw 不可再分发（未出现在 Alpha11 输出中）。新模型/引擎许可见 `evidence/asset-licenses.json`。

## 6. 评价（自评，不是独立评审）

0–10；7≈专业视觉传达，9≈独立验证客户级。**设计保真与视觉质量独立**；LuxCore 结构不变但视觉材质等价失败。完整 12 维在 `evidence/evaluation.json`。

| 状态 | 材质 | 光/影 | 摄影 | 尺度 | 商品 | 生活 | 人物 | 照片级 | 设计保真 | 多视一致 | 自动化 | 可复现 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Alpha09 D′ | 7.2 | 7.0 | 7.2 | 8.0 | 7.5 | 7.0 | n/a | 5.8 | 8.5 | 8.5 | 6.0 | 7.0 |
| Alpha10 F′ | 7.5 | 7.2 | 7.2 | 8.0 | 8.0 | 7.4 | n/a | 6.0 | 8.5 | 8.5 | 6.0 | 7.0 |
| **Alpha11 best: F′+FSRCNN** | 7.6 | 7.2 | 7.3 | 8.0 | 8.1 | 7.4 | n/a | 6.1 | 8.5 | 8.5 | 8.0 | 8.0 |
| LuxCore external | 5.2 | 4.8 | 4.0 | 7.6 | 5.4 | 4.8 | n/a | 3.5 | 8.5 | 4.0 | 6.5 | 4.5 |

**关键视觉证据**：三路并排看，D′→F′→Alpha11 best 的构图/家具位置一致；Alpha11 边缘略清楚，但未出现新的真实光照、微材质、摄影光影和镜头感；LuxCore 在 4 视图都有可见噪点、材质粗糙、窗/顶高光溢出；studio 曝光失配最大。**无人格/真实人物**本轮，故人物真实感为 n/a。设计保真：继承 45/45 + 69/69；FSRCNN 结构大致保留（光栅图证据，不是源校验）；LuxCore 结构同源但**视觉材质不等价**。无独立评审；无施工/法规/成本/采购核验。

## 7. 必须回答的 8 个问题

1. **Blender 是否仍最合适核心 3D 工具？** 是。它是 MAIBuild 当前最好用的可编辑设计/相机/材质/布局权威和 headless 基线。没有证据支持替换它。它本身不足以交付客户级照片，需外部受控增强/更好资产/专业评审。
2. **哪些外部渲染工具真正有明显优势？** 本轮没有。实际安装并运行的 LuxCore 在该场景更差；Unreal/D5/Twinmotion/V-Ray/Corona 没有安装/运行，不能说优势。下一轮先切成本低、可导出的单个小样，不要做工具排行。
3. **AI 图像增强能否在不改设计下达到实质提升？** 本地 FSRCNN 结构大致保留但有轻微像素变化，提升仅清晰度/分辨率，不是摄影级质变。云编辑/重绘未执行。**目前证据不支持“实质照片级提升”**。
4. **直接 AI 生成 vs 3D 参考控制，哪个更适合 MAIBuild？** 本轮无实测，不能排名。架构上只应押注**相机/深度/法线/材质/对象掩码的 3D 参考控制**：纯文本生成不可靠保证 69 锚点和门窗；任何 AI 都必须跑结构 diff 和独立评审。
5. **哪些在 Blender，哪些给外部？** Blender：设计/几何/材质源、固定相机、布局、depth/normal/ID mask 参考、基线。外部：经验证的外部 path tracer（交换 USD/材质后）、有许可资产/release、可选 AI 局部增强/超分、颜色母版和专业评审。设计意图不离 core。
6. **能否稳定、可复现、可替换？** 可架构，但**本轮只是原型**：适配脚本+JSON 证据；LuxCore 的材质兼容/曝光不稳定，云 AI 依赖缺失。需 adapter contract、material smoke test、固定 seed/参考 bundle、自动结构检查、人工审批才算稳定。
7. **距客户级交付缺什么？** 摄影级材质/灯光与 art direction；更高质纹理/AO/玻璃；真实有 release 的人物与资产；可靠参考控制 AI；多视角一致；色管理/母版；独立 art director/摄影指导评审；许可/法律/源级与图像级 QA；预算/审批/版本流程。
8. **下一阶段最值得投入？** **P0：3D-reference-conditioned local AI refinement（相机/深度/法线/材质ID/对象mask + Cycles 参考 + 结构 diff）**，这是最有希望同时增加照片感、保留原设计的方向。**P1：一个真正可导入的 professional renderer 小样（D5/Unreal 等）+ USD/material 共享**；先获得 User 授权。**P2：有 release 的真人资产/扫描**。不要再盲调 LuxCore 曝光。

## 8. 尚未解决 / 诚实边界

- 没有客户级照片；Alpha11 最佳仍 CG；无独立专业评审；无真人/人物改善（本轮未测）。
- 云 AI 生成/重绘/depth控制未执行；只有 FSRCNN 本地 CNN 实测。不要泛化为“AI 都不行”。
- LuxCore 仅验证了一种 Blender 兼容路径；不能外推 Unreal/D5 的能力。材质节点转换未解决。
- FSRCNN 不是生成式；边缘可能锐化/伪影；SSIM 不是全图/全设计证明。对文本/几何变化没有自动 object-count 验证。
- 未完成新动态测试；上一轮 Alpha10 walk preview 不计入本轮成果。
- 重资产在 ignored workdir，未入 git；复现需要按来源下载/安装扩展。无 paid API/订阅；无生产部署或 core 合并。
- 原仓 470 dirty 与 Vena JSON sha 需发布后复核（见 round record）。

## 9. 证据 / 媒体索引

`README.md`、`media.html`、`VISUAL_INTELLIGENCE_LAYER.md`；`evidence/{evaluation,design-fidelity,ai-structure-metrics,external-luxcore,ai-route,ai-blocked,tools-availability,tool-research-matrix,experiment-jobs,asset-licenses,final-metrics,file-hashes,render-timings}.json`；`generated/compare/`（三路、Cycles vs LuxCore、FSRCNN 细节）、`generated/ai_esrgan/`、`generated/external_lux/`、`generated/iterations/`、`generated/hybrid/`。所有评分/视觉桥只是自评，不是独立验收。
