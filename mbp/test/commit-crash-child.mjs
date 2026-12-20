// test helper: commit a preview and optionally SIGKILL the process at a named stage.
import { commit } from '../src/ops.mjs'
const [dir, previewId, baseRevision, actor, crashAt] = process.argv.slice(2)
try {
  const r = commit(dir, { previewId, baseRevision, actor }, crashAt ? { crashAt } : {})
  process.stdout.write(JSON.stringify({ ok: true, revision: r.revision, changesetId: r.changesetId, warnings: r.warnings }) + '\n')
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, code: e.code, message: e.message }) + '\n')
}
