import '../mute-auto.mjs'
import { chromium } from 'playwright'
// og.png（1200x630）: 遊んでいる一番の場面（鹿の群れとバス）に題名を重ねる。node tools/og.mjs [URL]
const url = process.argv[2] || 'http://localhost:5690/'
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 1200, height: 630 }, locale: 'ja-JP' })).newPage()
await p.goto(url + '?lang=ja'); await p.waitForFunction('window.__jamReady')
await p.click('#start'); await p.waitForTimeout(300)
// 鹿を多めにして、バスが止まった所まで進める
const w = await p.evaluate(() => { const J = window.__jam; J.dbg.pause(true); J.autoplay('read', 6); while (J.S.t < 62) J.dbg.step(10); J.dbg.step(1); return J.world() })
await p.evaluate(() => {
  for (const id of ['hud', 'hint', 'topbtn']) { const e = document.getElementById(id); if (e) e.style.display = 'none' }
  const d = document.createElement('div')
  d.style.cssText = 'position:fixed;left:0;top:0;bottom:0;width:470px;z-index:50;display:flex;flex-direction:column;justify-content:center;padding:0 0 0 54px;background:linear-gradient(90deg,#2a1c12f0 0%,#2a1c12d0 70%,#2a1c1200);color:#fff8e6;font-family:"Hiragino Mincho ProN",serif'
  d.innerHTML = '<div style="font-size:26px;letter-spacing:.3em;color:#f0dca6;margin-bottom:14px">奈良公園</div><div style="font-size:64px;font-weight:900;line-height:1.15;letter-spacing:.04em">鹿で<br>交通整理</div><div style="margin-top:22px;font-size:22px;line-height:1.6;color:#f4e7c6">信号の代わりに鹿を置いて<br>車を止める</div>'
  document.body.appendChild(d)
})
await p.waitForTimeout(400)
await p.screenshot({ path: 'og.png' })
console.log(JSON.stringify(w))
await b.close()
