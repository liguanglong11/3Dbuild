# A3_1S_F01 — Operation 数量核对（已修正：172，不是 211）

> 对应审查问题 F-01（workbench 新 finding **A3-1S-F-06**）。
> 机器证据：`evidence/option-{a,b}/operation-ledger.json`、`operationAccounting`（build-result）、`changeset.ops`。
> 测试：`mbp/test/18_findings_resolution.test.mjs` 第1项。

## 1. 实际结果

**每个方案的实际 input ops = 172**（A/B 相同），由 `compilePlan` 生成并原样进入 preview/changeset：

| input op type | A | B | 互斥计数根据 |
|---|---:|---:|---|
| `entity.delete` | 39 | 39 | 旧 B1 1F 39 件引擎陈设，`cascade:true` |
| `entity.create` | 46 | 46 | design_meta 1 + program_requirement 5 + zone 5 + prop 35 |
| `constraint.add` | 7 | 7 | 7 种设计约束（coverage/zone含/zone不重叠/prop含/prop不重叠/入口净空/动线） |
| `relation.add` | 80 | 80 | located_in 5 + implements 5 + contains 35 + zone_contains_prop 35 |
| `entity.update` / `entity.move` / `entity.remove` | 0 | 0 | — |
| `relation.remove` | **0** | **0** | 没有独立 relation.remove input op |
| **合计** | **172** | **172** | 39+46+7+80=172 |

- ledger：`byOp` 精确为上述 4 类；`byOpSum=172`；`ledgerIdsUnique=true`；`contentHashesUnique=172`；
  172 条 entry 的 `ledgerId` 为 `MOP-0001…MOP-0172`（audit ordinal，不是 MOP 原生 id）。
- `changeset.ops`、`preview.ops` 均 172 条，与 `compilePlan`、`changeset.template` 内容一致（`opsEqualChangesetOps=true`）。
- **没有复合/嵌套 op**；没有隐藏 exclusion；无重复计数/漏计数。

## 2. 为什么原报告写出 211

`applyOps` 返回的 `diff`（提交后的 `changed`）是**效果集**：

| changed/effect | 数 | 与 op 的关系 |
|---|---:|---|
| created | 46 | 等于 46 个 `entity.create`（含 meta/program/zone/prop） |
| deleted | 39 | 等于 39 个 `entity.delete` |
| constraints added | 7 | 等于 7 个 `constraint.add` |
| relations added | 80 | 等于 80 个 `relation.add` |
| **relations removed** | **39** | **`entity.delete cascade:true` 自动移除旧陈设的 39 条 `space contains prop` 的派生效果；不是 ops 分类** |

- 错误加法：46+39+7+80+**39**=211。这等于把 effect 的 `relationsRemoved` 当成输入 operation 第 5 类。
- 正确互斥 op 计数：**46+39+7+80=172**；`changed` 的效果总数除以类型后，不能直接当 op 数。
- 测试验证：`operations` 中 `relation.remove`=0；base 中 39 条旧 prop `contains` relations；call `applyOps` 产生 `relationsRemoved=39`；
  46+39+7+80+39 作错误算术=211，与原始 op 长度172矛盾；用互斥分类 =172。

## 3. 原报告改正处

- `A3_1S_IMPLEMENTATION_REPORT.md`: “172 ops = … + 39 relation remove” → 改为仅 4 类；`relationsRemoved` 为 cascade effect。
- `A3_1S_OPERATIONS.md`: 总 ops 等式修正，增加“changed vs ops”口径。
- `A3_1S_E2E_TEST_REPORT.md`: 同样标注 `changed` 不是 op 数。
- 新增 `operation-ledger`、`operationAccounting`、`summarizeChangedEffects` 与测试（见 main report §8）。

**没有改任何实际 operations**（changeSet/preview 的 ops、顺序、内容都不变）；只修正了计数解释与审计产物。
