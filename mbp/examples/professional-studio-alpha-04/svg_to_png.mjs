import { chromium } from 'playwright'
import path from 'node:path'
const root=process.argv[2]; const b=await chromium.launch({headless:true}); const p=await b.newPage({viewport:{width:1600,height:860},deviceScaleFactor:1})
for (const [name,w,h] of [['plan-A',1600,860],['plan-B',1600,860],['site',1600,940],['section',1600,820]]) {
 const src=name==='site'?'site-analysis.svg':name==='section'?'section-long.svg':`${name}.svg`;
 await p.setViewportSize({width:w,height:h}); await p.goto('file://'+path.resolve(root,src)); await p.screenshot({path:path.join(process.argv[3],name+'.png')})
}
await b.close()
