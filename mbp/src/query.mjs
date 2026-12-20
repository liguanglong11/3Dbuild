// MBP A1 L0 + local query. Loading for query reads manifest + entities/relations
// + constraints ONLY. It never reads assets/blobs or derived analytics/images.
import { readFileSync, existsSync } from 'node:fs'
import { readManifest, readStateParts, l0Path, atomicWriteFile } from './store.mjs'

function getAt(obj, path) {
  let cur = obj
  for (const k of path.split('.')) { if (cur == null) return undefined; cur = cur[k] }
  return cur
}
function setAt(out, path, val) {
  const seg = path.split('.'); let cur = out
  for (let i = 0; i < seg.length - 1; i++) cur = (cur[seg[i]] ??= {})
  cur[seg[seg.length - 1]] = val
}
function project(entity, fields) {
  if (!fields || !fields.length) return entity
  const out = {}
  for (const f of fields) {
    if (f.includes('.')) { const v = getAt(entity, f); if (v !== undefined) setAt(out, f, v) }
    else if (entity[f] !== undefined) out[f] = entity[f]
  }
  return out
}

export class QueryIndex {
  constructor(manifest, entities, relations, constraints, reads = []) {
    this.manifest = manifest
    this.entities = entities
    this.relations = relations
    this.constraints = constraints
    this.reads = reads
    this.byId = new Map(entities.map((e) => [e.id, e]))
    this.byType = new Map()
    for (const e of entities) {
      if (!this.byType.has(e.type)) this.byType.set(e.type, [])
      this.byType.get(e.type).push(e.id)
    }
    this.containsChildren = new Map()
    this.containsParent = new Map()
    for (const r of relations) {
      if (r.kind !== 'contains') continue
      if (!this.containsChildren.has(r.from)) this.containsChildren.set(r.from, [])
      this.containsChildren.get(r.from).push(r.to)
      if (!this.containsParent.has(r.to)) this.containsParent.set(r.to, r.from)
    }
    this._ancestors = new Map()
  }
  ancestorsOf(id) {
    if (this._ancestors.has(id)) return this._ancestors.get(id)
    const out = []; let cur = id
    for (let n = 0; n < 24; n++) {
      cur = this.containsParent.get(cur)
      if (!cur) break
      out.push(cur)
    }
    this._ancestors.set(id, out)
    return out
  }
  _scopeMatches(e, f) {
    const anc = this.ancestorsOf(e.id).map((id) => this.byId.get(id)).filter(Boolean)
    if (f.type && e.type !== f.type) return false
    const matches = (type, value) => {
      if (value === undefined || value === null) return true
      const candidates = [e, ...anc].filter((x) => x.type === type)
      return candidates.some((x) => x.id === value || x.ref === value || x.name === value)
    }
    if (f.building !== undefined && !matches('building', f.building)) return false
    if (f.level !== undefined && !matches('level', f.level)) return false
    if (f.space !== undefined && !matches('space', f.space)) return false
    return true
  }
  query(filter = {}) {
    const { type, building, level, space, limit = 20, offset = 0, fields = null } = filter
    const lim = Math.max(1, Math.min(500, Number(limit) || 20))
    const off = Math.max(0, Number(offset) || 0)
    let ids = type ? (this.byType.get(type) || []) : this.entities.map((e) => e.id)
    const f = { type, building, level, space }
    const filtered = []
    for (const id of ids) {
      const e = this.byId.get(id)
      if (!e) continue
      if ((building !== undefined || level !== undefined || space !== undefined) && !this._scopeMatches(e, f)) continue
      filtered.push(e)
    }
    const page = filtered.slice(off, off + lim).map((e) => project(e, fields))
    const next = off + page.length
    return { items: page, total: filtered.length, limit: lim, offset: off, nextCursor: next < filtered.length ? String(next) : null }
  }
  get(id) { return this.byId.get(id) || null }
  catalog({ type, building, limit = 50, offset = 0 } = {}) {
    return this.query({ type, building, limit, offset, fields: ['id', 'type', 'name', 'ref'] })
  }
}

/** Read manifest + canonical parts (sharded or A1 single). Records exact file reads for audit. */
export function loadQueryIndex(dir) {
  const manifest = readManifest(dir)
  // Query load verifies aggregate logical part hashes + bucket membership + counts;
  // the stronger per-shard hash check is done by loadState/full verify (not duplicated here).
  const { parts, reads } = readStateParts(dir, manifest, { verify: true, collectReads: true, verifyShardHashes: false })
  return new QueryIndex(manifest, parts.entities, parts.relations, parts.constraints, ['manifest.json', ...reads])
}

export function buildL0(index) {
  const buildings = (index.byType.get('building') || []).map((id) => index.byId.get(id))
  const levels = (index.byType.get('level') || []).map((id) => index.byId.get(id))
  const spaces = (index.byType.get('space') || []).map((id) => index.byId.get(id))
  const props = (index.byType.get('prop') || []).map((id) => index.byId.get(id))
  const byBuilding = new Map()
  for (const b of buildings) byBuilding.set(b.id, { id: b.id, ref: b.ref, name: b.name, levels: [], spaceCount: 0, propCount: 0 })
  for (const l of levels) {
    const bid = index.ancestorsOf(l.id).find((id) => index.byId.get(id)?.type === 'building')
    const target = bid && byBuilding.get(bid)
    if (target) target.levels.push({ id: l.id, ref: l.ref, name: l.name, index: l.attrs?.['名称'] ?? null })
  }
  for (const s of spaces) {
    const bid = index.ancestorsOf(s.id).find((id) => index.byId.get(id)?.type === 'building')
    if (bid && byBuilding.has(bid)) byBuilding.get(bid).spaceCount++
  }
  for (const p of props) {
    const bid = index.ancestorsOf(p.id).find((id) => index.byId.get(id)?.type === 'building')
    if (bid && byBuilding.has(bid)) byBuilding.get(bid).propCount++
  }
  return {
    schema: 'mbp.l0/0.1', projectId: index.manifest.projectId, projectName: index.manifest.projectName,
    revision: index.manifest.revision, stats: index.manifest.stats,
    outline: { buildings: buildings.map((b) => byBuilding.get(b.id)) },
  }
}

export function writeL0(dir, index = loadQueryIndex(dir)) {
  const l0 = buildL0(index)
  atomicWriteFile(l0Path(dir), JSON.stringify(l0, null, 2) + '\n')
  return l0
}

/** L0-only load: reads manifest.json + derived/l0.json, never any entity/asset part. */
export function loadL0(dir) {
  const reads = ['manifest.json']
  const manifest = readManifest(dir)
  const f = l0Path(dir)
  if (!existsSync(f)) throw new Error('derived/l0.json missing; run writeL0')
  reads.push('derived/l0.json')
  const l0 = JSON.parse(readFileSync(f, 'utf8'))
  if (l0.revision !== manifest.revision) throw new Error('L0 revision stale; rebuild required')
  return { l0, reads }
}

export function summaryFromL0(l0) {
  return {
    projectId: l0.projectId, projectName: l0.projectName, revision: l0.revision,
    stats: l0.stats,
    outline: l0.outline,
  }
}
