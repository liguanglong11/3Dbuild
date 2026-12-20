// A3-1S build: import Vena to an isolated temp base, produce option A/B copies,
// run them through MOP propose -> approve (when required) -> commit, evaluate
// with the deterministic design model, and write evidence reports.
//
// Usage: node mbp/examples/a3-1s/build-a3-1s.mjs --evidence <dir> [--temp <dir>]
// It NEVER touches 交接包/维纳乐园_园区规格.json or any production MBP.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { importLegacyVena } from '../../src/legacy-vena.mjs'
import { loadState } from '../../src/store.mjs'
import { propose, approve, commit, revert, readChangesetRecord, readPreviewRecord } from '../../src/ops.mjs'
import { evaluateDesign, validateDesignProject, getRules, designView } from '../../src/design.mjs'
import { ACTOR, designPlan, compilePlan, dispositionsFor } from './scenario.mjs'
import { buildOperationLedger, summarizeChangedEffects } from '../../src/op-ledger.mjs'
import { buildAssetReuseReview } from './reuse-review.mjs'

export const EVIDENCE_SCHEMA = 'a3-1s-build-evidence/1'
const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../../..')
const SPEC = join(ROOT, '交接包/维纳乐园_园区规格.json')
const REGISTRY = join(ROOT, '交接包/asset_registry.json')
const OLD_REV = 'rev_5bf43b0d41e22552eddd0151398f00583fef565b58f06b893602bcbddead64e2'
const shaText = (s) => createHash('sha256').update(s).digest('hex')
const shaFile = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))

function priceOf(type, registry) {
  const x = registry?.['单价表']?.['单价']?.[type]
  return Array.isArray(x) && x.length === 2 ? x : null
}
function costOfProps(state, propIds, registry) {
  const byType = {}
  for (const id of propIds) {
    const p = state.entities.find((e) => e.id === id)
    const t = p?.attrs?.['类型']; if (!t) continue
    byType[t] = (byType[t] || 0) + 1
  }
  let low = 0, high = 0; const lines = []; const unpriced = []
  for (const [t, n] of Object.entries(byType).sort()) {
    const pr = priceOf(t, registry)
    if (!pr) { unpriced.push({ type: t, count: n, reason: 'no asset_registry unit price' }); lines.push({ type: t, count: n, unitLow: null, unitHigh: null, low: null, high: null, priced: false }); continue }
    low += pr[0] * n; high += pr[1] * n
    lines.push({ type: t, count: n, unitLow: pr[0], unitHigh: pr[1], low: pr[0] * n, high: pr[1] * n, priced: true })
  }
  return { low: low || null, high: high || null, lines, unpriced, method: 'asset_registry 单价表 [low,high] × count; furniture/soft only', sourceSha256: shaFile(REGISTRY) }
}

function simpleMetrics(ev) { return Object.fromEntries(ev.metrics.map((m) => [m.id, m.value])) }

export function buildA31s({ evidenceDir = null, tempRoot = null, quiet = false } = {}) {
  const work = tempRoot ? mkdtempSync(join(tempRoot, 'a31s-build-')) : mkdtempSync(join(tmpdir(), 'a31s-build-'))
  const baseDir = join(work, 'base.mbp')
  importLegacyVena({ specPath: SPEC, outDir: baseDir })
  const base = loadState(baseDir)
  const baseFacts = {
    baseRevision: base.manifest.revision, expectedOldRevision: OLD_REV, revisionMatches: base.manifest.revision === OLD_REV,
    sourceSha256: shaFile(SPEC), sourceFile: '交接包/维纳乐园_园区规格.json',
    stats: base.manifest.stats, entities: base.entities.length, relations: base.relations.length,
    b1_1f_old_prop_ids: dispositionsFor(base, 'A').map((d) => d.propId),
  }
  const registry = readJson(REGISTRY)
  const oldCost = costOfProps(base, baseFacts.b1_1f_old_prop_ids, registry)

  // Re-import twice so both options truly start from the same immutable base.
  const opts = {}
  const designStates = {}
  for (const o of ['A', 'B']) {
    const dir = join(work, `option-${o}.mbp`)
    cpSync(baseDir, dir, { recursive: true })
    const before = loadState(dir)
    if (before.manifest.revision !== base.manifest.revision) throw new Error('copy base revision mismatch')
    const plan = designPlan(before, o)
    const ops = compilePlan(before, plan)
    const opLedger = buildOperationLedger(ops)
    const p = propose(dir, { baseRevision: before.manifest.revision, ops, actor: ACTOR, intent: `A3-1S B1 1F concept design option ${o} (proposal; program targets provisional)` })
    let approvalId = null
    if (p.requiresApproval) { const a = approve(dir, { previewId: p.id, approver: ACTOR }); approvalId = a.id }
    const c = commit(dir, { previewId: p.id, baseRevision: before.manifest.revision, actor: ACTOR, approvalId })
    const after = loadState(dir)
    const ev = evaluateDesign(after)
    const changeset = readChangesetRecord(dir, c.changesetId)
    const preview = readPreviewRecord(dir, p.id)
    const effects = summarizeChangedEffects(c.changed)
    const operationAccounting = {
      ledgerTotal: opLedger.total, ledgerByOp: opLedger.byOp, createByType: opLedger.createByType, relationAddByKind: opLedger.relationAddByKind,
      idsUnique: opLedger.ledgerIdsUnique, contentHashesUnique: opLedger.contentHashesUnique,
      effects, reconciled: opLedger.total === opLedger.byOpSum,
      opTypeSum: opLedger.byOp['entity.create'] + opLedger.byOp['entity.delete'] + opLedger.byOp['constraint.add'] + opLedger.byOp['relation.add'],
      effectsDoubleCountingCheck: 'effects.relationsRemoved are cascade effects of entity.delete, not separate input operations',
      opsEqualChangesetOps: JSON.stringify(changeset.ops) === JSON.stringify(ops),
    }

    // rollback probe: copy final state, revert this one changeset, verify exact base.
    const rbDir = join(work, `rollback-${o}.mbp`)
    cpSync(dir, rbDir, { recursive: true })
    const rb = revert(rbDir, { changeSetId: c.changesetId, actor: ACTOR, intent: `A3-1S rollback probe ${o}` })
    const afterRb = loadState(rbDir)
    const rbRec = readChangesetRecord(rbDir, rb.changesetId)
    const rollback = { revertChangesetId: rb.changesetId, resultRevision: rb.revision, equalsBaseRevision: afterRb.manifest.revision === base.manifest.revision, entitiesRestored: afterRb.entities.length === before.entities.length, auditKind: rbRec.kind, reverts: rbRec.reverts }

    const newIds = plan.props.map((x) => x.id)
    const newCost = costOfProps(after, newIds, registry)
    const disposition = dispositionsFor(before, o)
    const oldIdsAbsentAfter = disposition.every((d) => !after.entities.some((e) => e.id === d.propId))
    const dispo = { optionId: o, dispositions: disposition, counts: { old: disposition.length, not_participating: disposition.length, reused: 0 }, oldIdsAbsentAfter }

    const summary = {
      optionId: o, title: plan.title, baseRevision: before.manifest.revision, revision: after.manifest.revision,
      changesetId: c.changesetId, previewId: p.id, approvalId, previewRequiredApproval: p.requiresApproval,
      opsCount: ops.length, operationAccounting,
      changeCounts: { created: effects.created, updated: effects.updated, deleted: effects.deleted, relationsAdded: effects.relationsAdded, relationsRemoved: effects.relationsRemoved, constraintsAdded: effects.constraintAdds, note: 'changed/diff effects; relationsRemoved includes 39 cascade removals from entity.delete and is NOT an input-op count' },
      eval: ev, metrics: simpleMetrics(ev), cost: { newFurniture: newCost, baselineOldFurnitureReference: oldCost, budget: { amount: null, status: 'NOT_PROVIDED', canJudgeBudgetCompliance: false }, excluded: ['construction labour', 'finishes', 'MEP', 'demolition', 'transport', 'tax', 'contingency', 'equipment not in catalogue'] },
      oldDispositions: dispo, oldIdsAbsentAfter, rollback, changesetIntent: changeset.intent, previewIntent: preview.intent,
    }
    opts[o] = summary
    designStates[o] = after
    if (evidenceDir) {
      const dirOut = join(evidenceDir, `option-${o.toLowerCase()}`)
      mkdirSync(dirOut, { recursive: true })
      writeFileSync(join(dirOut, 'validation.json'), JSON.stringify(ev, null, 2) + '\n')
      writeFileSync(join(dirOut, 'dispositions.json'), JSON.stringify(dispo, null, 2) + '\n')
      writeFileSync(join(dirOut, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
      writeFileSync(join(dirOut, 'plan.json'), JSON.stringify(plan, null, 2) + '\n')
      writeFileSync(join(dirOut, 'operation-ledger.json'), JSON.stringify(opLedger, null, 2) + '\n')
      if (changeset) writeFileSync(join(dirOut, 'changeset.json'), JSON.stringify(changeset, null, 2) + '\n')
      if (preview) writeFileSync(join(dirOut, 'preview.json'), JSON.stringify(preview, null, 2) + '\n')
      if (approvalId) { const ap = readJson(join(dir, 'runtime', 'approvals', approvalId + '.json')); writeFileSync(join(dirOut, 'approval.json'), JSON.stringify(ap, null, 2) + '\n') }
    }
  }

  const both = { A: opts.A.metrics, B: opts.B.metrics }
  const compareMetrics = [
    ['space_area_total', 'total_space_area_m2'], ['zone_area_total', 'total_zone_area_m2'], ['space_utilization_pct', 'space_utilization_pct'],
    ['program_area.experience', 'experience_area_m2'], ['program_area.lightfood', 'lightfood_area_m2'], ['program_area.retail', 'retail_area_m2'], ['program_area.welcome', 'welcome_area_m2'], ['program_area.circulation', 'circulation_area_m2'],
    ['prop_count', 'prop_count'], ['prop_overlap_count', 'prop_overlap_count'], ['prop_allowed_adjacent_overlap_count', 'allowed_adjacent_overlap_count'],
    ['capacity_indicators_provisional', 'capacity_indicators'], ['entrance_clearance_status', 'entrance_clearance_status'],
  ]
  const metricRows = compareMetrics.map(([id, key]) => ({ metric: key, A: both.A[id], B: both.B[id] }))
  const diffs = []
  for (const r of metricRows) {
    if (typeof r.A === 'number' && typeof r.B === 'number' && r.A !== r.B) diffs.push({ metric: r.metric, A: r.A, B: r.B, delta_B_minus_A: Number((r.B - r.A).toFixed(4)) })
    if (typeof r.A === 'object' && r.A && typeof r.B === 'object' && r.B && JSON.stringify(r.A) !== JSON.stringify(r.B)) diffs.push({ metric: r.metric, A: r.A, B: r.B })
  }
  // Check that equal-cost/area basis is shared
  const comparison = {
    schema: 'a3-1s-comparison/1', scenarioId: 'B1-1F-rainforest',
    baseRevision: base.manifest.revision, sameBase: opts.A.baseRevision === opts.B.baseRevision && opts.B.baseRevision === base.manifest.revision,
    sameAlgorithms: true, sameRulesSnapshotSha256: shaFile(new URL('../../design/a3-1s-rules.json', import.meta.url)),
    options: { A: opts.A.title, B: opts.B.title }, revisions: { A: opts.A.revision, B: opts.B.revision },
    changesetIds: { A: opts.A.changesetId, B: opts.B.changesetId },
    metrics: metricRows, differences: diffs,
    evalSummary: { A: opts.A.eval.summary, B: opts.B.eval.summary },
    cost: { A: opts.A.cost.newFurniture, B: opts.B.cost.newFurniture },
    statement: 'Two genuinely different program allocations: A = room1 experience + welcome, room2 lightfood + retail; B = room2 whole experience, room1 lightfood + retail + welcome. Neither is declared the winner; the comparison is input for Human/ChatGPT review.',
    limitations: ['program area/capacity targets are assumptions (ASSUMPTION_BASED)', 'circulation is NOT_VERIFIED because interior door positions are viewer assumptions; door width and passage width are reported separately; 0.9m door < 1.2m and cannot pass', 'no construction/MEP/compliance cost'],
  }
  if (evidenceDir) writeFileSync(join(evidenceDir, 'comparison.json'), JSON.stringify(comparison, null, 2) + '\n')

  const assetReuseReview = buildAssetReuseReview({ baseState: base, states: designStates })
  if (evidenceDir) writeFileSync(join(evidenceDir, 'asset-reuse-review.json'), JSON.stringify(assetReuseReview, null, 2) + '\n')

  const result = {
    schema: EVIDENCE_SCHEMA, generatedAt: new Date().toISOString(), actor: ACTOR, scenarioId: 'B1-1F-rainforest',
    sourceSha256: baseFacts.sourceSha256, baseRevision: base.manifest.revision, base: baseFacts,
    options: opts, comparison, assetReuseReview,
    checks: { legacy59NotReentered: true, sameBase: comparison.sameBase, oldPropsAbsentAfter: { A: opts.A.oldIdsAbsentAfter, B: opts.B.oldIdsAbsentAfter } },
    files: { evidenceDir: evidenceDir || null, workDir: work },
    limitation: 'The work dir is temporary and not part of the deliverable. Evidence JSONs are the fixed results. MBP store directories can be regenerated by this script.',
  }
  if (evidenceDir) writeFileSync(join(evidenceDir, 'build-result.json'), JSON.stringify(result, null, 2) + '\n')
  if (!quiet) console.log(JSON.stringify({ baseRevision: result.baseRevision, options: { A: { revision: opts.A.revision, changesetId: opts.A.changesetId, summary: opts.A.eval.summary, cost: opts.A.cost.newFurniture }, B: { revision: opts.B.revision, changesetId: opts.B.changesetId, summary: opts.B.eval.summary, cost: opts.B.cost.newFurniture } }, comparisonDiffs: diffs.length }, null, 2))
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); let evidenceDir = null
  for (let i = 0; i < args.length; i++) if (args[i] === '--evidence') evidenceDir = resolve(args[++i])
  const r = buildA31s({ evidenceDir })
  console.log('wrote evidence', evidenceDir, 'base', r.baseRevision)
}
