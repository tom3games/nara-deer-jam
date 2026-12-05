import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs'
// 検査: node verify.mjs（音は出さない）
const ROOT = import.meta.dirname, PORT = +(process.env.VPORT || 5691)
mkdirSync(ROOT + '/shots', { recursive: true })
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const base = `http://localhost:${PORT}/`
const results = []; let fail = 0
async function t(name, fn) { try { const r = await fn(); if (r === false) throw new Error('false'); results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) } catch (e) { fail++; results.push(`FAIL ${name}  ${String(e.message).split('\n')[0]}`) } }
const ex = (c, m) => { if (!c) throw new Error(m) }
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
async function open(browser, w, h, touch = true) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale: 'ja-JP' })
  await muteContext(ctx)
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => p.errs.push('reqfail ' + r.url()))
  await p.goto(base); await p.waitForFunction('window.__jamReady', null, { timeout: 40000 })
  p.cdp = browser.browserType().name() === 'chromium' && touch ? await ctx.newCDPSession(p) : null
  return p
}
const fit = p => p.evaluate(() => { const H = innerHeight, W = innerWidth, de = document.documentElement, bad = []
  if (de.scrollHeight > H + 1) bad.push('scrollH ' + de.scrollHeight); if (de.scrollWidth > W + 1) bad.push('scrollW')
  for (const el of document.querySelectorAll('button,.sign,h1,.how,.log,#road')) { if (el.closest('[hidden]') || getComputedStyle(el).display === 'none' || el.hidden) continue; const r = el.getBoundingClientRect(); if (r.width && (r.bottom > H + 1 || r.top < -1 || r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + [r.left, r.top, r.right, r.bottom].map(Math.round)) }
  return bad })
async function touchTap(p, x, y) { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(60); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
async function touchSwipe(p, x, y, dx, dy) { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 6; i++) { await p.waitForTimeout(30); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 6, y: y + dy * i / 6 }] }) } await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
const muteOk = p => p.evaluate(() => window.__muteOk ? window.__muteOk() : false)

const cr = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...GL] })
let wk = null; try { wk = await webkit.launch() } catch (e) { results.push('note webkit ' + e.message.split('\n')[0]) }

await t('静的: 後読み正規表現・絵文字・合成音が無い・noindex・拡大止め', () => {
  const walk = d => readdirSync(d).flatMap(f => { const p = d + '/' + f; if (/node_modules|\/lib$|shots|\.git/.test(p)) return []; return statSync(p).isDirectory() ? walk(p) : [p] })
  const files = walk(ROOT).filter(f => /\.(js|html)$/.test(f))
  const bad = []
  for (const f of files) { const s = readFileSync(f, 'utf8'); if (/\(\?<[=!]/.test(s)) bad.push(f + ' lookbehind'); if (/createOscillator/.test(s)) bad.push(f + ' oscillator'); if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s)) bad.push(f + ' emoji') }
  const idx = readFileSync(ROOT + '/index.html', 'utf8'); ex(/noindex/.test(idx), 'noindex'); ex(/user-scalable=no/.test(idx), 'scale')
  ex(!bad.length, bad.join(', ')); return files.length
})
for (const [w, h, touch] of [[360, 640, true], [390, 844, true], [430, 932, true], [1280, 800, false]]) {
  await t(`${w}x${h} タイトル・遊ぶ・結果が一画面`, async () => {
    const p = await open(cr, w, h, touch)
    const o = {}; o.title = await fit(p)
    await p.click('#start'); await p.waitForTimeout(1500); o.play = await fit(p)
    await p.screenshot({ path: `shots/v_play_${w}.png` })
    await p.evaluate('window.__jam.endNow()'); await p.waitForSelector('#result:not([hidden])', { timeout: 8000 }); o.result = await fit(p)
    await p.screenshot({ path: `shots/v_result_${w}.png` })
    ex(!p.errs.length, p.errs.join(' | ')); ex(!o.title.length && !o.play.length && !o.result.length, JSON.stringify(o))
    await p.context().close(); return true
  })
}
await t('スマホ: 本物の指でタップすると投げる・スワイプで追い払う・無音・もう一回', async () => {
  const p = await open(cr, 390, 844)
  await p.click('#start'); await p.waitForTimeout(800)
  ex(await muteOk(p), 'muteOk false after start')
  const pt = await p.evaluate(() => window.__jam.screenOf(-8, -4))
  await touchTap(p, pt.x, pt.y); await p.waitForTimeout(1200)
  const w1 = await p.evaluate(() => window.__jam.world())
  ex(w1.used === 1, 'tap did not throw: used=' + w1.used)
  ex(await p.evaluate(() => window.__jam.S.events.some(e => e[0] === 'throw' && Math.abs(e[2] + 8) < 1.5 && Math.abs(e[3] + 4) < 1.5)), 'thrown to wrong place')
  const d = await p.evaluate(() => { const S = window.__jam.S; const o = S.deer.find(d => d.onRoad); return o ? window.__jam.screenOf(o.x, o.z) : null })
  ex(d, 'no deer on road')
  await touchSwipe(p, d.x - 40, d.y, 90, 0); await p.waitForTimeout(300)
  ex(await p.evaluate(() => window.__jam.S.events.some(e => e[0] === 'shoo')), 'swipe did not shoo')
  ex((await p.evaluate(() => window.__jam.world().used)) === 1, 'swipe threw a cracker')
  ex(await muteOk(p), 'muteOk false after play')
  await p.evaluate('window.__jam.endNow()'); await p.waitForSelector('#result:not([hidden])', { timeout: 8000 })
  await p.click('#retry'); await p.waitForTimeout(600)
  ex(await p.evaluate(() => { const w = window.__jam.world(); return w && !w.over && w.t < 3 && w.used === 0 }), 'retry did not restart')
  ex(!p.errs.length, p.errs.join(' | ')); await p.context().close(); return true
})
await t('PC: クリックで投げる・ドラッグで追い払う', async () => {
  const p = await open(cr, 1280, 800, false)
  await p.click('#start'); await p.waitForTimeout(600)
  const pt = await p.evaluate(() => window.__jam.screenOf(8, -6))
  await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(1000)
  ex((await p.evaluate(() => window.__jam.world().used)) === 1, 'click did not throw')
  const d = await p.evaluate(() => { const o = window.__jam.S.deer.find(d => d.onRoad); return window.__jam.screenOf(o.x, o.z) })
  await p.mouse.move(d.x - 60, d.y); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(d.x - 60 + i * 16, d.y); await p.waitForTimeout(20) } await p.mouse.up()
  ex(await p.evaluate(() => window.__jam.S.events.some(e => e[0] === 'shoo')), 'drag did not shoo')
  ex(!p.errs.length, p.errs.join(' | ')); await p.context().close(); return true
})
await t('人の速さの bot: 読んで投げる > 乱れ投げ・何もしない（種8）', async () => {
  const p = await open(cr, 390, 844)
  const r = await p.evaluate(() => { const o = {}; for (const m of ['read', 'spam', 'idle']) { let b = 0; for (let s = 1; s <= 8; s++) b += window.__jam.sim(m, s * 53).passed; o[m] = b / 8 } return o })
  ex(r.read > r.spam + 1 && r.read > r.idle + 1, JSON.stringify(r))
  await p.context().close(); return r
})
if (wk) await t('WebKit: 起動・開始・結果・無音', async () => {
  const p = await open(wk, 390, 844, false)
  await p.click('#start'); await p.waitForTimeout(1500)
  await p.evaluate(() => window.__jam.throwAt(-8, -4)); await p.waitForTimeout(800)
  ex(await muteOk(p), 'muteOk false (webkit)')
  await p.evaluate('window.__jam.endNow()'); await p.waitForSelector('#result:not([hidden])', { timeout: 10000 })
  ex(!p.errs.length, p.errs.join(' | ')); await p.context().close(); return true
})
console.log(results.join('\n')); console.log(fail ? `\n${fail} FAIL` : '\nALL OK')
await cr.close(); if (wk) await wk.close(); server.kill(); process.exit(fail ? 1 : 0)
