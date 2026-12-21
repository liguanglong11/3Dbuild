# Professional Design Capability Alpha 05 — 研究与方法提炼

> 2026-12-21。承接 Alpha03/04 的机构与体系研究。本轮把研究结论转成**可执行的设计方法**，并用于 EMBER & TIDE（合成研究项目）。来源性质区分：机构自述 / 公开事实 / 本团队推断。

## 1. 从成熟作品提炼的可执行方法（本轮实际使用）

| 方法 | 来源依据 | 在本轮的落地 | 证据 |
|---|---|---|---|
| **M-01 用场地长度组织功能，而不是用房间清单填平面** | Farnsworth/HABS 类长条形平面；Gensler Mosaic 把裙房当作社区场景；Neri&Hu 负责整体室内+家具+灯光 | 28 m 长条壳体 → 一条东西向“counter spine”，客区在北/东，BOH 在南 | design.json zones, A-02 |
| **M-02 客/服/货三条流线先分开，再谈美观** | 餐饮与零售项目公开平面普遍区分前场/后场；Perkins&Will Starbucks 强调 food-safe zones 与运营分区 | 5 条路线（guest/service/goods/egress/accessible）+ 开口图，验证器检查可达性与是否穿越 | verification.json V-05..V-08, A-02 |
| **M-03 用数字约束家具与净距，而不是凭感觉摆放** | NCIDQ 实践标准强调人体工学与 HSW；AIA 框架强调健康与安全 | 座位数、椅背净距 ≥0.9 m、主通道 ≥1.2 m、1.5 m 轮椅回转、门洞净宽 | verification.json V-09..V-14 |
| **M-04 开口与墙是设计对象，不是后期补丁** | 成熟项目的入口/通道是设计核心（Woods Bagot Nike Rise 特色楼梯） | 19 个开口带净宽与连接关系，墙自动扣除开口 | design.json openings, A-02/A-03 |
| **M-05 先验证再画图** | RIBA 阶段与 gate 概念；ISO 19650 的信息容器与状态 | 验证器先跑，缺陷修复后再出 13 张图；图纸引用验证结果 | iteration-log.json, A-12 |
| **M-06 图纸必须成册且有状态** | SOM 的“标准+手册”说明交付物是系统而非单张图 | A-00 目录、每张图签/比例/版本/状态、A-12 修订与假设 | A-00..A-12 |
| **M-07 影像必须从同一设计版本生成** | Autodesk University 2026：AI 运动适合氛围，不适合精确几何与路径；设计保真优先时用建模动画 | 全部静帧/漫游/宣传片来自同一 .blend；未使用 AI 图 | media-checks, studio-gate XM-01/02 |

## 2. 研究中确认的失败与限制
- 机构官网是自述/营销，不是独立评价；本轮未取得任何机构的内部流程文件、完整图纸或成片 EDL。
- 中国大陆规范（GB 50352/50016/50763/50222 等）本轮只作为“需专业核对”的引用，未做条文级审查。
- AI 图像/视频：本轮**未尝试**（Alpha04 已记录缺少 Google Gemini API key 的阻塞），因此没有 AI 路线结论。
- 本轮**没有真实客户、真实场地、真实预算**；所有条件是合成假设。

## 3. 模型能力（本轮实际可用性）
- 请求的 DeepSeek V4.1 Max High / Flash High **在本 Harness 中不可用**。
- `list_subagent_models` 返回的唯一授权路由是 `minimax-m4 / MiniMax-M4`，且未公布推理等级（no advertised reasoning efforts）。
- 因此 Experiment A 的“Max vs Flash”模型维度 **BLOCKED_BY_EXTERNAL_DEPENDENCY**。本轮改为**同一模型、两个独立上下文**的独立设计对照 + 盲评流程，用于测量独立性与自洽性，而非模型强弱。
- 主会话模型：MiniMax-M4（由会话系统记录）。所有设计决策、脚本与自评均由该模型完成；本报告不声称使用了更强模型。
- 视觉核验：主模型不能直接读图，本轮通过 `modlens_read_image` 视觉桥接工具检查图纸/渲染；这是工具辅助，不是人类或专业评审。

## 4. 本轮未解决
- 设计深度仍不足以通过 L2：缺节点/材料样板/成本/工程审查/专业评审。
- 无真实运营数据、无客户、无预算；D-01 方案再平衡需 Human 确认。
- 无独立第三方评审；盲评只在模型自评体系内进行。
