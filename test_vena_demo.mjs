import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
// 浏览器缓存默认用项目内的 .pw-browsers（迁移后不再依赖 /root 绝对路径与环境变量）
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.join(HERE, '.pw-browsers');
const { chromium } = await import('playwright');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const logs = [];
page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push('ERR: ' + m.text().slice(0,200)); });
await page.goto(pathToFileURL(path.join(HERE, '交接包/MAIBuild.html')).href);
await page.waitForTimeout(2500);
await page.click('#btn-demo').catch(()=>{});
await page.waitForTimeout(6000);
console.log('logs:', logs.slice(0,5));
console.log('status:', await page.evaluate(() => document.getElementById('status')?.textContent));
await browser.close();
