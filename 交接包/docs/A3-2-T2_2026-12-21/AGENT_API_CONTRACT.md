# A3-2-T2 experimental Agent Toolchain API contract

> Isolated-branch experiment only; **not product main/MCP/auth service**. Programmatic ES module interface (`openAgentToolchain` in `mbp/examples/a3-2-t2/agent-api.mjs`). All methods synchronous; throws structured errors or returns objects.

```js
const api = openAgentToolchain({dir, request, buildingFacts, actor, approver, canApprove})
```

## Response / error convention

Errors have `{code,message,hint,details}` and never count as success. Hints for key codes:

| code | hint |
|---|---|
| E_STALE | Reload `getProject()` and re-propose against current revision |
| E_VALIDATION | Inspect details; fix intent; nothing committed |
| E_APPROVAL_REQUIRED | Authorized approver must call `approvePreview`; retry commit with approvalId |
| E_PREVIEW_EXPIRED | re-propose |
| E_NO_CHANGE | change something or skip this revision |
| E_LOCKED | another writer; reload/retry |
| E_PREVIEW_NOT_FOUND / E_PREVIEW_STATE | getPreview / re-propose |
| E_CHANGESET_NOT_FOUND | getHistory to find IDs |

## Methods

### Read / query (no writes)
| method | signature / returns |
|---|---|
| `getProject()` | `{projectId,revision,stats,floorId,entranceOpeningId,requestId,requirementStatus}` |
| `getSpaces(floorId?)` | floor spaces `{id,name,geometry,area_m2}` |
| `queryObjects({type,idPrefix,where,limit})` | entities: id/type/name/attrs/geometry/transform |
| `queryRelations({from,to,kind,limit})` | relation records |
| `queryConstraints({idPrefix})` | constraint records (incl source/severity/expr) |
| `getDesignState()` | design summary/areas/capacity/checks |
| `getValidationReport()` | 25 checks + status histogram + provisional/capacity counters |
| `getHistory()` | events + change-set metadata |
| `getPreview(id)`, `getChangeset(id)` | raw preview/changeset records |
| `resourceUsage()` | rough project directory bytes + manifest stats |
| `explainError(e)` | `{code,message,hint,details}` |

### Design / solver / transactions
| method | signature / returns |
|---|---|
| `solveLayout()` | `{ok,candidateCount,selected[A,B],feasible,rejected,diagnostics}`; or `{ok:false,code:'E_LAYOUT_UNSAT',message,...}` |
| `intentFromCandidate(candidate,{baseRevision,revisionNote,title})` | structured `a3-2-t2-design-intent/1` |
| `compileIntentPreview(intent,{fromState?})` | `{ops,fullOps,opCount,fullOpCount,validation,semanticEqual}` (pure; no write) |
| `proposeIntent(intent,{intentText,baseRevision?})` | `{previewId,baseRevision,predictedRevision,opCount,requiresApproval,approvalReason}`; uses real `propose()` |
| `validatePreview(previewId)` | validation report of predicted state (no commit) |
| `approvePreview(previewId,{approver?})` | `{approvalId,approver,previewId}`; requires `canApprove=true` |
| `commitPreview(previewId,{baseRevision?,approvalId?})` | real MBP `commit()` result: `{revision,changeSetId,changed,warnings}` |
| `rollback(changeSetId)` | real MBP `revert()` result: current HEAD compensation changeset, previous revision returned |

### Reporting
| method | returns |
|---|---|
| `getCostReport(priceDoc,{priceDate,retrievedAt,sourceSha256})` | state-derived quantity/cost/report |
| `getPreview`, `getChangeset` | see above |
| `capabilities` getter | method-family list |

## Permission & transaction policy

- `actor` is recorded in the changeSet; `approver` is a separate experiment evaluator identity. `approvePreview` refuses when `canApprove` false (`E_FORBIDDEN`).
- Previews containing `entity.delete` or >100 ops have `requiresApproval=true`; commit requires an approval bound to previewId/digest/baseRevision/scope.
- `propose` checks `baseRevision` CAS under existing MBP lock; commits/rollbacks use journal/recovery. Two previews from same base → only first commit; second is E_STALE.
- Failed propose/commit leaves canonical state untouched; state is always content-revision identified.
- History/version chain is MBP `history/events.jsonl` + `history/changesets/*.json`; no rewriting old changesets.
- Write target = passed `dir` only (temporary copyBase project in this experiment). No production path, no network.

## Minimal usage example (what e2e did)

```js
const api = openAgentToolchain({dir: copyBase('a32t2-A'), request, buildingFacts})
const solved = api.solveLayout()
const intent = api.intentFromCandidate(solved.selected[0], {baseRevision: api.getProject().revision})
const p = api.proposeIntent(intent, {intentText: 'auto-layout experience-led'})
api.validatePreview(p.previewId)
const ap = api.approvePreview(p.previewId)               // only if p.requiresApproval
const c = api.commitPreview(p.previewId, {approvalId: ap.approvalId})
const report = api.getValidationReport()
const cost = api.getCostReport(priceDoc, {priceDate: null, retrievedAt: '2026-12-21'})
const change = parseChangeRequest('把 experience 的工位增加 2 个（至 10 个）')
const newIntent = api.intentFromCandidate(applySeatRequest(candidateA, change).candidate, {baseRevision:c.revision})
const p2 = api.proposeIntent(newIntent, {intentText: change.text}) // 7 ops, no approval
const c2 = api.commitPreview(p2.previewId)
api.rollback(c2.changeSetId)                              // returns exact previous revision
```
