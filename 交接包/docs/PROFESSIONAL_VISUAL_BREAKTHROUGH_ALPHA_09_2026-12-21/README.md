# MAIBuild Alpha 09 · Professional Visual Breakthrough

**Round:** `3DBUILD-PROFESSIONAL-VISUAL-BREAKTHROUGH-ALPHA-09` · 2026-12-21  
**Design:** KILN & CO — 同一个 Alpha08 设计，不重做方案。  
**Start here:** [`media.html`](media.html)（图册/并排/逐图映射） · [`ALPHA09_REPORT.md`](ALPHA09_REPORT.md)

## 结论一句话

Alpha08 的实际媒体是“简洁 3D 体块稿 + 图纸/视频包装”；本轮在**同一 4 个冻结机位、同一 69 项布局**下，用 PBR/HDRI、真实 CC0 资产、精细家具/陶器/灯具、茶具/蛋糕/工具/植物/标识与 2D 摄影后制，把视觉自评 8 维均分 **2.38→7.30/10**、平均高光裁剪像素 **19.9%→0.64%**。这是有证据的**相对视觉突破**，仍不是客户级照片：没有独立评审，仍读作高端 CG，无人物/真实运营；AI 图像路线缺 key 而 BLOCKED，付费视频未授权。

## 直接看

- [D′ hero](generated/route_d/d-hero.png) · [studio](generated/route_d/d-studio.png) · [gallery](generated/route_d/d-gallery.png) · [tea](generated/route_d/d-tea.png)
- [四视图原图→最佳](generated/compare/all-views-original-vs-best.jpg)
- [hero 六路线矩阵](generated/compare/hero-all-routes.jpg) · [gallery 六路线](generated/compare/gallery-all-routes.jpg) · [tea 六路线](generated/compare/tea-all-routes.jpg)
- [同机位 control→最佳（hero）](generated/compare/hero-same-camera-control-vs-best.jpg)
- [可播放 motion study（非 walkthrough/promo）](generated/video/alpha09-motion-study.mp4) · [联系表](generated/video/motion-contact-sheet.jpg)

## 交付索引

| 文件 | 内容 |
|---|---|
| [`ALPHA09_REPORT.md`](ALPHA09_REPORT.md) | 主报告：结果先行、路线、10 维评估、保真、复现、边界、下一步 |
| [`ALPHA09_VISUAL_AUDIT.md`](ALPHA09_VISUAL_AUDIT.md) | 直读 Alpha08 7 静帧+8 视频抽帧+源码后的 7 问审计 |
| [`ALPHA09_ROUTE_MATRIX.md`](ALPHA09_ROUTE_MATRIX.md) | A/B/C2/D′ 比较、参数、失败迭代、决策 |
| [`evidence/benchmark.json`](evidence/benchmark.json) | 4 个冻结机位与比较政策 |
| [`evidence/routes.json`](evidence/routes.json) | 每臂输入/参数/输出/耗时/时间/决策、blend+脚本哈希 |
| [`evidence/visual-evaluation.json`](evidence/visual-evaluation.json) | 十维自评 + 盲审同模型辅助 + 三类分开判定 |
| [`evidence/design-fidelity.json`](evidence/design-fidelity.json) | 设计保真；见 architecture/furniture invariance |
| [`evidence/reproducibility.json`](evidence/reproducibility.json) | 复现通过/失败/未验证项 |
| [`evidence/iterations.json`](evidence/iterations.json) | 保留的失败/中间迭代记录 |
| [`evidence/gate-results.json`](evidence/gate-results.json) / [`gate-output.json`](evidence/gate-output.json) | 本轮视觉自审门状态（继承 Alpha08 七组门不追认） |
| [`evidence/final-metrics.json`](evidence/final-metrics.json) | 亮度/裁剪/哈希逐图指标 |
| [`evidence/asset-provenance.json`](evidence/asset-provenance.json) | Poly Haven CC0 资产 URL/sha/许可 |

## 状态（不要混写）

- **SELF_REVIEW_PASS**：审计/实验/脚本/证据/媒体包的完整性。
- **相对视觉突破（自评）**：成立，2.38→7.30/10；不是独立验收。
- **独立照片级/客户级验收**：NOT_ACHIEVED / 无独立评审（BLOCKED_BY_EXTERNAL_DEPENDENCY）。
- **AI 图像/视频路线**：`C_AI` = BLOCKED_BY_EXTERNAL_DEPENDENCY（缺 Google Gemini key，无图像提供方）；付费 i2v / 付费额度 = NOT_AUTHORIZED。
- **D′** = B + 确定性非生成式 2D 摄影后制，**不是 AI 混合**；原 D(3D+AI) 未执行。
- **设计保真**：PASS_WITH_NOTES（源场景：45/45 建筑、69/69 家具锚点；同模型盲审仅凭图像给 3/10 并声明无法从图像验证——两者都保留，不掩盖）。
- **继承的 Alpha08 七组质量门**：仍然未通过，不因本轮视觉工作追溯改判。

## 复现

脚本、数据、版本与哈希在 `mbp/examples/professional-visual-breakthrough-alpha-09/`（见其 `README.md`）。CC0 资产 63MB、最终 .blend（约 67MB）留在该 example 的 `assets/`、`renders/` 未进 git；用 `fetch_cc0_assets.py` 按 `asset-provenance.json` 的 URL+sha256 拉回后，按 README 命令可重建。最终交付图、对比图、证据 JSON 和文档均在本目录。

**合成研究项目 · 非真实客户 · 非施工/法规/成本依据 · 所有评分是模型自评/工具辅助，不是独立专业认证。**
