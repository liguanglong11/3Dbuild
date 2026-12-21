# Professional Design Capability Alpha 05 — EMBER & TIDE（合成研究项目）

**Round** `3DBUILD-PROFESSIONAL-DESIGN-CAPABILITY-ALPHA-05` · 2026-12-21 · base main `17fc39a`.

> **先看结论**：全新商业空间项目，设计 L2 **FAIL**；**图纸/工程组 8/8 PASS（首次）**；视觉 FAIL；漫游 W2 FAIL；宣传片 P2 FAIL；跨媒介 XM FAIL。
> `SELF_REVIEW_PASS` 仅指过程。Max/Flash 模型对照 **BLOCKED**（本 Harness 只有 minimax-m4/MiniMax-M4）。

## 入口

- **[REPORT.md](REPORT.md)** — 综合报告与十个问题的回答
- **[RESEARCH_ALPHA05.md](RESEARCH_ALPHA05.md)** — 从成熟作品提炼的 7 条可执行方法 + 模型可用性
- **[STUDIO_GATE_STANDARD_v1.0.json](STUDIO_GATE_STANDARD_v1.0.json)** · **[studio-gate-output.json](evidence/studio-gate-output.json)**
- **[design.json](evidence/design.json)** · **[verification.json](evidence/verification.json)** · **[iteration-log.json](evidence/iteration-log.json)**
- **[promo-storyboard.json](promo-storyboard.json)** · **[model-availability.json](evidence/model-availability.json)**

## 成果

- **13 张图纸**：`generated/drawings/A-00..A-12.svg|png`
- **三维模型**：`generated/blender/ember-tide.blend` · `ember-tide.glb`（642 objects）
- **效果图**：`generated/blender/et-{entry,dining,bar,pass,private,axon}.png`（1400×900, Cycles 24spp）
- **设计漫游**：`generated/walkthrough/alpha05-design-walkthrough.mp4`（96 帧真实相机路径）
- **商业宣传片**：`generated/promo/alpha05-ember-tide-promo-with-sound.mp4`（原创配乐 + TTS 旁白 + 字幕）
- **音频**：`generated/promo-audio/`

## 关键数字

- 18 个分区精确铺满 420.0 m²；20 个开口；5 条路线；座位 56/12/12
- 验证器 18 项：16 PASS / 1 FAIL / 1 NOT_VERIFIED
- 迭代：第 1 轮发现 5 个缺陷 → 修复后 16 PASS
- 质量门：design 13 PASS/32；engineering 8/8；visual 3/5；walkthrough 6/8；promo 7/9；XM 3/4

## 未解决

D-01 方案再平衡需 Human 确认；全部工程类判据未验证；无造价；无独立专业评审；AI 图像路线未执行；Max/Flash 对照 BLOCKED。
