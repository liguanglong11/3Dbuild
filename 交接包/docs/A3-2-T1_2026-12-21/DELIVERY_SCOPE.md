# A3-2-T1 main 交付范围（不是实验代码合并）

- **main 只交付**：本目录的 12项报告、证据、JSON/HTML 预览、输入哈希、基线/复测评分与工具研究。
- **不在 main**：实验性代码 `mbp/examples/a3-2-t1/{harness,render,bridge}.mjs` 与 `mbp/test/20_a32t1_bridge.test.mjs` 只存在于 **分支 `a3-2-t1-exp`**（commit **`120a756e8efa4eb03f1b8b3c5acbd31addb73589`**, 基于 main `30e220f`; baseline tag `a3-2-t1-baseline` = `8d1820bb042b924db42e9c685535a1af4ff01f13`）。**没有合并到 main/正式产品线。**
- **main 也未收录 10 个大型原始 state/result 快照**（`evidence/**/state-*.json`、`incremental-state.json`、`incremental-result.json`，约11MB）以保持交付轻量；完整文件在 `a3-2-t1-exp` 同一路径。此处保留每个 state 的 evaluation、ops、增量摘要、rollback ops和评分，足以复算关键结论。`evidence/baseline_manifest.json` 中的 state hash 指向分支中的原文件。
- 复算新 state 可从 `blind_design.json` / `retest_design.json` + exp 分支的 harness/bridge 生成，示例命令见主报告 §13。
- 本轮没有改生产 Vena JSON、469 dirty、A/B、门墙结构、旧家具处置；没有生产部署或 review/accepted 状态。

**实验分支 URL**：https://github.com/liguanglong11/3Dbuild/tree/a3-2-t1-exp
**基线 commit**：https://github.com/liguanglong11/3Dbuild/commit/8d1820bb042b924db42e9c685535a1af4ff01f13
**升级 commit**：https://github.com/liguanglong11/3Dbuild/commit/120a756e8efa4eb03f1b8b3c5acbd31addb73589
