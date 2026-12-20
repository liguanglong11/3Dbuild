#!/usr/bin/env node
// Small A1 CLI. It calls the same library functions tests use; no daemon, no MCP yet.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { importLegacyVena } from './legacy-vena.mjs'
import { loadQueryIndex, loadL0, summaryFromL0 } from './query.mjs'
import { loadStateFromDisk, readEvents, readManifest, getEntityFromStorage } from './store.mjs'
import { recoverPending, upgradeStorage, repartitionStorage } from './ops.mjs'

const argv = process.argv.slice(2)
const cmd = argv.shift()

function parseArgs(list) {
  const pos = []; const flags = {}
  for (let i = 0; i < list.length; i++) {
    if (list[i].startsWith('--')) {
      const k = list[i].slice(2); const v = (i + 1 < list.length && !list[i + 1].startsWith('--')) ? list[++i] : true
      flags[k] = v
    } else pos.push(list[i])
  }
  return { pos, flags }
}
const { pos, flags } = parseArgs(argv)
const out = (o) => process.stdout.write(JSON.stringify(o, null, 2) + '\n')
const opt = (k, d = undefined) => flags[k] === undefined ? d : flags[k]

function need(v, msg) { if (!v) { console.error(msg); process.exit(2) } }

switch (cmd) {
  case 'import-legacy': {
    need(pos[0] && pos[1], 'usage: import-legacy <old-spec.json> <new.mbp-dir> [--report <path>] [--project-id <id>]')
    const r = importLegacyVena({ specPath: resolve(pos[0]), outDir: resolve(pos[1]), reportPath: opt('report') ? resolve(opt('report')) : null, projectId: opt('project-id', 'vena-a1'), storageLayout: opt('storage-layout', 'sharded') })
    out({ ok: true, revision: r.store.manifest.revision, entities: r.store.manifest.stats.entities, relations: r.store.manifest.stats.relations, assets: r.store.manifest.assets.length, storage: r.store.manifest.storage?.layout || 'single' })
    break
  }
  case 'summary': {
    need(pos[0], 'usage: summary <mbp-dir>')
    const { l0 } = loadL0(resolve(pos[0])); out(summaryFromL0(l0)); break
  }
  case 'query': {
    need(pos[0], 'usage: query <mbp-dir> [--type T] [--building B1] [--level L] [--space S] [--limit N] [--offset N] [--fields id,name]')
    const idx = loadQueryIndex(resolve(pos[0]))
    const fields = opt('fields') ? String(opt('fields')).split(',').map((s) => s.trim()) : null
    out(idx.query({ type: opt('type'), building: opt('building'), level: opt('level'), space: opt('space'), limit: opt('limit', 20), offset: opt('offset', 0), fields }))
    break
  }
  case 'catalog': {
    need(pos[0], 'usage: catalog <mbp-dir> [--type building] [--building B1]')
    const idx = loadQueryIndex(resolve(pos[0])); out(idx.catalog({ type: opt('type'), building: opt('building'), limit: opt('limit', 50), offset: opt('offset', 0) })); break
  }
  case 'get': {
    need(pos[0] && pos[1], 'usage: get <mbp-dir> <entity-id>')
    const r = getEntityFromStorage(resolve(pos[0]), pos[1]); if (!r.entity) { console.error('not found'); process.exit(1) } out(r.entity); break
  }
  case 'history': {
    need(pos[0], 'usage: history <mbp-dir>')
    out({ revision: readManifest(resolve(pos[0])).revision, events: readEvents(resolve(pos[0])) }); break
  }
  case 'verify': {
    need(pos[0], 'usage: verify <mbp-dir>')
    const s = loadStateFromDisk(resolve(pos[0])); out({ ok: true, revision: s.manifest.revision, entities: s.entities.length, relations: s.relations.length, storage: s.manifest.storage?.layout || 'single' }); break
  }
  case 'recover': {
    need(pos[0], 'usage: recover <mbp-dir>')
    out({ results: recoverPending(resolve(pos[0])) }); break
  }
  case 'upgrade-storage': {
    need(pos[0], 'usage: upgrade-storage <mbp-dir>')
    out(upgradeStorage(resolve(pos[0]))); break
  }
  case 'repartition-storage': {
    need(pos[0] && opt('buckets'), 'usage: repartition-storage <mbp-dir> --buckets N')
    out(repartitionStorage(resolve(pos[0]), { bucketCount: Number(opt('buckets')) })); break
  }
  default:
    console.error('MBP A2-0 CLI: import-legacy | summary | query | catalog | get | history | verify | recover | upgrade-storage | repartition-storage')
    process.exit(cmd === '--help' || cmd === 'help' ? 0 : 2)
}
