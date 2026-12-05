// iOS シミュレーターの Safari を safaridriver で操作（外からの指のタップは効かないので、ボタンは JS で押す）
import { writeFileSync } from 'node:fs'
const U = process.argv[2], BASE = process.argv[3] || 'http://localhost:5671/'
const api = async (m, p, b) => { const r = await fetch('http://localhost:4723' + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); return j.value }
const s = await api('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': U } } })
const sid = s.sessionId; if (!sid) { console.log('no session', JSON.stringify(s)); process.exit(1) }
const S = p => '/session/' + sid + p
const exec = (js, args = []) => api('POST', S('/execute/sync'), { script: js, args })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = async name => { const b64 = await api('GET', S('/screenshot')); writeFileSync('shots/ios_' + name + '.png', Buffer.from(b64, 'base64')) }
const res = {}
for (const g of (process.argv[4] || 'abc').split('')) {
  const NS = g.toUpperCase(), out = { errs: [] }
  await api('POST', S('/url'), { url: BASE + g + '/' })
  for (let i = 0; i < 40; i++) { if (await exec(`return !!window.__nd${NS}Ready`)) break; await sleep(500) }
  out.ready = await exec(`return !!window.__nd${NS}Ready`)
  out.ua = (await exec('return navigator.userAgent')).slice(0, 80)
  out.fit0 = await exec('return [document.documentElement.scrollHeight, innerHeight, innerWidth].join(",")')
  await shot(g + '_title')
  await exec(`document.getElementById('start').click()`); await sleep(g === 'a' ? 9000 : 3500)
  out.fitPlay = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")')
  // 押して進める（pointer イベントを本物と同じ順で送る）
  if (g === 'a') {
    await exec(`const ph=window.__ndA.phrases(); window.__t=0; const b=document.getElementById('horn'); const seq=(ph[0]||{phrase:[0,1]}).phrase; let t=0; for(const k of seq){ setTimeout(()=>b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,bubbles:true,cancelable:true})),t); t+=k?750:170; setTimeout(()=>b.dispatchEvent(new PointerEvent('pointerup',{pointerId:7,bubbles:true,cancelable:true})),t); t+=260 }`)
    await sleep(3500)
    out.count = await exec('return window.__ndA.count()')
  } else if (g === 'b') {
    await exec(`const b=document.getElementById('bow'); const P=window.__ndB; let n=0; const iv=setInterval(()=>{ const q=P.pending()[0]; if(!q||P.now()<q.early+0.3||window.__busy) return; window.__busy=1; const hold=q.type===2?650:130; const dn=()=>b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,bubbles:true,cancelable:true})); const up=()=>b.dispatchEvent(new PointerEvent('pointerup',{pointerId:7,bubbles:true,cancelable:true})); dn(); setTimeout(()=>{up(); if(q.type===3){ setTimeout(()=>{dn(); setTimeout(()=>{up();window.__busy=0},110)},150)} else window.__busy=0 }, q.type===3?110:hold) },100); window.__iv=iv`)
    await sleep(14000)
    out.count = await exec('return window.__ndB.count()'); out.wins = await exec('return window.__ndB.S.wins')
  } else if (g === 'e') {
    // 押したまま右へなぞってから離す（pointer を本物と同じ順で送る）
    await exec(`const p=document.getElementById('pad'); const ev=(n,x)=>p.dispatchEvent(new PointerEvent(n,{pointerId:9,pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:560})); window.__w0=window.__ndE.world(); ev('pointerdown',150); setTimeout(()=>ev('pointermove',190),100); setTimeout(()=>ev('pointermove',230),200); setTimeout(()=>ev('pointerup',230),1200)`)
    await sleep(1600); out.moved = await exec('const w=window.__ndE.world(); return [window.__w0.dx, w.dx, window.__w0.dz, w.dz, w.v]')
    await exec(`window.__ndE.autoplay('human', 3)`); await sleep(15000); out.auto = await exec('return JSON.stringify(window.__ndE.world())')
  } else {
    await exec(`const p=document.getElementById('pad'); p.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,bubbles:true,cancelable:true,clientX:200,clientY:560})); p.dispatchEvent(new PointerEvent('pointermove',{pointerId:7,bubbles:true,clientX:200,clientY:515}))`)
    await sleep(1500); out.pz = await exec('return window.__ndC.world().pz')
  }
  await shot(g + '_play')
  await exec(g === 'e' ? `window.__ndE.endNow()` : `window.__nd${NS}.S.left = 0.05`); await sleep(2500)
  out.resultShown = await exec(`return !document.getElementById('result').hidden`)
  out.fitResult = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")')
  await shot(g + '_result')
  await exec(`document.getElementById('retry').click()`); await sleep(1200)
  out.retry = await exec(g === 'e' ? 'return !window.__ndE.S.over && window.__ndE.S.t < 3' : `return window.__nd${NS}.S.left > 10`)
  res[g] = out
}
console.log(JSON.stringify(res, null, 1))
await api('DELETE', S(''))
