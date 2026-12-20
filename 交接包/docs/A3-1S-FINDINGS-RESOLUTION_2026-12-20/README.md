# A3-1S-FINDINGS-RESOLUTION · 2026-12-20

> Round **`3DBUILD-20261220-08`** · Findings Resolution / Verification · **HARNESS_REPORTED**
> 只处理 ChatGPT 对 A3-1S 的 4 项审查问题；**不代表 A3-1S 已被 ChatGPT 独立审查或 Human 接受**，不授权 A2-1/A2-2/A4。

## 先读

- **[A3_1S_FINDINGS_RESOLUTION_REPORT.md](A3_1S_FINDINGS_RESOLUTION_REPORT.md)** — 主报告：四项 finding 结果、op 数、路线/门洞、假设、39件分类、成本、证据复核、未决、建议。
- [A3_1S_F01_OPERATION_COUNTS.md](A3_1S_F01_OPERATION_COUNTS.md) — 172 vs 211 的解释（别把 changed relationsRemoved 当 op）。
- [A3_1S_F02_ROUTES_AND_DOORS.md](A3_1S_F02_ROUTES_AND_DOORS.md) — 主要路线、门洞和通道分别计算；A/B 重算结果。
- [A3_1S_F03_REQUIREMENT_CONFIRMATION.md](A3_1S_F03_REQUIREMENT_CONFIRMATION.md) — 面积/容量假设与来源更正（AC-07 只含容量下限；面积区间为 A3-1S 自拟）。
- [A3_1S_F04_OLD_ASSET_REUSE.md](A3_1S_F04_OLD_ASSET_REUSE.md) — 39 件逐件分类 + A/B 对照 + 成本影响。
- [A3_1S_ROUND07_EVIDENCE_RECHECK.md](A3_1S_ROUND07_EVIDENCE_RECHECK.md) — round07 原证据复核（提交链、94/94、86 tests、回滚等）。

## 机器证据（`evidence/`）

- `build-result.json` — 本轮 A/B revisions、operationAccounting、rollback、cost
- `option-{a,b}/operation-ledger.json` — 172 条/方案，按 MOP 类型互斥分类，ledger id 唯一
- `option-{a,b}/validation.json` — 20 checks 新结果（A 10 PASS/3 NOT_VERIFIED/7 ASSUMPTION_BASED；B 11/2/7）
- `asset-reuse-review.json` — 39 件分类全字段
- `requirement-confirmation-checklist.json` — 16 项 Human 待确认
- `round07-recheck.json` / `round07-recheck-tests.tap` — 上轮证据独立复核与重跑
- `a31s-findings-resolution-tests.tap` — 本轮 91-test run
- `round08-files-sha256.json` — 本轮修改文件 SHA-256 清单

## 一句话结果

**已修正**：F-01 op 计数解释/证据；F-02 规则实现（逐主要路线、门/通道分离、未知门位 NOT_VERIFIED）；F-03 假设状态/来源归因；F-04 39 件分类。
**仍未解决**：跨房路线有 0.9m 门洞且门位未测（NOT_VERIFIED，需 Human 决策）；全部面积/容量目标未 Human 确认（且面积区间是 A3-1S 自拟）；39 件中 23 件可作下一阶段复用候选、16 件资料不足、0 件有明确不适用证据，是否允许复用需 Human。
**测试**：91/91 pass（原 86 + 新 5）；原 59/27 未修改继续通过。**无 CHATGPT_REVIEWED / HUMAN_ACCEPTED。**
