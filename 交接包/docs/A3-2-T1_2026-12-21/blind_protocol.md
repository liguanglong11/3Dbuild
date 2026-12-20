# A3-2-T1 blind protocol（冻结）

## 允许输入
- `inputs/blind_brief.md`（测试 brief；所有经营数值是 PROPOSED_TEST_ASSUMPTION，不冒充 Human-confirmed）
- `inputs/building-facts.json`（从原始 Vena legacy spec + rules preflight + raw catalog 提取；source sha 69c7…7566；含 39旧陈设 raw records）
- `inputs/unit-prices.json`（原始 asset_registry 静态价表；2026-12-21 在 baseline v1.1 工具升级前补入；只有价格，无方案答案）

## 禁止输入/禁止读取
- 任何 A3-1S/A3-2 方案的布局、参数、家具配置、verification、final story、A/B plan。
- 只能继承失败经验（门洞0.9m、结构缺失、旧家具尺寸/来源问题等），不得继承设计答案。
- 独立子 agent `blind-designer` 只读 `/tmp/a3-2-t1-blind/inputs/`；无网络；没有给仓库路径；之后仅允许一项 cost-only 更正读取 `unit-prices.json`。

## 过程
1. 独立盲测：2 options + 1 iteration A→A-v2；输出 blind_design.json（hash 记录）。
2. Evaluator Harness 编译到 current MBP design schema; checks from `evaluateDesign`; no A3-1S layout reused (the scaffold uses current program/constraint schema; output blind zones/props only).
3. baseline v1.1 cost-only addendum：原价表+原 props 数量重算；不改几何/数量/位置。
4. 基线固定（此目录 + baseline commit）：升级前保存；不事后修改。
5. 升级：仅在隔离 branch `a3-2-t1-exp` 的实验性代码；之后同 briefing/inputs 重测（Stage R）。
6. 盲测限制：同一模型家族/同 Harness 生态；不是组织级盲法；不宣称人类独立设计；独立只指独立上下文与输入隔离，subject to tool logs。无现场测量。

## 测试任务缺陷（已记录，不当设计成功）
- 初始 brief 未包含现有 asset_registry 价表：baseline v1.1 补正；该缺陷根因分类为 "8. 测试任务/验收标准缺陷"。
- 盲测未给 Agent API/自动化预检；这些被记录为工具/接口缺口，而不是把全部低分归咎 Agent。
