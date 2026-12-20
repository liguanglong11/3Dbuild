import { mkdtempSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { importLegacyVena } from '../src/legacy-vena.mjs'

export const MBP_DIR = dirname(fileURLToPath(import.meta.url))
export const REPO = join(MBP_DIR, '..', '..')
export const LEGACY = join(REPO, '交接包', '维纳乐园_园区规格.json')

let base = null
export function venaBase() {
  if (!base) {
    base = mkdtempSync(join(tmpdir(), 'mbp-a1-base-'))
    importLegacyVena({ specPath: LEGACY, outDir: base, reportPath: join(base, '..', 'maibuild-a1-report.json') })
  }
  return base
}
export function copyBase(label = 'test') {
  const dst = mkdtempSync(join(tmpdir(), 'mbp-a1-' + label + '-'))
  cpSync(venaBase(), dst, { recursive: true })
  return dst
}
export function tempDir(label = 'test') { return mkdtempSync(join(tmpdir(), 'mbp-a1-' + label + '-')) }
