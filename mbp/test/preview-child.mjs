// test helper: approve / cancel / commit a preview in a separate process.
import { approve, cancelPreview, commit } from '../src/ops.mjs'
const [action, dir, previewId, p1, p2] = process.argv.slice(2)
try {
  let r
  if (action === 'approve') r = { approvalId: approve(dir, { previewId, approver: p1 || 'human:child' }).id }
  else if (action === 'cancel') r = { state: cancelPreview(dir, { previewId }).state }
  else if (action === 'commit') r = commit(dir, { previewId, baseRevision: p1, actor: p2 })
  else throw new Error('unknown action')
  process.stdout.write(JSON.stringify({ ok: true, ...r }) + '\n')
} catch (e) {
  process.stdout.write(JSON.stringify({ ok: false, code: e.code, message: e.message }) + '\n')
}
