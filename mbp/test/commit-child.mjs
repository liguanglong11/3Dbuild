// test helper: one process attempts to commit a pre-built preview.
import { commit } from '../src/ops.mjs'
const [dir, previewId, baseRevision, actor] = process.argv.slice(2)
try {
  const r = commit(dir, { previewId, baseRevision, actor })
  process.stdout.write(JSON.stringify({ ok: true, revision: r.revision, changesetId: r.changesetId }) + '\n')
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, code: e.code, message: e.message }) + '\n')
}
