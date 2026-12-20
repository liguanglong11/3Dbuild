// A3-1S structured design operations. These are thin, deterministic builders for
// the existing MOP operation vocabulary. They do NOT write canonical files:
// callers must pass the returned ops through propose -> approve (if required)
// -> commit, and may revert the resulting changeset.
//
// Design intent is structured data. No natural-language text is accepted here;
// all numbers/ids come from a caller-supplied JSON plan.
import { validateEntity, validateRelation } from './validate.mjs'

function clone(x) { return structuredClone(x) }
export function entityCreate(entity) { return { op: 'entity.create', entity: clone(entity) } }
export function entityUpdate(id, set, unset = []) { return { op: 'entity.update', id, set: clone(set), ...(unset.length ? { unset: [...unset] } : {}) } }
export function entityDelete(id, cascade = true) { return { op: 'entity.delete', id, cascade } }
export function entityMove(id, position, rotationDeg) {
  if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) throw new Error('entityMove needs finite [x,y,z]')
  return { op: 'entity.move', id, position: [...position], ...(rotationDeg !== undefined ? { rotationDeg } : {}) }
}
export function relationAdd(from, kind, to, attrs) { return { op: 'relation.add', from, kind, to, ...(attrs ? { attrs: clone(attrs) } : {}) } }
export function relationRemove(from, kind, to) { return { op: 'relation.remove', from, kind, to } }
export function constraintAdd(constraint) { return { op: 'constraint.add', constraint: clone(constraint) } }
export function constraintRemove(id) { return { op: 'constraint.remove', id } }

export function metaCreateOps(meta) { return [entityCreate(meta)] }
export function programCreateOps(program) { return [entityCreate(program)] }
export function constraintCreateOps(constraint) { return [constraintAdd(constraint)] }

/** zone entity + located_in + implements relations. */
export function zoneCreateOps(zone, { spaceId, programId }) {
  if (!spaceId || !programId) throw new Error('zoneCreateOps requires spaceId and programId (relationship is canonical; not duplicated in attrs)')
  return [entityCreate(zone), relationAdd(zone.id, 'located_in', spaceId), relationAdd(zone.id, 'implements', programId)]
}

/** Adjust only the geometry of an existing zone; area is always recomputed from geometry. */
export function zoneSetGeometryOps(zoneId, geometry) { return [entityUpdate(zoneId, { geometry: clone(geometry) })] }

/** Change a zone's program implementation relation (old relation removed, new added). */
export function zoneReassignOps(zoneId, { oldProgramId, newProgramId }) {
  const ops = []
  if (oldProgramId) ops.push(relationRemove(zoneId, 'implements', oldProgramId))
  ops.push(relationAdd(zoneId, 'implements', newProgramId))
  return ops
}

export function zoneDeleteOps(zoneId) { return [entityDelete(zoneId, true)] }

/** New prop entity + space containment + optional zone membership. */
export function propCreateOps(prop, { spaceId, zoneId = null }) {
  if (!spaceId) throw new Error('propCreateOps requires spaceId')
  const ops = [entityCreate(prop), relationAdd(spaceId, 'contains', prop.id)]
  if (zoneId) ops.push(relationAdd(zoneId, 'zone_contains_prop', prop.id))
  return ops
}
export function propSetZoneOps(propId, { oldZoneId = null, newZoneId = null }) {
  const ops = []
  if (oldZoneId) ops.push(relationRemove(oldZoneId, 'zone_contains_prop', propId))
  if (newZoneId) ops.push(relationAdd(newZoneId, 'zone_contains_prop', propId))
  return ops
}
export function propMoveOps(propId, position, rotationDeg) { return [entityMove(propId, position, rotationDeg)] }
/** rotate in place: only the transform.rotationDeg field, no position change */
export function propRotateOps(propId, rotationDeg) { return [entityUpdate(propId, { 'transform.rotationDeg': rotationDeg })] }
export function propDeleteOps(propId) { return [entityDelete(propId, true)] }
/** Restore a previously removed prop from a saved record (same id, explicit provenance may be updated by caller). */
export function propRestoreOps(propRecord, { spaceId, zoneId = null }) {
  const p = clone(propRecord)
  const ops = [entityCreate(p), relationAdd(spaceId, 'contains', p.id)]
  if (zoneId) ops.push(relationAdd(zoneId, 'zone_contains_prop', p.id))
  return ops
}

/** Deterministic builder for a minimal A3-1S constraint definition. */
export function designConstraint({ id, kind, expr = {}, source, severity = 'hard', description, hard = true }) {
  return { id, kind, expr, attrs: { source, severity, description }, hard: !!hard }
}

/** Pre-flight builder: validates one candidate entity/relation before adding an op. */
export function assertEntityValid(entity) {
  const errs = validateEntity(entity)
  if (errs.length) throw new Error('invalid design entity: ' + errs.slice(0, 4).map((x) => x.path + ' ' + x.message).join('; '))
  return entity
}
export function assertRelationValid(rel) {
  const errs = validateRelation(rel)
  if (errs.length) throw new Error('invalid relation: ' + errs.map((x) => x.message).join('; '))
  return rel
}
