import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..'); // 项目根（勿写死 /root 绝对路径）
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.join(ROOT, '.pw-browsers');
const { chromium } = await import('playwright');
// 浏览器缓存默认用项目内 .pw-browsers
const spec = fs.readFileSync(path.join(ROOT, '砚坪乐/out/砚坪乐_渲染器规格.json'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
const logs = [];
page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
page.on('console', m => logs.push(m.type() + ': ' + m.text().slice(0,300)));
await page.goto(pathToFileURL(path.join(ROOT, '交接包/MAIBuild.html')).href);
await page.waitForTimeout(2500);
await page.evaluate(([text]) => {
  const dt = new DataTransfer();
  dt.items.add(new File([text], '砚坪乐_渲染器规格.json', { type: 'application/json' }));
  window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
}, [spec]);
await page.waitForTimeout(8000);
const txt = await page.evaluate(() => document.body.innerText.slice(0, 400));
console.log('--- body ---'); console.log(txt);
console.log('--- logs ---'); logs.filter(l=>!l.includes('GL Driver')).slice(0,12).forEach(l => console.log(l));
await page.screenshot({path:'/tmp/renderer_test3.png'});
await browser.close();
