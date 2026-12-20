// New-process probe for F-Bench cold/warm checks. Prints one JSON line.
import { performance } from 'node:perf_hooks'
import { loadL0 } from '../src/query.mjs'
import { loadQueryIndex } from '../src/query.mjs'
const mode = process.argv[2], dir = process.argv[3]
if (mode === 'l0') {
  const t0 = performance.now(); const { l0 } = loadL0(dir); const ms = performance.now() - t0
  console.log(JSON.stringify({ mode, ms, uptimeMs: process.uptime() * 1000, bytes: Buffer.byteLength(JSON.stringify(l0)) }))
} else if (mode === 'query') {
  const a = performance.now(); const idx = loadQueryIndex(dir); const loadMs = performance.now() - a
  const b = performance.now(); const r = idx.query({ type: 'space', building: 'B1', limit: 20 }); const queryMs = performance.now() - b
  console.log(JSON.stringify({ mode, loadMs, queryMs, totalMs: loadMs + queryMs, uptimeMs: process.uptime() * 1000, count: r.total, bytes: Buffer.byteLength(JSON.stringify(r)) }))
} else {
  console.error('usage: probe.mjs l0|query <mbp-dir>'); process.exit(2)
}
