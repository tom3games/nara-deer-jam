import '../mute-auto.mjs'
import { chromium } from 'playwright'
// 人の速さの bot を種を変えて回す（ゲームの中で時間を進める）
const url = process.argv[2] || 'http://localhost:5690/', N = +(process.argv[3] || 12), modes = (process.argv[4] || 'read,spam,idle').split(',')
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto(url); await p.waitForFunction('window.__jamReady', null, { timeout: 30000 })
for (const m of modes) {
  const rs = []
  for (let s = 1; s <= N; s++) rs.push(await p.evaluate(([m, s]) => window.__jam.sim(m, s * 101), [m, s]))
  const avg = k => +(rs.reduce((a, r) => a + r[k], 0) / N).toFixed(2)
  console.log(m, JSON.stringify({ passed: avg('passed'), clear: rs.filter(r => r.ok).length + '/' + N, dist: rs.map(r => r.passed).sort().join(''), failed: avg('failed'), used: avg('used'), lured: avg('lured'), dense: avg('dense'), jams: avg('jams'), deer: avg('deer'), titles: rs.map(r => r.title[0]).join('') }))
}
if (errs.length) console.log('ERRS', errs.slice(0, 5))
await b.close()
