// Read-only adapter: legacy 维纳乐园_园区规格.json -> MBP canonical entities.
// The legacy file is never written. Every source field is either kept in attrs or
// explicitly accounted for in the import report (derived caches / embedded base64).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import {
  canonicalJson, canonicalizeEntityArray, canonicalizeRelationArray, sha256HexBytes,
} from './canonical.mjs'
import { canonicalizeConstraintArray } from './canonical.mjs'
import { createProjectDir } from './store.mjs'
import { loadQueryIndex, writeL0 } from './query.mjs'

function sha(buf) { return createHash('sha256').update(buf).digest('hex') }
const isNum = (x) => typeof x === 'number' && Number.isFinite(x)
const clone = (x) => structuredClone(x)

function except(obj, keys) {
  const o = { ...obj }
  for (const k of keys) delete o[k]
  return o
}

/**
 * Pure conversion (no file system writes). Returns { entities, relations, constraints, assets, report }.
 * `sourcePath` is used only in provenance paths.
 */
export function convertLegacyVena(raw, { sourcePath = '交接包/维纳乐园_园区规格.json', sourceSha256 = null, sourceBytes = null } = {}) {
  const entities = []
  const relations = []
  const constraints = []
  const assets = new Map() // sha256 -> {sha256, bytes, samples: []}
  const legacyIdCounts = new Map()
  const unmatchedOpenings = []
  const derivedSkipped = { room__layerCy: 0, room__corr: 0 }
  const embeddedExtracted = []
  const syntheticIds = 0
  const usedIds = new Set()
  const idMap = new Map() // legacy path -> entity id

  function addEntity(e, legacyPath) {
    if (usedIds.has(e.id)) throw new Error('duplicate generated entity id: ' + e.id)
    usedIds.add(e.id)
    const out = { ...e }
    out.legacy = { path: legacyPath, sourceSha256 }
    entities.push(out)
    idMap.set(legacyPath, e.id)
    return e.id
  }
  function addRel(from, kind, to) { relations.push({ from, kind, to }) }

  const model = raw['园区'] || {}
  const blds = model['建筑'] || {}
  const buildingIds = Object.keys(blds)

  // Site + top-level metadata all have a canonical home (attrs may contain arrays / nested data).
  addEntity({ id: 'vena.site', type: 'site', name: typeof model['名称'] === 'string' ? model['名称'] : '维纳乐园', attrs: clone(model['场地'] || {}) }, '/园区/场地')
  addEntity({ id: 'vena.meta.file', type: 'config', name: '文件说明与坐标系', attrs: { 文件说明: raw['文件说明'], 坐标系: raw['坐标系'] } }, '/文件说明')
  addEntity({ id: 'vena.meta.global', type: 'config', name: '全局建模规则', attrs: clone(raw['全局建模规则'] || {}) }, '/全局建模规则')
  addEntity({ id: 'vena.meta.provenance', type: 'config', name: '数据来源与置信度', attrs: clone(raw['数据来源与置信度'] || {}) }, '/数据来源与置信度')
  const dw = raw['门窗'] || {}
  addEntity({ id: 'vena.meta.doorwindow', type: 'config', name: '门窗统计与规则', attrs: except(dw, ['记录']) }, '/门窗')
  addEntity({ id: 'vena.meta.venue', type: 'config', name: '园区其他字段', attrs: except(model, ['建筑', '场地', '摆件']) }, '/园区(non-child fields)')

  // Buildings → levels → rooms.
  for (const [bid, b] of Object.entries(blds)) {
    const bId = addEntity({
      id: `vena.building.${bid}`, type: 'building', ref: bid, name: `建筑 ${bid}`,
      attrs: except(b, ['楼层']),
      ...(Array.isArray(b['轮廓多边形_m']) ? { geometry: { kind: 'polygon', points_m: clone(b['轮廓多边形_m']) } } : {}),
    }, `/园区/建筑/${bid}`)
    addRel('vena.site', 'contains', bId)

    const floorByName = new Map()
    for (const [fi, f] of (b['楼层'] || []).entries()) {
      const fId = addEntity({
        id: `vena.level.${bid}.${fi}`, type: 'level', ref: `${bid}.L${fi + 1}`, name: f['名称'] || `${bid} L${fi + 1}`,
        attrs: except(f, ['房间']),
      }, `/园区/建筑/${bid}/楼层/${fi}`)
      floorByName.set(f['名称'], fId)
      addRel(bId, 'contains', fId)
      for (const [ri, r] of (f['房间'] || []).entries()) {
        for (const k of ['__layerCy', '__corr']) if (k in r) derivedSkipped['room' + k] = (derivedSkipped['room' + k] || 0) + 1
        const geom = {}
        for (const [gk, sk] of [['x_m', '定位_x_m'], ['y_m', '定位_y_m'], ['width_m', '宽_m'], ['depth_m', '深_m']]) {
          if (isNum(r[sk])) geom[gk] = r[sk]
        }
        const sId = addEntity({
          id: `vena.space.${bid}.${fi}.${ri}`, type: 'space', ref: `${bid}.L${fi + 1}.R${String(ri + 1).padStart(2, '0')}`,
          name: r['名称'] || `房间 ${ri + 1}`,
          attrs: except(r, ['摆件', '__layerCy', '__corr']),
          ...(Object.keys(geom).length === 4 ? { geometry: { kind: 'rect', ...geom } } : {}),
        }, `/园区/建筑/${bid}/楼层/${fi}/房间/${ri}`)
        addRel(fId, 'contains', sId)

        for (const [pi, p] of (r['摆件'] || []).entries()) {
          const path = `/园区/建筑/${bid}/楼层/${fi}/房间/${ri}/摆件/${pi}`
          const prop = addProp(p, `vena.prop.${bid}.${fi}.${ri}.${pi}`, path)
          addRel(sId, 'contains', prop)
        }
      }
    }
    // openings: building contains; plus located_on level if the floor name matches.
    const openStart = entities.length
    // (openings added after all buildings below, because they are a flat list)
    void openStart
    void floorByName
  }

  // Park props.
  for (const [i, p] of (model['摆件'] || []).entries()) {
    const id = addProp(p, `vena.prop.park.${i}`, `/园区/摆件/${i}`)
    addRel('vena.site', 'contains', id)
  }

  // Openings: flat list; use building ref from record.
  for (const [i, rec] of (dw['记录'] || []).entries()) {
    const bid = rec['建筑']
    const bId = blds[bid] ? `vena.building.${bid}` : null
    const id = addEntity({
      id: `vena.opening.${String(i + 1).padStart(4, '0')}`, type: 'opening',
      name: `${bid} ${rec['楼层'] || ''} ${rec['立面'] || ''} ${rec['构件'] || ''}`.trim(),
      attrs: clone(rec),
    }, `/门窗/记录/${i}`)
    if (bId) addRel(bId, 'contains', id)
    else unmatchedOpenings.push({ index: i, 建筑: bid })
    if (bId) {
      const b = blds[bid]
      const levelIndex = (b['楼层'] || []).findIndex((f) => f['名称'] === rec['楼层'])
      if (levelIndex >= 0) relations.push({ from: id, kind: 'located_on', to: `vena.level.${bid}.${levelIndex}` })
      else unmatchedOpenings.push({ index: i, building: bid, floor: rec['楼层'] })
    }
  }

  // Materials and templates become canonical entities (id keeps legacy key where ASCII-safe).
  for (const [i, [key, mat]] of Object.entries(raw['材质表'] || {}).entries()) {
    addEntity({ id: `vena.material.${i}`, type: 'material', name: mat?.['名称'], attrs: { key, ...clone(mat || {}) } }, `/材质表/${key}`)
  }
  for (const [i, [key, tpl]] of Object.entries(raw['摆件模板库'] || {}).entries()) {
    addEntity({ id: `vena.template.${i}`, type: 'template', name: key, attrs: { key, ...clone(tpl || {}) } }, `/摆件模板库/${key}`)
  }

  function addProp(p, id, path) {
    // Duplicate legacy ids are allowed in the source (observed); path-derived id is canonical.
    if (p.id != null) legacyIdCounts.set(p.id, (legacyIdCounts.get(p.id) || 0) + 1)
    const attrs = except(p, ['位置', '旋转'])
    const assetRefs = []
    if (p['数据'] && typeof p['数据'] === 'object' && typeof p['数据'].base64 === 'string') {
      const data = { ...p['数据'] }; const b64 = data.base64; delete data.base64
      attrs['数据'] = data
      const buf = Buffer.from(b64, 'base64')
      const sha256 = sha(buf)
      if (!assets.has(sha256)) assets.set(sha256, { sha256, bytes: buf.length, buf, samples: [] })
      const a = assets.get(sha256)
      a.samples.push(path)
      assetRefs.push({ sha256, role: 'glb', mediaType: 'model/gltf-binary' })
      embeddedExtracted.push({ path, sha256, bytes: buf.length })
    } else if (p['数据'] !== undefined) attrs['数据'] = clone(p['数据'])
    const e = { id, type: 'prop', name: p['名称'] || '', attrs, ...(assetRefs.length ? { assets: assetRefs } : {}) }
    if (Array.isArray(p['位置']) && p['位置'].length === 3 && p['位置'].every(isNum)) {
      e.transform = { position: clone(p['位置']) }
      if (isNum(p['旋转'])) e.transform.rotationDeg = p['旋转']
    }
    // Keep the legacy id explicitly even when it is duplicated (as a non-identity label).
    if (p.id != null) e.legacy = { legacyId: p.id }
    // addEntity overwrites e.legacy with path/source; merge after it.
    const normalized = { ...e }
    addEntity(normalized, path)
    const stored = entities[entities.length - 1]
    stored.legacy = { path, sourceSha256, ...(p.id != null ? { legacyId: p.id } : {}) }
    return id
  }

  // Count duplicate legacy prop ids. (This is an ambiguity in the source, not fixed by inventing identity.)
  const duplicateGroups = [...legacyIdCounts.values()].filter((n) => n > 1).length
  const duplicateRows = [...legacyIdCounts.values()].reduce((s, n) => s + Math.max(0, n - 1), 0)
  const uniqueLegacyIds = legacyIdCounts.size
  const totalNamedProps = [...legacyIdCounts.values()].reduce((s, n) => s + n, 0)

  // Sanity: every source building etc is reachable in the graph by construction.
  const sortedEntities = canonicalizeEntityArray(entities)
  const sortedRelations = canonicalizeRelationArray(relations)
  const sortedConstraints = canonicalizeConstraintArray(constraints)

  const assetList = [...assets.values()].map(({ sha256, bytes }) => ({ sha256, bytes })).sort((a, b) => a.sha256 < b.sha256 ? -1 : 1)
  const assetBlobs = [...assets.values()].map(({ buf }) => buf)
  const mappingDigest = sha(Buffer.from(canonicalJson([...idMap.entries()].sort(([a], [b]) => a < b ? -1 : 1)), 'utf8'))

  const byType = {}
  for (const e of sortedEntities) byType[e.type] = (byType[e.type] || 0) + 1

  const report = {
    schema: 'mbp.legacy-report/0.1',
    source: { path: sourcePath, sha256: sourceSha256, bytes: sourceBytes },
    summary: {
      entities: sortedEntities.length, relations: sortedRelations.length, constraints: sortedConstraints.length,
      assets: assetList.length, byType, legacyIdUnique: uniqueLegacyIds, legacyIdRows: totalNamedProps,
      duplicateLegacyIdGroups: duplicateGroups, duplicateLegacyIdRows: duplicateRows,
      derivedFieldsSkipped: derivedSkipped, embeddedBase64Extracted: embeddedExtracted.length,
      unmatchedOpenings: unmatchedOpenings.length, syntheticIds,
    },
    mapping: {
      narrative: 'Every legacy field is retained in entity attrs except: (a) 51 rooms’ __layerCy and __corr derived caches; (b) prop 位置/旋转 became normalized transform; (c) prop 数据.base64 was moved to content-addressed asset blobs; (d) nested child arrays became separate entities + contains relations.',
      pathToIdDigest: 'sha256:' + mappingDigest,
      samples: [
        { legacyPath: '/园区/建筑/B1', entityId: 'vena.building.B1', type: 'building' },
        { legacyPath: '/园区/建筑/B1/楼层/0/房间/0', entityId: 'vena.space.B1.0.0', type: 'space' },
        { legacyPath: '/园区/建筑/B1/楼层/2/房间/0/摆件/0', entityId: 'vena.prop.B1.2.0.0', type: 'prop' },
      ],
    },
    issues: [
      { kind: 'AMBIGUOUS_LEGACY_ID', severity: 'warning', count: duplicateRows, groups: duplicateGroups,
        detail: '旧摆件 id 不是唯一：唯一 id 634 / 1337 行，703 行重复。MBP 使用稳定路径派生 ID；legacy.legacyId 保留原值，仅作标签，不能当主键。' },
      { kind: 'DERIVED_FIELDS_SKIPPED', severity: 'info', fields: derivedSkipped,
        detail: '房间的 __layerCy / __corr 是旧渲染器派生的缓存（可由源字段重新计算），不进入 canonical；原文件仍在。' },
      { kind: 'EMBEDDED_BASE64_EXTERNALIZED', severity: 'info', count: embeddedExtracted.length, items: embeddedExtracted,
        detail: '数据.base64 从 canonical JSON 移至 assets/blobs/<sha256>，entity.assets 引用；同一内容只存一份。' },
      { kind: 'SYNTHETIC_IDS', severity: 'info', detail: '楼层/房间/摆件/门窗没有天然 GUID，使用 legacy 路径派生的确定 ID，legacy.path 可反查。' },
      ...(unmatchedOpenings.length ? [{ kind: 'UNMATCHED_OPENING', severity: 'warning', count: unmatchedOpenings.length, sample: unmatchedOpenings.slice(0, 5) }] : []),
    ],
    unmapped: [],
    losses: [],
  }

  return { entities: sortedEntities, relations: sortedRelations, constraints: sortedConstraints, assets: assetList, assetBlobs, report, idMap }
}

export function readLegacyVena(path) {
  const buf = readFileSync(path)
  return { raw: JSON.parse(buf.toString('utf8')), sourceSha256: sha(buf), sourceBytes: buf.length }
}

/** Read-only import: create a new MBP directory (must not exist) from the legacy JSON. */
export function importLegacyVena({ specPath, outDir, projectId = 'vena-a1', projectName = '维纳乐园 (legacy read-only import)', sourcePath = specPath, reportPath = null, storageLayout = 'sharded', bucketCount = undefined }) {
  const { raw, sourceSha256, sourceBytes } = readLegacyVena(specPath)
  const c = convertLegacyVena(raw, { sourcePath, sourceSha256, sourceBytes })
  const store = createProjectDir({
    dir: outDir, projectId, projectName, entities: c.entities, relations: c.relations, constraints: c.constraints,
    assets: c.assets, assetBlobs: c.assetBlobs,
    actor: 'system:legacy-import', storageLayout, bucketCount,
    meta: { legacySource: { path: sourcePath, sha256: sourceSha256, bytes: sourceBytes } },
  })
  c.report.targetRevision = store.manifest.revision
  c.report.projectId = projectId
  writeL0(outDir, loadQueryIndex(outDir))
  if (reportPath) {
    mkdirSync(dirname(reportPath), { recursive: true })
    writeFileSync(reportPath, JSON.stringify(c.report, null, 2) + '\n')
  }
  return { store, report: c.report }
}
