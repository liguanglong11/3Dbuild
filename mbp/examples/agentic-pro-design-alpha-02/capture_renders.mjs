import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const base='http://127.0.0.1:8765/generated/3d/viewer.html'
const out='交接包/docs/AGENTIC_PRO_DESIGN_ALPHA_02_2026-12-21/generated/renders'
mkdirSync(out,{recursive:true})
const shots=[
 ['existing-exterior','existing.glb','exterior'],
 ['A-exterior','A.glb','exterior'],['B-exterior','B.glb','exterior'],
 ['A-south','A.glb','south'],['B-south','B.glb','south'],
 ['A-aerial','A.glb','aerial'],['B-aerial','B.glb','aerial'],
 ['A-interior','A.glb','interiorA'],['B-interior','B.glb','interiorB'],
 ['A-reading','A.glb','reading'],['A-tea','A.glb','tea'],['B-east','B.glb','east']
]
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']})
const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1})
for (const [name,model,view] of shots) {
 const url=`${base}?model=${model}&view=${view}`
 await page.goto(url,{waitUntil:'load'})
 try { await page.waitForFunction(()=>window.__ready===true||window.__error,{timeout:30000}) } catch(e){ console.error('timeout',name,await page.evaluate(()=>window.__error||'no ready')) }
 const err=await page.evaluate(()=>window.__error||null); if(err) console.log('ERR',name,err)
 await page.addStyleTag({content:'.bar,.tag{display:none!important}'})
 await page.waitForTimeout(700)
 await page.screenshot({path:`${out}/${name}.png`,fullPage:false})
 console.log('shot',name)
}
await browser.close()
