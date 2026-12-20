# A3_1S_ROUND07_EVIDENCE_RECHECK — 原始 A3-1S 交付证据独立复核

> 本轮只读复核（不修改 round07 evidence）。机器记录：`evidence/round07-recheck.json`。
> 重跑 TAP：`evidence/round07-recheck-tests.tap`。GitHub API 于 2026-12-20 只读查询。
> **不是 CHATGPT_REVIEWED / HUMAN_ACCEPTED。**

## 1. 提交链（纠正上一轮报告的口径）

基线指令给的是 `Implementation commit ddde1ce`、`Fixed commit 5de5ac4`。实际 git 祖先链：

```
6b73f85 (A3 Assessment 发布后 baseline)
  -> a700929 (A3-1S preflight)
  -> ddde1ce (A3-1S implementation: code/tests/docs/evidence)
  -> 4923e40 (round06 workbench record; round06 later not published)
  -> 5de5ac4 (round07 最终 fixed commit: only adds .gitattributes -diff + round06 files)
  -> f476858 (round07 workbench record)
  -> 328f5f7 (round07 HARNESS_REPORTED 发布记录)
```

- `6b73f85`、`ddde1ce` 都是 `5de5ac4` 的祖先（ancestor checks true）。
- **`5de5ac4` 的直接父是 `4923e40`，不是 `ddde1ce`**。所以“Implementation commit ddde1ce / Fixed commit 5de5ac4”的关系是“实现 commit 是 fixed 的祖先，中间还有 round06 workbench artifacts + .gitattributes”。上一轮报告相关说法含糊，这次明确。
- `git diff --name-only 5de5ac4 328f5f7 -- mbp` 为空 → **产品代码与测试自 fixed commit 到 main 发布记录未变**。本轮重跑测试（在 328f5f7 的隔离工作区）对应 `5de5ac4` 代码。
- `5de5ac4` 由 `git show -s --format=%P` = `4923e40…`；父链由 `git log` 记录在 round07-recheck.json。

## 2. Round07 / publication / 94 file hash

| 项 | 实测复核 |
|---|---|
| record `state/rounds/3DBUILD-20261220-07.json` | commit `5de5ac4…`，base `6b73f85`，mode delivery；publication commit `79e7285…`；`verified:true`; `files_verified:94` |
| status_history | 唯一状态 `HARNESS_REPORTED` at 2026-12-20T11:55:10Z；`report_hash dd731e…`；无 CHATGPT_REVIEWED/HUMAN_ACCEPTED |
| handoff tree | GitHub `git/trees/79e7285…?recursive=1` 列出 **94 handoff blobs**；本地 `git ls-tree -r f476858 handoff`（publish 前快照）94 个 blob object SHA 完全一致（mismatch=0, missing=0, extra=0） |
| 94 vs 95 | 328f5f7 提交后本地 handoff 有95（新增 `rounds/07/publication.json`）；remote 79e 时点的 handoff 文件是94。这解释了计数差；本地比较用 f476858（publish 前）而非 328f5f7。 |
| 上轮 preview/validation | tests17 4项重跑通过；preview data == round07 validation evidence；embedded spec B1 1F35 prop、no old39、其他楼层未变。未因本轮而重画 preview（old=round07）。 |

## 3. 测试重跑与对应 commit

- 命令：在 `/Users/wang/projects/3D建模`（当时 HEAD 328f5f7，`git status --short` 469 dirty；`git status --short mbp`=0）执行 `node --test mbp/test/*.test.mjs`。
- 结果：**86 tests / 86 pass / 0 fail**（~13.66s）。TAP `round07-recheck-tests.tap` sha256 `2bc216…`。原 round07 TAP sha256 `50fa47…`。
- 其中 59 A2-0 原 tests、27 A3-1S tests（14:7,15:7,16:9,17:4）；重跑通过。原 AI 前轮结果（86 pass）与此一致。
- no tests changed in round07; the "code at 328f5f7 == 5de5ac4" check in §1.

## 4. A/B 提交/回滚证据重放（从旧 evidence）

从 round07 `evidence/option-{a,b}/changeset.json` 的 `ops` 用 `applyOps(base, ops)` 重放：

- A → `rev_5e0453ec1e18de0a728ee4dde955fe936be56fdb00a78923d674af86968666f2` (**与 record 一致**)。
- B → `rev_177a20dfd71b7bd573126f6edaed29a2437018c69ea0fcad96bffa03bcd9ce6d` (**一致**)。
- base 同一个 `rev_5bf43b0d…`；changed 46 created/39 deleted/80 relationsAdded/39 relationsRemoved( cascade)/7 constraints.
- preview：`previewDigestOf(preview) == preview.previewDigest`；approval/changeset previewDigest 相同；
  preview.state consumed；preview.committedRevision=changeset.revision；preview.changeSetId=changeset.id；
  approval.previewId=preview.id；approval.id=changeset.approvalId。
- `requiresApproval=true`（39 deletes & >100 ops）；approval actor/approver = agent:deepseek-harness-a3-1s（程序审批，不是 Human；上轮已说明）。
- rollback（A/B）：`equalsBaseRevision=true`, `entitiesRestored=true`, `auditKind='revert'`, `reverts=原 changesetId`。来自 round07 evidence；见 round07 `evidence/build-result.json`。
- invalid / stale / expired：tests16 9项重跑通过；含 invalid zone E_VALIDATION、expired E_PREVIEW_EXPIRED、stale E_STALE、失败 HEAD不改、fresh commit/revert。不是口头声明。
- 数据污染：base old39 IDs absent after；A/B 只改各自副本；旧 JSON 未改；no old changeset mutated。原 evidence preview ops/changeset ops=172 same。
- 未发现相互矛盾；未发现需要补的 invalid/stale/expired 证据缺失（存在测试+通过）。

## 5. 保护数据

- 旧 JSON sha256 = `69c7f89b4510ed398c81d15ec46c1b7325794fb420bd9fe3b0651966cebc7566`（未变）。
- 原工作区 469 dirty（重跑时），**mbp下0 dirty**；未执行 reset/clean/覆盖。
- 未变更 A1/A2-0 产品语义；本轮只改 design/design-ops（及新增 ledger/reuse-review）——A2-0 59 tests still pass (full 91 this round). 
- Workbench round07 `publication 79e` 状态 verified；本轮的 round08 发布另记。
