// iOS シミュレーターの Safari を safaridriver で操作して、タイトルから結果まで通す（外からの指は効かないので pointer を JS で送る）
import { writeFileSync, mkdirSync } from 'node:fs'
const U = process.argv[2], URL0 = process.argv[3] || 'http://localhost:5690/'
mkdirSync('shots', { recursive: true })
const api = async (m, p, b) => { const r = await fetch('http://localhost:4723' + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); return j.value }
const s = await api('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': U } } })
const sid = s.sessionId; if (!sid) { console.log('no session', JSON.stringify(s)); process.exit(1) }
const S = p => '/session/' + sid + p
const exec = (js, args = []) => api('POST', S('/execute/sync'), { script: js, args })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = async name => { const b64 = await api('GET', S('/screenshot')); writeFileSync('shots/ios_' + name + '.png', Buffer.from(b64, 'base64')) }
const out = {}
await api('POST', S('/url'), { url: URL0 })
for (let i = 0; i < 40; i++) { if (await exec('return !!window.__jamReady')) break; await sleep(500) }
out.ready = await exec('return !!window.__jamReady'); out.ua = (await exec('return navigator.userAgent')).slice(0, 70)
out.fitTitle = await exec('return [document.documentElement.scrollHeight, innerHeight, innerWidth].join(",")')
await shot('title')
await exec(`document.getElementById('start').click()`); await sleep(2500)
// タップで投げる（芝の左の点）
await exec(`const c=document.getElementById('cv'); const p=window.__jam.screenOf(-8,-4); const o={pointerId:5,pointerType:'touch',bubbles:true,cancelable:true,clientX:p.x,clientY:p.y}; c.dispatchEvent(new PointerEvent('pointerdown',o)); c.dispatchEvent(new PointerEvent('pointerup',o))`)
await sleep(1500); out.used = await exec('return window.__jam.world().used')
// スワイプで追い払う（道の上の鹿の上をなぞる）
await exec(`const c=document.getElementById('cv'); const d=window.__jam.S.deer.find(d=>d.onRoad); const p=window.__jam.screenOf(d.x,d.z); const mk=(n,x)=>c.dispatchEvent(new PointerEvent(n,{pointerId:6,pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:p.y})); mk('pointerdown',p.x-50); mk('pointermove',p.x-20); mk('pointermove',p.x+10); mk('pointermove',p.x+40); mk('pointerup',p.x+40)`)
await sleep(500); out.shoo = await exec(`return window.__jam.S.events.some(e=>e[0]==='shoo')`)
await exec(`window.__jam.autoplay('read', 5)`); await sleep(20000)
out.fitPlay = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")'); out.world = await exec('return JSON.stringify(window.__jam.world())')
await shot('play')
await exec('window.__jam.endNow()'); await sleep(1500)
out.result = await exec(`return !document.getElementById('result').hidden`); out.fitResult = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")')
await shot('result')
await exec(`document.getElementById('retry').click()`); await sleep(1200)
out.retry = await exec('const w=window.__jam.world(); return !!w && !w.over && w.t < 3')
console.log(JSON.stringify(out, null, 1))
await api('DELETE', S(''))
