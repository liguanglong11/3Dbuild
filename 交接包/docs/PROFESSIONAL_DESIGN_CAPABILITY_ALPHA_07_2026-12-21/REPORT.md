# MAIBuild — Professional Design Capability Alpha 07

> **Round** `3DBUILD-PROFESSIONAL-DESIGN-CAPABILITY-ALPHA-07` · 2026-12-21 · base main `b0d428c`（Alpha06）
> **结论：MAICut 能力迁移已完成并给出关键负面证据；新原创项目完成三个方向与图纸，但三维/效果图/双视频本轮未交付，因此 Visual / Walkthrough / Promo / Cross-media 全部 FAIL。**

## 0. 状态
- `SELF_REVIEW_PASS`：研究、迁移、方向探索、验证、图纸与自审过程真实完成。
- **Design L2 FAIL** · **Engineering & Drawing 未达标**（8 项均为 ASSUMPTION_BASED：新图纸已生成但本轮未做视觉核验）· **Visual FAIL** · **Walkthrough FAIL** · **Promo FAIL** · **Cross-media FAIL** · **Capability Transfer FAIL**（CT-02、CT-04）。
- `BLOCKED_BY_EXTERNAL_DEPENDENCY`：仅 MiniMax M4 可用（无其他模型）；AI 图像/视频路线不可执行。
- `BLOCKED_BY_HUMAN_DECISION`：AI 视频路线的**付费授权**；D-01 经营取舍；下一阶段。
- `NOT_AUTHORIZED`：生产部署、施工申报、商业发布、付费资源。

## 1. MAICut 能力迁移（本轮必须任务）
`evidence/maicut-migration.json`、`mbp/src/video-gen/dashscope-i2v.mjs`
- **真实存在并复用的能力**：DashScope（万相）图生视频适配器——本地文件→临时 OSS 上传→异步提交→轮询状态→下载→sha1 缓存→成本上限→ffmpeg 静态回退。
- **与任务假设相反的发现**：MAICut **没有**浏览器自动化、登录、参考图上传或 computer-use 实现；`src/render/browser.ts` 只是 Remotion 的 Chrome 路径解析器。
- **关键负面证据**：MAICut 的默认图生视频提示词面向**人像说话**（保持长相/服装、轻微点头眨眼），随后接 VideoRetalk 变口型；**它不是建筑镜头语言**，直接用于设计漫游会有改变几何与布局的风险。MAICut 的 reports/audits/state 中**没有任何**关于图生视频质量的评估。
- **迁移适配**：建筑向提示词与负面提示（禁止改变布局、增删家具、出现人物、切镜头）、**设计保真契约**（必须传入参考帧，未做保真检查的结果标记为艺术化镜头）、**成本上限默认为 0**（未经人类授权拒绝花费）、不再从项目 .env 读取密钥。
- **可用性**：本机存在 MAICut 的 `.env.local`（含 key），但**本轮未使用**——调用会消耗付费额度，未获授权。因此视频路线 2/3 **BLOCKED_BY_HUMAN_DECISION**。

## 2. 原创设计任务：KILN & CO（合成研究项目）
20×12 m 壳体、4 柱、南侧客入口、北侧服务门、南/东既有幕墙；功能含入口、展厅、12 座教室、8 轮拉坯、窑房、釉料室、10 座茶吧、库房、员工室、无障碍卫生间。
**三个实质不同的方向**（`evidence/design/`）：
| 方向 | 概念 | 验证器 |
|---|---|---|
| **D-A 窑为核心**（选定） | 窑房居中，教室环绕，展厅与茶吧临街 | 3 轮迭代后 **15 PASS / 0 FAIL** |
| D-B 长展厅 | 20 m 展厅沿幕墙，制作带在后 | 9 PASS / 6 FAIL（面积、柱压边界、开口、路线） |
| D-C 茶吧为中心 | 茶吧为枢纽，各区向其开放 | 9 PASS / 6 FAIL（未铺满、面积、开口、路线） |
**选择依据**：D-A 概念最强且缺陷可修；D-B/D-C 的缺陷是结构性的（面积与柱位冲突），保留为负面证据。
**自主迭代证据**：D-A 第一轮 11 PASS/4 FAIL → 第二轮 14 PASS/1 FAIL → 第三轮 15 PASS/0 FAIL（每次修改都记录在 reasoningLog）。

## 3. 图纸
`generated/drawings/`：13 张（A-00 目录 → A-12 修订与假设），由同一生成器从选定方案数据产出。**本轮未做视觉核验**（主模型不能直接读图，且本轮未调用视觉桥接），因此 ED 组全部为 ASSUMPTION_BASED。Alpha05 的图纸集仍是唯一经过视觉核验的参考。

## 4. 视频路线对比
| 路线 | 状态 | 依据 |
|---|---|---|
| 1 纯三维（Blender 真实相机路径） | 已验证（Alpha05/06 场景） | 真实帧、真实开口、可复现 |
| 2 三维关键帧 + AI 视频 | **BLOCKED** | 适配器已迁移，但未获付费授权；且 MAICut 默认提示词为人像，不适合建筑 |
| 3 空间参考图直接图生视频 | **BLOCKED** | 同上；另有改变设计的风险 |
**本轮未测试任何 AI 视频路线，因此不能给出结论**；只继承负面证据：MAICut 的图生视频是为口播人像设计的，没有建筑质量证据。

## 5. D-01（EMBER & TIDE）
沿用 Alpha06 的三方案结论：空间重组无法解决面积冲突，需客户在减座位/改包间产品/扩壳体之间取舍。本轮未重复实验（避免重复已有充分证据的无效实验），保持 `BLOCKED_BY_HUMAN_DECISION`。

## 6. 本轮未交付（诚实记录）
新项目的**三维模型、效果图、设计漫游、宣传片**未交付。原因：本轮预算主要消耗在 MAICut 迁移调查、三方向探索与迭代、以及图纸生成上。相应地 Visual / Walkthrough / Promo / Cross-media 四组**全部 FAIL**，而不是用 Alpha05 的旧媒体冒充新项目成果。

## 7. 模型
再次核实：仅 `minimax-m4/MiniMax-M4` 可用，无推理等级；其他候选全部不可用。本轮**没有**跨模型对照，也没有用同一模型的不同会话冒充模型对照。

## 8. 证据
`evidence/maicut-migration.json`、`evidence/design/`（brief、三方向、验证、selected-design）、`evidence/gate-results.json`、`evidence/gate-output.json`、`generated/drawings/`、`mbp/src/video-gen/dashscope-i2v.mjs`。
