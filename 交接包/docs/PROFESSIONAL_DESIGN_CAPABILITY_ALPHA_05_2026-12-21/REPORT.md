# MAIBuild — Professional Design Capability Alpha 05
## 强模型驱动的设计能力突破与完整工作室项目验证

> **Round** `3DBUILD-PROFESSIONAL-DESIGN-CAPABILITY-ALPHA-05` · 2026-12-21
> **Base main** `17fc39adaacb67b66a9cd4e5258ecffac5094730`（含 Alpha04）
> **结论：这是一个全新的商业空间项目（EMBER & TIDE），不是 River Pavilion 的修补。设计质量门 L2 仍未通过，但图纸/工程组首次全部通过，漫游 W2 与宣传片 P2 仍未达标。**

## 0. 最终状态

- **`SELF_REVIEW_PASS`**：仅指研究、设计、验证、图纸、建模、渲染、视频与自审过程真实完成。
- **Design L2：FAIL**（32 项：13 PASS / 4 FAIL / 11 ASSUMPTION_BASED / 4 NOT_VERIFIED；12 个硬门未通过）。
- **Engineering & Drawing：PASS**（ED-01..08 全部通过，13 张图纸成册）——**这是相对 Alpha03/04 的实质进步**。
- **Visual Quality：FAIL**（VQ-01 材质硬门未过；无人物/食物/陈设）。
- **Walkthrough W2：FAIL**（WV-08：源帧 960×540/3spp，无音轨）。
- **Promo P2：FAIL**（PV-03 电影化镜头不足、PV-05 无专业声音设计）。
- **Cross-media XM：FAIL**（XM-04 客户级完整包缺失）。
- **`BLOCKED_BY_EXTERNAL_DEPENDENCY`**：DeepSeek V4.1 Max High / Flash High 在本 Harness 不可用（唯一授权路由 `minimax-m4/MiniMax-M4`，无推理等级）；独立专业评审、现场测量、AI 图像路线（缺 key）。
- **`BLOCKED_BY_HUMAN_DECISION`**：D-01 方案再平衡、是否接受部分成果、下一阶段。
- **`NOT_AUTHORIZED`**：生产部署、施工申报、商业发布、付费资源。

## 1. Experiment A — 模型能力对照（受限）

**请求的 Max vs Flash 对照无法执行**：Harness 实际可用模型只有 `minimax-m4 / MiniMax-M4`（`list_subagent_models` 唯一返回，且未公布推理等级）。记录在 `RESEARCH_ALPHA05.md` §3 与 `evidence/model-availability.json`。**没有假装使用了 Max。**

实际尝试的是**同一模型、两个独立上下文**的独立设计对照（design-a / design-b，同一份 brief、同一 schema、互不可见）。**两个子代理都在完成前耗尽上下文，没有写出任何提案文件，也没有留下结束消息。** 因此本轮**没有**任何模型对照结果，也没有盲评。记录见 `evidence/model-compare/EXPERIMENT_A_STATUS.json`。对照基础设施（brief、schema、盲评量表）已就绪，可在子代理能够完成时重跑。**本轮不声称任何模型对比结论。**

## 2. Experiment B — 全新商业空间设计（EMBER & TIDE）

合成研究项目：28.0 × 15.0 m 壳体、4.2 m 净高、6 根 0.5 m 柱、1.5 m 竖井、北侧客入口 E1、南侧服务入口 E2、东侧既有幕墙。**全部条件是合成假设，不是真实客户或测量数据。**

**概念**：一条东西向的“counter spine”——西端是吧台，中间是明档 pass，东端是包间；客区沿幕墙走，BOH 沿南侧走，两条流线只在 pass 相遇。

**方案数据**（`evidence/design.json`）：18 个分区精确铺满 420.0 m²；20 个带净宽的开口；5 条路线；座位 56/12/12 与 brief 一致。

**验证器**（`evidence/verification.json`）：18 项检查，**16 PASS / 1 FAIL / 1 NOT_VERIFIED**。
- 通过：满铺无重叠、柱不阻塞通道、客区/BOH 互不穿越、货物不经过客区、座位数、椅背净距 1.00 m、主通道 1.25/1.20 m、开口 ≥0.90 m、1.5 m 轮椅回转、疏散距离估算 ≤30 m。
- 失败：**V-03 方案面积**——5 个空间低于 brief 最小值（restrooms 22.3、main_dining 120.3、private 26.7、bar 25.2、lounge 12.5）。原因与算术见决策 **D-01**：brief 的各项最小值之和（客 244 + BOH 110 + 竖井 2.25 = 356.25 m²）只剩 63.75 m² 给全部流线，而合规流线网（1.2 m 客用主通道、1.2 m 服务走廊、1.2 m pass 通道、WC 前室、两条疏散）在本壳体约需 55–60 m²，无法同时满足。**这是对 brief 的专业反驳，不是静默降标。**

## 3. Experiment C — 自主迭代（有证据）

`evidence/iteration-log.json`：第一轮验证发现 5 个真实缺陷——柱 (21,5) 压在分区边界使通道净宽为 −0.10 m；plant room 无门不可达；客/服路线共用 dining 且无规则；餐区通道 1.00/1.15 m 不达 1.20 m；5 个面积不达标。修复后：**16 PASS / 1 FAIL / 1 NOT_VERIFIED**。被否决的替代方案（减座位、扩壳体、允许 pass 处客服交叉）均记录在案。

## 4. Experiment E — 专业图纸与工程验证

13 张图纸（`generated/drawings/`）：A-00 目录、A-01 现状、A-02 平面、A-03 家具、A-04 RCP、A-05 照明、A-06 地面、A-07 立面、A-08 剖面、A-09 材料表、A-10 FFE 表、A-11 节点、A-12 修订与假设。每张含图签、比例、版本、状态“CONCEPT — NOT FOR CONSTRUCTION”。
**ED 组 8/8 PASS。** 相对 Alpha03（DR-01..04 全 FAIL）是实质提升。仍缺：门扇/五金、节点深化、照度计算、造价、结构/消防/无障碍/机电审查（TE 组全部 NOT_VERIFIED/FAIL）。

## 5. Experiment D — 视觉路线

- 路线 1（采用）：Blender 4.5.10 LTS Cycles CPU，程序化材质，6 张 1400×900/24spp 静帧（entry/dining/bar/pass/private/axon）。
- 路线 2：AI 图像/视频——**本轮未执行**（Alpha04 记录缺 Google Gemini API key），无结论。
- 路线对照记录在 `evidence/visual-routes.json`。**未用对象数量或采样数代替画质判断。**
- 视觉核验通过 `modlens_read_image` 视觉桥接（主模型不能直接读图），这是工具辅助而非专业评审。

## 6. Experiment F/G — 两套视频

- **设计漫游**：`generated/walkthrough/alpha05-design-walkthrough.mp4`——19.1 s，96 帧**真实连续相机路径**（入口→餐区→pass→包间），经由真实开口，不穿墙不穿玻璃（WV-04 PASS，相对 Alpha04 的失败是实质修复）。**W2 FAIL**：源帧 960×540/3spp 放大到 1080p，10 fps 播放，无音轨（WV-08）。
- **商业宣传片**：`generated/promo/alpha05-ember-tide-promo-with-sound.mp4`——27.2 s，1920×1080/24 fps，带音轨；先写 `promo-storyboard.json`（brief/受众/logline/9 镜头），4 个镜头是**真实相机移动**（bar/pass/dining/axon，各 24 帧），其余为静帧与字卡；本地 TTS 旁白 + 原创合成配乐 + 字幕。**P2 FAIL**：PV-03（电影化镜头仍不足）、PV-05（无专业声音设计）。

## 7. 相对 Alpha03/04 的实际进步（可量化）

| 组 | Alpha03/04 | Alpha05 |
|---|---|---|
| Design L2 | 7 PASS / 32 | **13 PASS / 32** |
| 图纸/工程 | DR-01..04 全 FAIL | **ED 8/8 PASS** |
| 漫游 WV-04（穿玻璃） | FAIL | **PASS** |
| 漫游整体 | 5 PASS | 6 PASS |
| 宣传片 | 7 PASS | 7 PASS |
| 验证器 | 无 | 18 项检查，16 PASS |

**但 L2 / W2 / P2 / XM 仍未通过。** 进步不等于达标。

## 8. 回答本轮问题

1. **Max 相比 Flash 是否带来提升？** 无法回答：Max/Flash 在本 Harness 不可用；两个同模型独立设计代理也未能产出提案（均耗尽上下文）。**本轮没有任何模型对照结果。**
2. **哪些设计决策已能自主完成？** 概念与分区、客/服/货流线分离、开口与墙、座位与净距数字、图纸成册、验证与缺陷修复、两套视频的策划与制作。
3. **与成熟工作室的差距？** 节点与材料深度、造价、工程协调、真实感（材质/人物/食物）、专业评审、真实场地与运营数据。
4. **是否完成完整商业空间设计？** 概念级完整（平面/流线/家具/灯光/材料/图纸/模型/影像），但**未达 L2 客户提案级**。
5. **图纸与工程信息是否足够？** 图纸组首次成册且自洽；工程（结构/消防/无障碍/机电/声/光/造价）**全部未验证**。
6. **视觉是否有实质提升？** 相对 Alpha03/04 是新项目与新场景；材质仍为程序化，无人物/食物，VQ-01 未过。
7. **两类视频是否达标？** 否（W2/P2 FAIL），但漫游不再穿玻璃，宣传片含真实相机移动与原创声音。
8. **哪些工具值得长期采用？** Blender Cycles（可编辑、可复现）、自研验证器（把设计约束变成可执行检查）、图纸生成器、ffmpeg/Pillow 后期。AI 图像/视频仍需凭据与一致性验证后再评估。
9. **哪些仍依赖专业人员？** 结构、消防、无障碍、机电、声学、照明计算、造价、遗产/场地、最终设计判断。
10. **下一阶段最值得突破？** 设计深度与工程验证（节点/材料/造价/专业评审），其次是真实感（材质/人物/陈设）与专业影像制作，再其次是受控 AI 辅助。

## 9. 失败与限制（如实）
- Max/Flash 对照 **BLOCKED**；盲评仅在同模型自评体系内。
- 5 个空间面积低于 brief（V-03 FAIL），需 Human 确认 D-01。
- 全部工程类判据 NOT_VERIFIED/FAIL；无造价。
- 视觉：无人物/食物/陈设；材质未贴图；主模型不能直接读图，靠视觉桥接工具核验。
- 视频：漫游源帧低清无音轨；宣传片电影化不足、声音设计缺失。
- 未使用 AI 生成图像/视频；未产生任何费用；未触碰 Vena 数据、dirty 470、A3-2 分支。

**最终自审：SELF_REVIEW_PASS（过程）· Design L2 FAIL · Engineering & Drawing PASS · Visual FAIL · Walkthrough W2 FAIL · Promo P2 FAIL · XM FAIL · 模型对照 BLOCKED_BY_EXTERNAL_DEPENDENCY · 下一阶段 BLOCKED_BY_HUMAN_DECISION · 生产/施工 NOT_AUTHORIZED。**
