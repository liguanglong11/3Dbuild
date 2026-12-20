// Deterministic audit ledger for a MOP operation list.
//
// IMPORTANT: MOP operations themselves have no id field. For audit only, this
// module assigns a stable ordinal "MOP-0001..." id from array position and
// records a content hash of the exact op JSON. It never mutates the ops and
// must not be used as a source of canonical identity.
import { createHash } from 'node:crypto'

export const OP_LEDGER_SCHEMA = 'mop-op-ledger/1'
const sha = (x) => createHash('sha256').update(x).digest('hex')
const inc = (obj, key) => { obj[key] = (obj[key] || 0) + 1 }

export function buildOperationLedger(ops) {
  if (!Array.isArray(ops)) throw new Error('buildOperationLedger requires an ops array')
  const entries = []
  const byOp = {}
  const createByType = {}
  const relationAddByKind = {}
  const ledgerIds = new Set()
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i]
    const ledgerId = `MOP-${String(i + 1).padStart(4, '0')}`
    if (ledgerIds.has(ledgerId)) throw new Error('duplicate ledgerId ' + ledgerId)
    ledgerIds.add(ledgerId)
    inc(byOp, op.op || '<missing>')
    const e = {
      sequence: i + 1, ledgerId, op: op.op,
      contentSha256: sha(JSON.stringify(op)),
    }
    if (op.op === 'entity.create') { e.entityId = op.entity?.id; e.entityType = op.entity?.type; inc(createByType, op.entity?.type || '<missing>') }
    else if (op.op === 'entity.delete') { e.entityId = op.id; e.cascade = op.cascade === true }
    else if (op.op === 'entity.update') { e.entityId = op.id; e.setFields = Object.keys(op.set || {}).sort() }
    else if (op.op === 'entity.move') { e.entityId = op.id; e.position = op.position; e.rotationDeg = op.rotationDeg }
    else if (op.op === 'relation.add' || op.op === 'relation.remove') { e.from = op.from; e.kind = op.kind; e.to = op.to; if (op.op === 'relation.add') inc(relationAddByKind, op.kind || '<missing>') }
    else if (op.op === 'constraint.add' || op.op === 'constraint.remove') { e.constraintId = op.op === 'constraint.add' ? op.constraint?.id : op.id; e.constraintKind = op.constraint?.kind || null }
    entries.push(e)
  }
  // `byOp` is mutually exclusive and exhaustive: sum(byOp) === ops.length.
  const byOpSum = Object.values(byOp).reduce((a, b) => a + b, 0)
  return {
    schema: OP_LEDGER_SCHEMA, total: ops.length, byOp, byOpSum,
    ledgerIdsUnique: ledgerIds.size === ops.length,
    contentHashesUnique: new Set(entries.map((e) => e.contentSha256)).size,
    createByType, relationAddByKind,
    entries,
    note: 'MOP ops have no id; ledgerId is a deterministic audit ordinal, not canonical identity.',
  }
}

/** Read counts from applyOps' diff (effects, not an input operation count). */
export function summarizeChangedEffects(diff) {
  return {
    created: diff.created?.length || 0,
    updated: diff.updated?.length || 0,
    deleted: diff.deleted?.length || 0,
    relationsAdded: diff.relationsAdded?.length || 0,
    relationsRemoved: diff.relationsRemoved?.length || 0,
    constraintChanges: diff.constraintChanges?.length || 0,
    constraintAdds: (diff.constraintChanges || []).filter((x) => x.action === 'add').length,
    constraintRemoves: (diff.constraintChanges || []).filter((x) => x.action === 'remove').length,
  }
}
