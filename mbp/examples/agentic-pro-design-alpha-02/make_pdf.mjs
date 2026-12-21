import { chromium } from 'playwright'
const browser=await chromium.launch({headless:true})
const page=await browser.newPage({viewport:{width:1600,height:1131}})
await page.goto('http://127.0.0.1:8765/portfolio.html',{waitUntil:'networkidle'})
await page.pdf({path:'交接包/docs/AGENTIC_PRO_DESIGN_ALPHA_02_2026-12-21/generated/design-book.pdf',format:'A4',landscape:true,printBackground:true,preferCSSPageSize:true})
await page.screenshot({path:'/tmp/a02_portfolio_cover.png'})
await browser.close()
