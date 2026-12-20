# A3_1S_OPERATIONS — 最小领域操作与 MBP 事务接线

> **round08 更正**：操作 input 是 172（`entity.delete 39 + entity.create 46 + constraint.add 7 + relation.add 80`）。`relationsRemoved=39` 是 `entity.delete cascade:true` 的派生效果，不是 input op。`changed` 不是 operation manifest。新证据/解释：`../A3-1S-FINDINGS-RESOLUTION_2026-12-20/A3_1S_F01_OPERATION_COUNTS.md`。
>
> 实现：`mbp/src/design-ops.mjs`、`mbp/examples/a3-1s/scenario.mjs`、`build-a3-1s.mjs`、`op-ledger.mjs`。
> 测试：`16_design_e2e.test.mjs`（9）。**没有**实施 MCP/公开 Agent API；这些是内部函数 + CLI/示例脚本。

## 1. 操作设计原则

AI 提交的是**结构化计划**：每个值、坐标、关系、来源都可检查。不是"给 LLM 一个写 JSON 的 prompt 直接覆盖文件"。
`designPlan(state, 'A'|'B')` 返回的 plan（JSON 等价）是结构化 intent；`compilePlan(state, plan)` 把它编译为普通 MOP `ops`，
再走已经接受的：

```
propose → (approve if required) → commit → [revert]
```

- 所有变更都绑定 `baseRevision`；`propose` 先在内存 overlay 上 `applyOps` + `validateProject`。
- `validateProject` 现在包含 `validateDesignProject`：结构错误或硬约束 FAIL → `E_VALIDATION`，preview 不写，HEAD 不变。
- 方案 A/B 从同一个 `rev_5bf43b0d…` 的**两个独立副本**产生；没有覆盖生产 JSON。
- `propose` 记录 `actor='agent:deepseek-harness-a3-1s'`、intent、previewDigest、scope；commit 写 changeset/tx/event。
- 本次 build 的 proposal 为 **172 input ops / 1 preview / 1 commit**（每方案；`entity.delete 39 + entity.create 46 + constraint.add 7 + relation.add 80`）。因为含 39 个 `entity.delete`（且 >100 ops），
  `requiresApproval=true`；自动化 build 调用了 `approve`（approver = 同一任务 actor）。**这是协议层面的 approval 记录，
  不是 Human 审批**；Human 最终 acceptance 尚未发生，不能假称已发生。

## 2. 领域操作（builder 清单）

`mbp/src/design-ops.mjs` 都是纯函数（无 IO，返回 MOP op）：

| builder | 作用 | 实际 op |
|---|---|---|
| `metaCreateOps`, `programCreateOps` | 创建 design_meta / program_requirement entity | `entity.create` |
| `constraintCreateOps` | 增加约束定义 | `constraint.add` |
| `zoneCreateOps(zone,{spaceId,programId})` | 新建 zone + 两个关系 | `entity.create` + `relation.add located_in` + `relation.add implements` |
| `zoneSetGeometryOps(id,geometry)` | 调整 zone 几何（面积由几何重算） | `entity.update` |
| `zoneReassignOps(id,{oldProgramId,newProgramId})` | 改 zone 功能关系（不复制 attrs id） | relation remove/add |
| `propCreateOps(prop,{spaceId,zoneId})` | 新陈设 + 空间 contain + zone 归属 | entity.create + 2×relation.add |
| `propSetZoneOps(propId,{oldZoneId,newZoneId})` | 修改 zone 归属 | relation remove/add |
| `propMoveOps(propId,position,rotationDeg)` | 移动/旋转（transform） | `entity.move` |
| `propRotateOps(propId,rotationDeg)` | 原地旋转 | `entity.update transform.rotationDeg` |
| `propDeleteOps(propId)` | 删除本轮/既有陈设（cascade 清理关系；可 revert） | `entity.delete cascade:true` |
| `propRestoreOps(propRecord,{spaceId,zoneId})` | 用保存的完整 record 恢复被删除的陈设 | entity.create + relations |
| `zoneDeleteOps(zoneId)` | 删除 zone（cascade） | `entity.delete cascade:true` |

这些 operation 是**语义化包装**，底下仍然是已接受的 MOP；没有另造写盘路径。
`compilePlan` 采用的顺序：删除 39 个旧陈设 → meta → 5 programs → 7 constraints → 5 zones+relations → 35 new props+relations。

### 2.1 完整设计 intent 的规模（每方案）

- deleted entities: 39（旧 B1 1F 引擎陈设）
- created entities: 46（meta 1 + program 5 + zone 5 + prop 35）
- constraints added: 7
- relations added: 80（zone↔space 5、zone↔program 5、prop↔space 35、prop↔zone 35）
- **派生效果** relations removed: 39（旧 prop 的 contains/cascade；不是 input op）
- 总 input ops: **172**（46 created + 39 deleted + 7 constraints + 80 relation add）；`changeset.template` 保留全部 172 个 op；`changed.relationsRemoved=39` 是 effect，不能加到 op 计数里变211。round08 生成 `operation-ledger.json`（172条、ledger id 唯一）。
- round07 原修订（历史）：A `rev_5e0453ec…`；B `rev_177a20df…`。
- **round08（F-03 修正假设状态/来源之后）**：A `rev_5a0613cd27c6d18b04f26c41e8b68a6b93cef45d4c2ba132c6063cca013f68f2`；B `rev_423a340476a0e861e70726f586e2ed1cf642456f2e6dbb7da7b6f536eb021322`；新 evidence 见 `../A3-1S-FINDINGS-RESOLUTION_2026-12-20/evidence/`。
  （重复 build 同一 base 得同 revision；changeSet/preview/approval IDs 是审计随机 id，重跑不同）

## 3. 读取 / 查询（不需要新 API）

- `loadState(dir)` → manifest/entities/relations/constraints（A2-0 现有；revision cache）。
- `designView(state)` → 索引 programs/zones、按关系解析 space/program、floor spaces、floor props；不信任复制的 attrs id。
- `evaluateDesign(state)` → 返回 20 个 check 与 metrics（派生；不写盘）。
- `getEntityFromStorage`/QueryIndex 仍可用于单实体/查询；本切片直接读 `loadState` 足够小（1583→1590 entities）。
- 没有新增 MCP 工具/HTTP API；没有身份/权限系统。审计 actor 只是记录。

## 4. 事务真实流程与证据（本次 build）

| 阶段 | 实测结果 |
|---|---|
| base import | `rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2`；1583 ent/1657 rel/2 assets |
| A propose | previewId = `pv_…`（见 `evidence/option-a/preview.json`）；`requiresApproval=true`；predictedRevision = A rev |
| A approve | approver = `agent:deepseek-harness-a3-1s`（programmatic，不是 Human） |
| A commit | ok；revision = A rev；changesetId = `cs_…`；warnings=[]；tx committed |
| B propose/approve/commit | 同上；B rev |
| rollback probe | 复制 final 后 `revert` 该 changeset → revision **精确回 base**；entities 数恢复；revert changeset kind=revert + reverts=原 cs ID（审计） |
| invalid design probe | `propose` 前 zone 越界 → `E_VALIDATION`，HEAD 未变，无 preview 文件（test 16） |
| expired preview | `E_PREVIEW_EXPIRED`，HEAD 未变（test 16） |
| stale base | `E_STALE`，HEAD 未变（test 16） |
| A2-0 regression | 59 原测试全部通过；全包 → **86 pass / 0 fail** |

> 精确的 changeSet / preview / approval / revert IDs 在 `evidence/build-result.json`、`evidence/option-{a,b}/summary.json`；
> 因为 change IDs 随机，重跑会变。内容 revision 确定性一致。

## 5. 可执行入口

```bash
# 产生临时 base、两个 opt copy、真 commit、评估、回滚探针、报告
node mbp/examples/a3-1s/build-a3-1s.mjs --evidence 交接包/docs/A3-1S_2026-12-20/evidence
# 用现有 viewer 构建含 HUD + zone 薄片的 A/B 预览（不改 viewer.js）
node mbp/examples/a3-1s/build-previews.mjs --evidence 交接包/docs/A3-1S_2026-12-20/evidence
# 全部测试
node --test mbp/test/*.test.mjs
```

`build-a3-1s.mjs` 每次只在临时目录导入/复制；固定 evidence 文件是本次 build 的 snapshot；可在任意空 temp 重现。

## 6. 边界（不做/不能做）

- 没有自然语言→plan 的在线 LLM 调用：plan 由本任务 Agent 以可重复的代码/JSON 写定；它展示"AI 可通过原生操作完成"，但不等于验证了任意 LLM 的规划能力/幻觉率。
- 没有通用 Agent API/MCP；没有 UI 自动化操作；没有点击来改数据。
- 没有变更硬编码的 Vena 原始 JSON，不写 469 dirty，没有在生产上做任何 commit/revert。
- 没实现任意几何建模（墙/洞/布尔）、没有非矩形 zone；不能做结构/合规/施工。
- 没有跨用户身份/授权；`approve` 是记录级绑定（“agent actor”），不是认证。
