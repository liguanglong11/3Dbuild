# A3-2 · Design Requirements & Site Data Assessment（2026-12-20）

> Assessment only · Round **3DBUILD-20261220-10** · **交付状态：SELF_REVIEW_PASS**
> 下一阶段实际启动：**BLOCKED_BY_HUMAN_DECISION**；现场测量：**BLOCKED_BY_EXTERNAL_DEPENDENCY**；开发：**NOT AUTHORIZED**。
> 等待 ChatGPT 独立审查与 Human 决策。未设置 CHATGPT_REVIEWED / HUMAN_ACCEPTED。

## 先读

- **[A3_2_ASSESSMENT_REPORT.md](A3_2_ASSESSMENT_REPORT.md)** — 完整评估报告（9 个必需章节、A/B符合性、Human决策、下一阶段授权边界）
- [A3_2_REQUIREMENTS_REGISTER.md](A3_2_REQUIREMENTS_REGISTER.md) — 61 项真实需求台账；JSON `evidence/requirements-register.json`
- [A3_2_SITE_DATA_GAPS.md](A3_2_SITE_DATA_GAPS.md) — 30 项现场缺口；JSON `evidence/site-data-gaps.json`
- [A3_2_AB_FIT_ANALYSIS.md](A3_2_AB_FIT_ANALYSIS.md) — 只读 A/B 符合性（不选赢家）；JSON `evidence/ab-fit-matrix.json`
- [A3_2_AI_DESIGN_ACCEPTANCE.md](A3_2_AI_DESIGN_ACCEPTANCE.md) — 下一阶段 8 项 AI 设计能力验收草案；JSON `evidence/ai-design-acceptance.json`
- [A3_2_HUMAN_DECISIONS.md](A3_2_HUMAN_DECISIONS.md) — 需要 Human 决策的事项

## 关键结论

- 61项需求：HUMAN_CONFIRMED 6 / SOURCE_VERIFIED 2 / PROPOSED_ASSUMPTION 17 / UNKNOWN 36
- 30项现场缺口：VERIFIED 4 / PARTIALLY_VERIFIED 6 / UNVERIFIED 4 / MISSING 16
- A/B 都只在自拟面积/容量阈值内；各自跨房主路线 NOT_VERIFIED；**不选赢家**
- 未修改 A/B、旧 Vena JSON、门墙结构、旧家具复用状态或 469 dirty；未开发/未启动下一阶段。
- 下一阶段建议：Human 先确认需求/预算/测试brief并授权现场测量，再另行授权 A3-2-T1 受控能力测试（8项验收）。


## 基线回归

本轮未改代码；既有 `node --test mbp/test/*.test.mjs` 重跑 97/97 pass。TAP：`evidence/a32-baseline-tests.tap`。
