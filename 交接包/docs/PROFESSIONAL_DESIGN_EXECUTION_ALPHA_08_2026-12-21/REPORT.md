# MAIBuild — Professional Design Execution Alpha 08 · KILN & CO

> Round `3DBUILD-PROFESSIONAL-DESIGN-EXECUTION-ALPHA-08` · 2026-12-21 · base main `efb041e`
> **本轮交付了一套完整的新作品：三维模型、7 张效果图、13 张图纸、设计漫游与商业宣传片。质量门仍未全部达标。**

## 0. 状态
`SELF_REVIEW_PASS`（过程）· **七组质量门全部未达标**（详见 `evidence/gate-output.json`）· `BLOCKED_BY_EXTERNAL_DEPENDENCY`（模型仅 MiniMax M4；AI 视频/图像不可执行）· `BLOCKED_BY_HUMAN_DECISION`（AI 视频付费授权；D-01）· `NOT_AUTHORIZED`（生产/施工/付费）。

## 1. 设计
沿用 Alpha07 的 KILN & CO 合成项目与 D-A「窑为核心」方向，并**深化而非照搬**：窑房与教室、展厅之间改为**玻璃隔墙**，使烧制过程成为可见的核心体验；茶吧与展厅面向临街幕墙；教室与拉坯区在后部。
- 数据：11 个分区铺满 240 m²、13 个带净宽开口、7 条路线、**69 件家具/设备**（长凳、12 个教室座、8 台拉坯机、2 台窑、釉料台、货架、茶吧与 10 个茶座、7 个展台与陶器、收银台、洗手池、储物柜、植物）。
- 验证：Alpha07 验证器 15 PASS（分区与开口未变）+ 本轮家具包含检查 PASS（69/69 在各自分区内）。

## 2. 三维与视觉
- 模型：`generated/blender/kiln-co.blend` / `.glb`（608 objects）。
- 7 张效果图（1400×900 Cycles 24spp）：`k-hero / k-entry / k-studio / k-gallery / k-tea / k-detail / k-axon`。
- **诚实评价**（视觉桥接工具核验）：画面干净、构图有目的，但材质为程序化、几何简化，**仍被判定为"简洁的三维模型而非照片级专业室内"**，且无人物与食物。因此 VQ-01 为 ASSUMPTION_BASED、VQ-04 FAIL。

## 3. 图纸
13 张（A-00 → A-12），由最终设计数据生成。**本轮未做逐张视觉核验**，故 ED 组为 ASSUMPTION_BASED。结构/消防/无障碍/机电/声光/造价**全部未验证**。

## 4. 视频
- **设计漫游**：`generated/walkthrough/alpha08-design-walkthrough.mp4`（16.5 s，90 帧真实相机路径 1280×720/3spp，10 fps，含声音设计、章节与片尾）。路径按开口规划，但**未运行自动碰撞检查**，故 WV-04 为 ASSUMPTION_BASED；源为 720p 放大，WV-08 为 ASSUMPTION_BASED。
- **商业宣传片**：`generated/promo/alpha08-kiln-promo-with-sound.mp4`（24.4 s，8 镜头，4 个真实相机移动 + 静帧 + 字卡，本地 TTS 旁白、原创合成配乐与声音设计、字幕）。PV-03/PV-05 仍为 ASSUMPTION_BASED。
- **AI 视频路线 2/3**：适配器已迁移（Alpha07），但**未执行**——调用会消耗付费额度，未获授权。无结论。

## 5. 能力迁移
本轮未跑独立复现臂，CT-02 FAIL；Alpha06 的 CT-04 负面结果仍成立。

## 6. 未解决
无造价、无节点与材料样板、无人物/食物、无注册专业审查、无真实场地与客户、D-01 仍未决。
