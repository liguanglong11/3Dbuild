import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { venaBase, LEGACY, tempDir } from './helpers.mjs'
import { importLegacyVena } from '../src/legacy-vena.mjs'
import { loadState, readManifest } from '../src/store.mjs'
import { loadL0 } from '../src/query.mjs'

test('legacy import is read-only, complete per declared mapping, and deterministic', () => {
  const before = readFileSync(LEGACY); const beforeSha = createHash('sha256').update(before).digest('hex')
  const base = venaBase()
  const after = readFileSync(LEGACY)
  assert.equal(createHash('sha256').update(after).digest('hex'), beforeSha)
  assert.equal(after.length, before.length)

  const s = loadState(base)
  assert.equal(s.entities.length, 1583)
  assert.equal(s.relations.length, 1657)
  assert.equal(s.manifest.assets.length, 2)
  assert.deepEqual(s.manifest.stats.byType, {
    building: 9, config: 5, level: 17, material: 22, opening: 129,
    prop: 1337, site: 1, space: 51, template: 12,
  })
  assert.equal(s.manifest.meta.legacySource.sha256, beforeSha)
  assert.equal(s.manifest.meta.legacySource.bytes, 3695082)

  const report = JSON.parse(readFileSync(join(base, '..', 'maibuild-a1-report.json'), 'utf8'))
  assert.equal(report.summary.entities, 1583)
  assert.equal(report.mapping.pathToIdDigest, 'sha256:73f3799c713673cc84f760dbc2af5eab18314d25efbf301f51ab9e3ce1f14575')
  assert.equal(report.targetRevision, s.manifest.revision)
  assert.equal(report.summary.duplicateLegacyIdRows, 703)
  assert.equal(report.summary.duplicateLegacyIdGroups, 237)
  assert.equal(report.summary.legacyIdUnique, 634)
  assert.equal(report.summary.legacyIdRows, 1337)
  assert.equal(report.summary.derivedFieldsSkipped.room__layerCy, 42)
  assert.equal(report.summary.derivedFieldsSkipped.room__corr, 42)
  assert.equal(report.summary.embeddedBase64Extracted, 2)
  assert.equal(report.summary.unmatchedOpenings, 15)
  assert.ok(report.issues.some((i) => i.kind === 'AMBIGUOUS_LEGACY_ID' && i.count === 703))
  assert.equal(report.unmapped.length, 0)
  assert.equal(report.losses.length, 0)

  // Two independent imports of the same source must have the same content revision.
  const d2 = tempDir('vena2')
  const r2 = importLegacyVena({ specPath: LEGACY, outDir: d2, sourcePath: LEGACY })
  assert.equal(r2.store.manifest.revision, s.manifest.revision)
  assert.equal(r2.report.mapping.pathToIdDigest, report.mapping.pathToIdDigest)
  assert.equal(statSync(LEGACY).size, 3695082)
})

test('legacy mapping preserves source pointers, legacyId, asset references and L0', () => {
  const base = venaBase(); const s = loadState(base)
  const prop = s.entities.find((e) => e.id === 'vena.prop.B1.2.0.0')
  assert.ok(prop)
  assert.equal(prop.name, '青瓷梅瓶')
  assert.equal(prop.legacy.legacyId, 'p1-nhzs')
  assert.equal(prop.legacy.path, '/园区/建筑/B1/楼层/2/房间/0/摆件/0')
  assert.equal(prop.assets.length, 1)
  assert.equal(prop.assets[0].sha256, 'fde088bf1989c31fcb0433328e22c520c3308a740e0aeb07206e45a6201298bd')
  assert.deepEqual(prop.transform.position.length, 3)

  const b1 = s.entities.find((e) => e.id === 'vena.building.B1')
  assert.equal(b1.ref, 'B1')
  assert.equal(b1.geometry.kind, 'polygon')

  assert.ok(s.manifest.storage, 'A2-0 default import should be sharded storage')
  const text = JSON.stringify(s.entities)
  assert.equal(text.includes('"base64":'), false)
  assert.ok(text.includes('"legacyId":"p1-nhzs"'))

  const l0 = loadL0(base)
  assert.equal(l0.l0.revision, s.manifest.revision)
  assert.equal(l0.l0.outline.buildings.length, 9)
  assert.equal(l0.l0.outline.buildings.find((x) => x.ref === 'B1').levels.length, 4)
})

test('import report identifies the floor-name ambiguity (2层 vs 二层) without silently remapping it', () => {
  const base = venaBase(); const s = loadState(base)
  const rec = JSON.parse(readFileSync(join(base, '..', 'maibuild-a1-report.json'), 'utf8'))
  const issue = rec.issues.find((i) => i.kind === 'UNMATCHED_OPENING')
  assert.ok(issue)
  assert.equal(issue.count, 15)
  assert.ok(issue.sample.some((x) => x.floor === '2层'))
  // No relation was invented; raw record still says 2层.
  const op = s.entities.find((e) => e.id === 'vena.opening.0034')
  assert.equal(op.attrs['楼层'], '2层')
  assert.equal(s.relations.filter((r) => r.kind === 'located_on' && r.from === op.id).length, 0)
})
