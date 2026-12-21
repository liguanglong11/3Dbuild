import { chromium } from 'playwright'
import path from 'node:path'
import { readdirSync } from 'node:fs'
const dir = process.argv[2], out = process.argv[3]
const b = await chromium.launch({ headless: true })
const p = await b.newPage({ viewport: { width: 1600, height: 1130 }, deviceScaleFactor: 1 })
for (const f of readdirSync(dir).filter(x => x.endsWith('.svg')).sort()) {
  await p.goto('file://' + path.resolve(dir, f))
  await p.screenshot({ path: path.join(out, f.replace('.svg', '.png')) })
}
await b.close()
console.log('png done')
