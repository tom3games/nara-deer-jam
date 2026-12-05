import '../mute-auto.mjs'
import { chromium } from 'playwright'
const [url, out, w = 390, h = 844, ready = 'true'] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await b.newPage({ viewport: { width: +w, height: +h } })
p.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text()) }); p.on('pageerror', e => console.log('PAGEERR', e.message))
await p.goto(url); await p.waitForFunction(ready, null, { timeout: 30000 }).catch(e => console.log('timeout'))
for (const c of (process.env.CLICK||'').split(',').filter(Boolean)) { await p.click(c); await p.waitForTimeout(300) }
await p.waitForTimeout(+(process.env.WAIT||500))
if (process.env.EVAL) console.log(JSON.stringify(await p.evaluate(process.env.EVAL)))
console.log(JSON.stringify(await p.evaluate(() => window.info || null)))
await p.screenshot({ path: out }); await b.close()
