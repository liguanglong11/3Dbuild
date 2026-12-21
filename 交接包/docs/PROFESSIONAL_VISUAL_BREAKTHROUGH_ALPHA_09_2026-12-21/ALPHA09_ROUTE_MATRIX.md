# Alpha 09 · 多路线对比实验记录

> 所有执行路线共用 `evidence/benchmark.json` 的 4 个冻结机位：hero（入口+核心展廊）、studio（制陶教学区）、gallery（展廊）、tea（茶吧）。A/B/D′ 与 control 同相机；Alpha08 原图保留为历史基线（gallery/tea 使用旧相机，见下）。同一场景的 69 件设计家具 x/y 锚点不改，建筑 45 个对象逐顶点哈希一致。
>
> 工具 / 模型：Blender 4.5.10 LTS，Cycles CPU，Apple M1；DeepSeek-V4.1-Flash agent 执行；`modlens_read_image` 工具辅助观察。**无独立专业评审、无付费 AI、无 AI 图像产出。**

## 路线结果总表

| 路线 | 执行 | 核心方法 / 输入 → 输出 | 质量变化（自评，0–10 十维平均） | 新问题 | 决策 |
|---|---|---|---|---|---|
| **Alpha08 原图** | 已有基线 | Alpha08 7 静帧；19 个纯色程序材质、6 个简单 Noise bump、无图像贴图；24 spp；无 DoF/后制 | 3.62；视觉 8 维 2.38 | 过曝裁剪（平均 19.9% 像素）、体块家具、空无内容、gallery/tea 前景绿植遮挡 | 只读基线，不覆盖 |
| **control** | 已执行 | Alpha08 原几何/材质/灯光，只换 Alpha09 冻结新机位；24 spp，1400×900 | 4.05；视觉 2.89 | 仅靠改机位消除遮挡，材料和内容仍空；且 Alpha08 delivered stills 无法由保存的 blend 复现（见可复现性） | 仅同机位对照 |
| **A** | 已执行 | Alpha08 几何不变；PBR 颜色/法线/粗糙度/置换图 + HDRI + 重调灯光/曝光 + DoF；64 spp | 4.95；视觉 4.00 | 贴图/曝光明显改善，但家具/陶器仍是盒-柱-球；无产品、标识、茶具、工具、生活痕迹 | 保留为材料/灯光基线；转入 B |
| **B** | 已执行 | A + 精修/重建家具、车制陶器、14 个 CC0 扫描实物模型、海报/标识/软装/道具、新灯具与补光；64 spp | 7.42；视觉 7.15 | 仍有重复陶器和完美几何的 CG 感；小字 1400px 可读性弱；无人物/真实运营；无独立评审 | 接受为 D′ 底图；不作为独立专业验收 |
| **C · AI 增强/inpainting** | **未执行（BLOCKED）** | `edit_image` 实际返回：需 Google Gemini API key；配置提供方为空、canvas 未连接 | —（无产物） | 外部依赖缺失；不能把 A/B 贴图改写冒充 AI 结果 | 记录 `BLOCKED_BY_EXTERNAL_DEPENDENCY`；没有花付费额度 |
| **C2 · 纯 2D 后期（非 AI 对照）** | 已执行 | 对 Alpha08 原图使用同一确定性 Pillow/numpy 调色/对比/清晰度/柔光/颗粒/暗角 | 3.82；视觉 2.62 | 裁剪仍 8.89–26.71%；背景/家具/空内容完全不变；只是“旧 3D + 滤镜” | 单独不成立，不推荐 |
| **D′ · 非生成式 3D + 2D 混合** | 已执行 | B 的 64 spp 图像 + 同一 `photo_finish.py`（无生成、不改几何/内容） | 7.54；视觉 7.30 | 仍读作 3D CG 而非照片；无人物/运营；无独立专业评审；小字仍偏小 | **最佳可执行臂**；相对突破，不是客户级摄影/独立质量门通过 |

> 用户指定的 A、B 已执行；C 的 AI 路线和原 D（3D+AI）因 C 的阻塞而不能执行。为不把“AI 缺工具”变成整轮阻断，额外执行了 **C2**（纯 2D）与 **D′**（非生成式 3D+2D）作为诚实对照与组合。因此本轮有 **4 个已真正执行并出图的比较臂**（A、B、C2、D′），外加 control 与 1 个 blocked 的 C-AI 尝试。**D′ 不是 AI 混合。**

## 同机位对照与并排图

四张原始图只在 `generated/baseline_original/` 中以只读副本存在。已生成的并排：

- `generated/compare/all-views-original-vs-best.jpg` — 4 视图 × (Alpha08 原图 / D′) 总览
- `generated/compare/hero-all-routes.jpg`、`studio-all-routes.jpg`、`gallery-all-routes.jpg`、`tea-all-routes.jpg`
  — 每张 6 格：Alpha08 原图 → C2 → control → A → B → D′
- `generated/compare/{view}-original-vs-best.jpg` — 历史原图 → D′（gallery/tea 的相机不同，标签和图注已说明）
- `generated/compare/{view}-same-camera-control-vs-best.jpg` — **同冻结机位**旧外观 → D′；用来隔离材质/内容升级

Alpha08 原图在 `gallery` 与 `tea` 被近景植物遮挡：原 gallery 相机 (19.4,0.8,1.5) 距 (19.4,0.6) 植物仅 0.2m；原 tea 相机 (6.2,1,1.45) 距 (6.2,0.6) 植物仅 0.4m。故 Alpha09 冻结的新 gallery/tea 机位分别移到 (19.2,1.7,1.55) 与 (6.05,1.7,1.55)，并把 tea 目标 z 提到 1.30 以完整入画茶吧墙面标识；hero/studio 保持原机位。**改的是摄影机取景，不是建筑或家具。** 为公平，`control` 用 Alpha08 原材质/原灯光在同一新机位重渲。

## 每个实验臂的参数与证据

| 项目 | A | B | D′ |
|---|---|---|---|
| 模型来源 | Alpha08 `kiln-co.blend` 原几何（581 个 mesh） | A + 重建表现级家具/灯具/陶器（1074 mesh） | 同 B |
| 贴图/资产 | 20 个 Poly Haven CC0 PBR map（6 材质族）；1 个 2k HDRI | 上述 + 14 个 CC0 扫描 glTF（24 个实例）+ 3 张原创海报 | 同 B |
| 相机 | 4 个冻结机位，22–24mm，f/6.3 DoF | 同左 | 同左 |
| 灯光 | HDRI + sun 2.0 + 原 fixture 功率缩放 + 2 窗光 portal；world 0.78；exposure 1.5 | A 的 world; 新 pendant/linear/track 灯具 + 3 个 camera-invisible fill；exposure 2.0 | 同 B |
| 采样 | 64 spp + adaptive 0.02 + OIDN，1400×900，AgX Medium High Contrast | 同左 | B 图像 + 确定性 2D 摄影 finish |
| 渲染耗时（4 视图，秒） | 89.8/98.5/119.9/88.9 | 98.6/105.3/100.1/93.5 | 后制约几秒/张（未单独计时） |
| 直接证据 | `generated/route_a/` + 日志 | `generated/route_b/` + 日志、`evidence/route-b-scene-manifest.json` | `generated/route_d/` |

**目标机位/相机数值、4 视图设置、坐标哈希**见 `evidence/benchmark.json`、`evidence/architecture-invariance.json`、`evidence/furniture-invariance.json`；`evidence/routes.json` 汇总每臂输入、参数、输出、时间和决策。

## 迭代过程中保留的失败

`generated/iterations/` 保留 10 张中间测试图，版本证据在 `evidence/iterations.json`。关键失败：

- A00 exposure −0.35：hero 平均亮度 0.124（700×450/12spp）→ 画面灰暗、像黑店；不能接受。
- A01 exposure 0.9：0.224，仍暗；PBR diffuse 被 tint 压得太暗。
- A02 提亮贴图 + exposure 1.2：0.324；只是“能看”，仍未解决空、体块。
- B00 初始内容臂：新几何遮光，hero 0.286、tea 0.136；内容有了但暗。
- B01 exposure 2.0：hero 0.338，tea 0.172；全局曝光不能同时救茶吧和工作室。
- B02 补光 160/240/35W + pendant35W @2.05：0.609–0.705，过曝发平；被否决。
- B03 补光 35.2/52.8/7.7W + pendant20W @2.0：0.439–0.457，接受为底图。
- B04 tea 标识被吊灯挡住/画面裁切：vision bridge 只读到 “& CO.”；否决。
- B05 tea 目标 z=1.30，标识移动到 z=2.95，删过小副标题，标识完整可读；最终采用。
- C2 换滤镜不能恢复 11.86–29.51% 已裁剪高光和空场景；保留为反例。

## 质量控制与未做项

- **已做**：实际读取 Alpha08 7 静帧 + 8 视频抽帧；4 视图固定基准；4 个已执行臂 + control；全部出图；并排图；PBR/HDRI/真实资产；设计保真哈希/锚点检验；10 维自评；失败迭代保留；脚本/seed/耗时/资产 sha。
- **同模型盲审辅助**：fresh-context 子 agent 只看 8 张图，给出视觉 8 维 7.25、photorealism 6/10；它明确说仅凭图像无法确认布局/相机保持，故 image-only design fidelity 3/10。这是同模型辅助，不是独立专业评审；与源码级 45/45 建筑、69/69 锚点校验一起被视为“外观有升级、结构未移动”的双面证据（`evidence/blind-review.json`）。
- **未做/不可声称**：独立专业评审 / 跨模型比较（只有同模型 fresh-context 盲审辅助）；AI 图像增强（缺 key）；付费 AI 视频（未授权）；完整 walkthrough/promo 重渲（只做了 7.667s 非叙事 motion study 预览，`generated/video/alpha09-motion-study.mp4`，1280×720/6spp，无音频）；施工/法规/成本/采购验证；人物/运营模拟。
- **门禁结论**：`SELF_REVIEW_PASS`（仅指过程/实验/证据包）；**相对视觉突破=自评成立**；**照片级/客户级/独立验收=未通过或未验证**；继承的 Alpha08 七组门不追认已过。
