# MAIBuild — Design Capability Transfer Alpha 06

> **Round** `3DBUILD-DESIGN-CAPABILITY-TRANSFER-ALPHA-06` · 2026-12-21 · base main `635a850`（Alpha05）
> **结论：能力迁移的核心实验给出了负面结果（CT-04 FAIL），设计 L2 仍未通过；图纸组保持 8/8；漫游与宣传片各前进一格但仍未达标。**

## 0. 状态
- `SELF_REVIEW_PASS`：仅指研究、能力包、实验、验证、媒体与自审过程真实完成。
- **Design L2 FAIL**（13/32，12 硬门）· **Engineering & Drawing PASS**（8/8）· **Visual FAIL**（VQ-01）· **Walkthrough W2 未达标**（7 PASS + 1 ASSUMPTION）· **Promo P2 未达标**（PV-03 硬门）· **Cross-media XM FAIL**（XM-04）· **Capability Transfer 未达标**（CT-04 FAIL）。
- `BLOCKED_BY_EXTERNAL_DEPENDENCY`：Qwen4-Max / GLM-5.4 / Kimi K3.1 Pro / DeepSeek V4 Pro / V4.1 Max·Flash **全部不可用**（本 Harness 唯一授权 `minimax-m4/MiniMax-M4`，无推理等级）；AI 图像与视频生成（缺 Google Gemini key，Seedance 2.5 不可用）；独立专业评审。
- `BLOCKED_BY_HUMAN_DECISION`：EMBER & TIDE 的 D-01 经营/产品取舍、是否接受部分成果、下一阶段。
- `NOT_AUTHORIZED`：生产部署、施工申报、商业发布、付费资源。

## 1. 研究方向 A — 模型对照（BLOCKED）
`evidence/model-survey.json`：实际可用模型只有 **MiniMax M4**（会话模型与子代理路由相同）。其余候选全部不可用。
因此 **arm C（强模型基线）BLOCKED**；本轮执行的是 **arm A（无能力包）vs arm B（有能力包）**，同一模型、独立上下文、同一 brief/schema、互不可见。**这测量的是能力包，不是模型强弱。**

## 2. 研究方向 B — Design Capability Transfer（核心）

**阶段 1–2 能力提炼**：`evidence/transfer/capability-pack/capability-pack.json`（5.6 KB）——7 条方法 M1..M7（满铺平铺、方案可行性算术、邻接与流线分离、容量与人体工学、柱纪律、自检循环、边界诚实）+ 设计原则 + 质量清单 + 明确不可迁移项。**包内不含任何坐标或答案。**

**阶段 3–4 独立复现与对照**（新任务 MIST & LARDER，20×13 m 香氛旗舰店 + 调香工坊，合成项目）：
| | arm A（无包） | arm B（有包） |
|---|---|---|
| 概念 | The scent pantry | The Larder Wall |
| 分区/开口/路线 | 14 / 15 / 7 | 12 / 16 / 8 |
| 验证器 | **15 PASS / 0 FAIL** | **15 PASS / 0 FAIL** |
| 容量 | 8 / 8 ✓ | 8 / 8 ✓ |

**阶段 5 判定（CT 组）**：CT-01 PASS、CT-02 PASS、CT-03 PASS（无答案泄漏，两臂方案不同）、**CT-04 FAIL（能力包未带来可测量的质量提升）**、CT-05 PASS、CT-06 PASS、CT-07 PASS。

**诚实解读**：这是一个**负面结果**。可能原因有三——(a) 该 brief 在模型裸能力范围内；(b) 验证器太粗，测不出设计质量差异；(c) 包中的方法已是模型隐含行为。**本实验无法区分这三者**，需要更难的任务与真正的强模型基线。子代理在写完文件后因配额（QUOTA 402）终止，但两臂文件均已落盘并可验证。

**可迁移 / 部分迁移 / 不可迁移**：
- 可稳定迁移：满铺与无重叠、开口作为图、客/服/货流线分离、容量算术、柱纪律、自检循环、边界诚实——这些已写入能力包并在两臂中都被满足。
- 部分迁移：概念原创性与空间体验（两臂概念不同但验证器无法判定优劣）。
- 不可迁移（仍依赖更强模型或专业人员）：工程/消防/无障碍/机电/声光/造价验证、真实场地数据、客户与运营决策、独立专业评审。
- 应由确定性工具完成：几何校验、图纸生成、渲染、编码——不应交给模型判断。

## 3. 研究方向 C — EMBER & TIDE 的 D-01 面积冲突（多方案研究）
`evidence/schemes/` 三个**实质不同**的完整方案，均用同一验证器检查（`S1_counter_spine` / `S2_chefs_table` / `S3_compact_boh`）：
- **S1 现状**：保留封闭包间与独立服务通道 → 5 个面积低于 brief 最小值。
- **S2 主厨桌**：把封闭包间换成 pass 线上的 12 座主厨桌，释放的房间并入餐区 → 餐区 123.8 m²，包间产品改变（失去声学私密）。
- **S3 紧凑后场**：压缩收货/垃圾、把服务通道并入明档 → 面积与 S1 相同，但收货区对 56 座餐厅偏紧。
**结果：三个方案都只通过 16/18，唯一 FAIL 仍是 V-03（面积）。** 结论：**D-01 无法靠空间重组解决**；必须由 Human/客户在「减座位 / 改变包间产品 / 扩大壳体」之间取舍。**本轮不替 Human 决定。**

## 4. 研究方向 D — 视觉路线
`evidence/visual-routes.json`、`evidence/ai-visual-route.json`：AI 图像（edit_image）与 AI 视频（Seedance 2.5 等）**本轮再次确认不可用**，未使用任何 AI 生成图像或视频。唯一可执行路线仍是 Blender Cycles；**未在证据上宣称任何路线更优**。

## 5. 研究方向 E — 双轨视频（本轮改进）
- **设计漫游**：`generated/walkthrough/alpha06-design-walkthrough.mp4` —— 96 帧真实相机路径**重新渲染为 1280×720 / 4 采样**（原 960×540 / 3），并**加入合成声音设计**（房间底噪、服务提示音、转场）。WV-08 由 FAIL → PASS。**W2 仍未达标**（WV-03 仍为 ASSUMPTION_BASED）。
- **商业宣传片**：`generated/promo/alpha06-ember-tide-promo-with-sound.mp4` —— 复用 Alpha05 的 9 镜头成片，**叠加合成声音设计层**。PV-05 由 ASSUMPTION → PASS。**P2 仍未达标**（PV-03：9 镜头中仅 4 个是真实相机移动）。

## 6. 研究方向 F — 图纸与工程边界
保留 Alpha05 的 13 张图纸体系，**ED 8/8 PASS 保持**。本轮把验证器从「按分区 id 硬编码」**泛化为按 program 聚合**（V-09/V-10/V-11/V-12），使工具可复用于新项目——这是可迁移资产的实质改进，且对 Alpha05 基线无回归。结构/消防/无障碍/机电/声光/能耗/造价**仍全部未验证**。

## 7. 回答本轮八个问题
1. **MiniMax M4 实际表现**：能独立完成一个中等复杂度商业空间的完整方案（满铺、流线、容量、开口），并通过 15 项可执行检查；但设计深度不足以达到 L2，且在 Alpha05 的 EMBER & TIDE 上仍有 12 个硬门未过。
2. **其他模型能否达到相近水平**：无法回答——本 Harness 无其他模型。
3. **可迁移能力**：几何与规则类（满铺、图化开口、流线分离、容量、柱纪律、自检、边界诚实）。
4. **必须依赖更强模型**：概念原创性、空间体验判断、跨专业权衡（本轮未能验证）。
5. **应由确定性工具完成**：几何校验、图纸生成、渲染、编码、声音合成。
6. **目前无法实现**：工程与法定验证、真实感视觉（材质/人物/食物）、成熟电影级影像、独立专业评审。
7. **多模型协作架构建议**：强模型做概念与权衡决策 → 确定性工具做几何/图纸/渲染/校验 → 弱模型在能力包约束下做执行与复现 → 专业人员做工程与法定审查。**本轮未能用实验验证该架构的收益（CT-04 FAIL）。**
8. **稳定性与效率**：能力包 + 验证器 + 工具链可重复；但本轮没有证据表明它提升了质量。

## 8. 证据
`evidence/transfer/`（brief、schema、capability-pack、两臂提案与验证、comparison）、`evidence/schemes/`（三方案与验证）、`evidence/model-survey.json`、`evidence/ai-visual-route.json`、`evidence/visual-routes.json`、`evidence/media-checks.json`、`evidence/gate-results.json`、`evidence/gate-output.json`、`generated/`（漫游、宣传片、音频）。
