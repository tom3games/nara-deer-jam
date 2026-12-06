// 奈良公園の鹿で交通整理: 信号の壊れた交差点で、せんべいで鹿を道に置いて車を止め、車同士をぶつけない
import * as THREE from 'three'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { clone as skClone } from '../lib/utils/SkeletonUtils.js'
import { loadDeer, Herd } from './deer.js?v=2'
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js'
window.__jsUp = true
const $ = s => document.querySelector(s)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 }
// 拡大止め（iOS は user-scalable=no を無視する）
;(() => {
  const opt = { passive: false }
  ;['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault(), opt))
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) e.preventDefault() }, opt)
  let last = 0
  document.addEventListener('touchend', e => { const n = Date.now(); if (n - last < 300 && !(e.target.closest && e.target.closest('button,a'))) e.preventDefault(); last = n }, opt)
  document.addEventListener('dblclick', e => e.preventDefault(), opt)
  window.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault() }, opt)
  window.addEventListener('contextmenu', e => e.preventDefault())
})()


// ---- 文言（遊んでいる間に文字で実況しない。出すのは最初の案内と結果だけ） ----
const L = {
  ja: { sub: '奈良公園', name: '鹿で<br>交通整理', k1: 'タップ', v1: 'せんべいを投げる。鹿が寄ってきて、しばらく道に居座る', k2: '車', v2: '鹿がいると必ず止まる。信号は壊れている', k3: '目的', v3: '交差点で車同士をぶつけない。事故3回で終わり', start: '業務開始', credit: '鹿・人の3D: Quaternius（CC0）。音: Wikimedia Commons ほか（CC0・PD）。奈良の鹿は国の天然記念物。鹿せんべい以外は与えない。', hAcc: '事故', hScore: '台 通した', hSen: 'せんべい', logT: '本日の業務日誌', retry: 'もう一回', loading: '鹿が集まってきた',
    hintPC: '止めたい側の道をクリック。鹿が寄って車が止まる', hintSP: '止めたい側の道をタップ<br>鹿が寄って車が止まる',
    lines: { short: '業務は途中で終わりました。', acc: '事故が3回。本日の業務は終わりです。', amb: '救急車を待たせてしまいました。業務は終わりです。' },
    rows: { passed: '通した車', best: '自己ベスト', used: '使ったせんべい', time: '続いた時間', amb: '通した救急車' }, unit: { passed: '台', best: '台', used: '枚', time: '', amb: '台' },
    titles: { ruin: '交差点の混乱の原因', lure: '鹿せんべいの誘惑者', ok: '鹿使い見習い', boss: '奈良公園交通整理係', master: '鹿信号の名人' }, titleP: '称号', share: (n, t) => `奈良公園で鹿を信号にして、車を${n}台通した。称号は「${t}」`,
    signs: ['県庁前', '東大寺 参道', '春日大社 参道入口'] },
  en: { sub: 'Nara Park', name: 'Deer Traffic<br>Control', k1: 'Tap', v1: 'Throw a deer cracker. Deer come and stay on the road for a while.', k2: 'Cars', v2: 'Always stop for deer. The signals are broken.', k3: 'Goal', v3: 'No crashes at the crossings. Three crashes and you are done.', start: 'Start shift', credit: '3D: Quaternius (CC0). Sounds: Wikimedia Commons etc. (CC0/PD). Nara deer are a protected species; feed them deer crackers only.', hAcc: 'Crashes', hScore: 'cars through', hSen: 'Crackers', logT: "Today's duty log", retry: 'Again', loading: 'Deer are gathering',
    hintPC: 'Click the road you want to stop. Deer come and cars wait.', hintSP: 'Tap the road you want to stop<br>Deer come and cars wait',
    lines: { short: 'The shift ended early.', acc: 'Three crashes. Your shift is over.', amb: 'You held up an ambulance. Your shift is over.' },
    rows: { passed: 'Cars through', best: 'Best', used: 'Crackers used', time: 'Time', amb: 'Ambulances through' }, unit: { passed: '', best: '', used: '', time: '', amb: '' },
    titles: { ruin: 'Cause of the Crossing Chaos', lure: 'Cracker Temptress', ok: 'Apprentice Deer Handler', boss: 'Nara Park Traffic Officer', master: 'Master of Deer Signals' }, titleP: 'Title', share: (n, t) => `I used deer as traffic lights in Nara Park and got ${n} cars through. Title: ${t}`,
    signs: ['Prefectural Office', 'Todaiji Approach', 'Kasuga Taisha Entrance'] },
}
let lang = /^ja/.test(navigator.language || 'ja') ? 'ja' : 'en'
try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'ja') lang = q } catch (e) {}
const T = k => L[lang][k]
function applyLang() { document.documentElement.lang = lang; for (const el of document.querySelectorAll('[data-t]')) { const v = L[lang][el.dataset.t]; if (typeof v === 'string') el.innerHTML = v } $('#lang').textContent = lang === 'ja' ? 'EN' : 'JA'; if (window.__signsReady) drawSigns() }
applyLang()
$('#lang').addEventListener('click', () => { lang = lang === 'ja' ? 'en' : 'ja'; applyLang(); if (S && S.over) fillResult() })
let muted = false
$('#mute').addEventListener('click', () => { muted = !muted; Snd.setMute(muted); $('#mutewave').style.opacity = muted ? 0 : 1 })
const TOUCH = matchMedia('(pointer: coarse)').matches

// ---- 舞台: 夕方の奈良公園。縦の道（北へ一方通行）に、横の道が3本交わる。信号は無い ----
const cv = $('#cv')
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd6d2bf); scene.fog = new THREE.Fog(0xd6d2bf, 80, 160)
const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 220)
scene.add(new THREE.HemisphereLight(0xe8ecf2, 0x6b6440, 1.15))
const sun = new THREE.DirectionalLight(0xffdcae, 2.0); sun.position.set(-12, 16, -6); scene.add(sun)
const fill = new THREE.DirectionalLight(0xbcd2ff, 0.3); fill.position.set(8, 6, 12); scene.add(fill)
const CAM = { tx: 0, tz: 0.5, pitch: 0.86 }
let VW = 0, VH = 0
function fit() {
  const w = cv.clientWidth, h = cv.clientHeight
  if (w === VW && h === VH) return
  VW = w; VH = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  // 縦長なら3つの交差点が縦に全部入る距離、横長なら道の左右の芝が入る距離
  const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect)
  const D = Math.max(8.6 / Math.tan(hf / 2), 15 / Math.tan(vf / 2))
  camera.position.set(CAM.tx, D * Math.sin(CAM.pitch), CAM.tz + D * Math.cos(CAM.pitch)); camera.lookAt(CAM.tx, 0, CAM.tz)
}
fit(); addEventListener('resize', fit); if (window.visualViewport) visualViewport.addEventListener('resize', fit)
const lam = c => new THREE.MeshLambertMaterial({ color: c })
let loaded = 0; const TOTAL = 3
const prog = () => { loaded++; const b = $('#loadbar'); if (b) b.style.width = Math.round(loaded / TOTAL * 100) + '%' }

// 道: s は道の始まりからの距離。dir は進む向き
const RW = 1.8, FIELD = { x: 11, zTop: -26, zBot: 21 }
const ROADS = [
  { id: 'V', ax: 'z', c: 0, from: 30, to: -38, at: 0 },
  { id: 'H1', ax: 'x', c: -15, from: -26, to: 26, at: 0 },
  { id: 'H2', ax: 'x', c: -1, from: 26, to: -26, at: 28 },
  { id: 'H3', ax: 'x', c: 13, from: -26, to: 26, at: 70 },
]
for (const r of ROADS) { r.dir = Math.sign(r.to - r.from); r.len = Math.abs(r.to - r.from); r.ux = r.ax === 'x' ? r.dir : 0; r.uz = r.ax === 'z' ? r.dir : 0; r.cars = [] }
const posOf = (r, s) => r.ax === 'z' ? [r.c, r.from + r.dir * s] : [r.from + r.dir * s, r.c]
const sOf = (r, x, z) => ((r.ax === 'z' ? z : x) - r.from) * r.dir
const V = ROADS[0]
const XS = ROADS.slice(1).map((h, i) => ({ i, h, x: 0, z: h.c, sV: sOf(V, 0, h.c), sH: sOf(h, 0, h.c) }))
const onRoad = (r, x, z) => { const s = sOf(r, x, z); return s > 0 && s < r.len && Math.abs((r.ax === 'z' ? x : z) - r.c) < RW }

function canvasTex(w, h, draw, rx = 1, ry = 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t }
const tr = rng(11)
{
  // 芝: 濃淡・落ち葉・木陰
  const grass = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#8f9a57'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 120; i++) { const x = tr() * w, y = tr() * h, r = 20 + tr() * 70, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, tr() < 0.5 ? 'rgba(70,86,38,.22)' : 'rgba(186,176,110,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2) }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `hsla(${52 + tr() * 30},${25 + tr() * 25}%,${30 + tr() * 30}%,.35)`; g.fillRect(tr() * w, tr() * h, 1 + tr() * 1.5, 2 + tr() * 3) }
    for (let i = 0; i < 260; i++) { const k = tr(); g.fillStyle = k < 0.5 ? `rgba(${170 + tr() * 50},${60 + tr() * 40},30,.7)` : `rgba(${200 + tr() * 40},${160 + tr() * 40},50,.65)`; g.save(); g.translate(tr() * w, tr() * h); g.rotate(tr() * 6); const s = 0.7 + tr(); g.fillRect(-2 * s, -1 * s, 4 * s, 2.2 * s); g.restore() } }, 8, 8)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: grass })); ground.position.set(0, 0, -5); scene.add(ground)
  const asph = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#62615c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `hsla(30,5%,${28 + tr() * 30}%,.5)`; g.fillRect(tr() * w, tr() * h, 1 + tr() * 2, 1 + tr() * 2) } }, 1, 10)
  const asphM = new THREE.MeshLambertMaterial({ map: asph }), curb = new THREE.MeshLambertMaterial({ color: 0xc9bfa6 }), paint = new THREE.MeshBasicMaterial({ color: 0xe9e4d2 })
  for (const r of ROADS) {
    const [x0, z0] = posOf(r, 0), [x1, z1] = posOf(r, r.len), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, len = r.len + 8
    const w = RW * 2, geo = r.ax === 'z' ? new THREE.PlaneGeometry(w, len) : new THREE.PlaneGeometry(len, w)
    const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), asphM); m.position.set(cx, 0.01 + (r.ax === 'x' ? 0.002 : 0), cz); scene.add(m)
    // 縁石（歩道の小石）
    for (const sd of [-1, 1]) { const g2 = r.ax === 'z' ? new THREE.BoxGeometry(0.35, 0.1, len) : new THREE.BoxGeometry(len, 0.1, 0.35); const k = new THREE.Mesh(g2, curb); k.position.set(r.ax === 'z' ? r.c + sd * (RW + 0.17) : cx, 0.05, r.ax === 'z' ? cz : r.c + sd * (RW + 0.17)); scene.add(k) }
    // 進む向きの矢印（白い山形）を道に描く
    for (let s = 6; s < r.len - 4; s += 7) {
      const [ax, az] = posOf(r, s); if (XS.some(I => Math.hypot(ax - I.x, az - I.z) < 5)) continue
      const arrow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.7, -0.5), new THREE.Vector2(0, 0.45), new THREE.Vector2(0.7, -0.5), new THREE.Vector2(0.45, -0.5), new THREE.Vector2(0, 0.05), new THREE.Vector2(-0.45, -0.5)])).rotateX(-Math.PI / 2), paint)
      arrow.rotation.y = Math.atan2(-r.ux, -r.uz); arrow.position.set(ax, 0.03, az); scene.add(arrow)
    }
  }
  // 交差点: 横断歩道の白線と、止まる位置の線
  for (const I of XS) {
    for (const [r, s] of [[V, I.sV], [I.h, I.sH]]) for (const off of [-1, 1]) {
      const along = s + off * (RW + 0.9)
      for (let k = -3; k <= 3; k++) { const [px, pz] = posOf(r, along); const geo = r.ax === 'z' ? new THREE.PlaneGeometry(0.28, 1.1) : new THREE.PlaneGeometry(1.1, 0.28); const st = new THREE.Mesh(geo.rotateX(-Math.PI / 2), paint); st.position.set(px + (r.ax === 'z' ? k * 0.5 : 0), 0.032, pz + (r.ax === 'x' ? k * 0.5 : 0)); scene.add(st) }
    }
  }
  // 南大門（北の奥）
  const gate = new THREE.Group(); gate.position.set(0, 0, -36)
  const red = lam(0xa8432c), dk = lam(0x4a4540)
  for (const x of [-5.5, -2, 2, 5.5]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 7, 10), red); p.position.set(x, 3.5, 0); gate.add(p) }
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(13, 0.8, 2.6), red); b1.position.y = 6.8; gate.add(b1)
  const r1 = new THREE.Mesh(new THREE.ConeGeometry(10, 2.2, 4, 1).rotateY(Math.PI / 4), dk); r1.scale.set(1, 1, 0.45); r1.position.y = 8.2; gate.add(r1)
  const r2 = new THREE.Mesh(new THREE.ConeGeometry(7.5, 2.4, 4, 1).rotateY(Math.PI / 4), dk); r2.scale.set(1, 1, 0.45); r2.position.y = 10.4; gate.add(r2)
  scene.add(gate)
  // 木立（道と交差点のまわりは空ける）
  const trunk = new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6).translate(0, 1.3, 0), cone = new THREE.ConeGeometry(1.7, 4.8, 7).translate(0, 4.4, 0), ball = new THREE.IcosahedronGeometry(2.0, 1).translate(0, 4.0, 0)
  const pts = []
  for (let i = 0; i < 90; i++) { const sx = tr() < 0.5 ? -1 : 1; pts.push([sx * (FIELD.x + 2.5 + tr() * 14), -40 + tr() * 62, tr()]) }
  const im = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); const m4 = new THREE.Matrix4(); list.forEach(([x, z], i) => { const s = 0.8 + ((x * 7 + z * 13) % 1 + 1) % 1 * 0.6; m4.makeScale(s, s, s).setPosition(x, 0, z); m.setMatrixAt(i, m4) }); m.count = list.length; scene.add(m) }
  im(trunk, lam(0x4a3426), pts); im(cone, lam(0x2d4c33), pts.filter(p => p[2] < 0.55)); im(ball, lam(0xb0462a), pts.filter(p => p[2] >= 0.55 && p[2] < 0.8)); im(ball, lam(0xd29a3a), pts.filter(p => p[2] >= 0.8))
  // 石灯籠（道の両側）
  const lanGeo = mergeGeometries([new THREE.CylinderGeometry(0.3, 0.36, 0.22, 6).translate(0, 0.11, 0), new THREE.CylinderGeometry(0.1, 0.12, 0.85, 8).translate(0, 0.65, 0), new THREE.CylinderGeometry(0.28, 0.24, 0.12, 6).translate(0, 1.13, 0), new THREE.BoxGeometry(0.32, 0.3, 0.32).translate(0, 1.34, 0), new THREE.ConeGeometry(0.5, 0.34, 6).translate(0, 1.66, 0), new THREE.SphereGeometry(0.08, 6, 4).translate(0, 1.9, 0)].map(g => g.toNonIndexed()))
  const lanPts = []; for (let z = -30; z < 20; z += 5) for (const sx of [-1, 1]) { if (XS.some(I => Math.abs(z - I.z) < 4)) continue; lanPts.push([sx * (RW + 1.1), z]) }
  const lan = new THREE.InstancedMesh(lanGeo, lam(0x7d786b), lanPts.length); lanPts.forEach(([x, z], i) => lan.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z))); scene.add(lan)
}
// 交差点の名札（木の立て札。地名は名札だけ）
const signs = XS.map((I, i) => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  const g = new THREE.Group(); g.position.set(RW + 3.2, 0, I.z - RW - 1.2)
  for (const px of [-1.4, 1.4]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 0.1), lam(0x5a3d22)); post.position.set(px, 0.95, 0); g.add(post) }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: t, transparent: true })); board.position.y = 2.0; board.rotation.x = -0.75; g.add(board)
  scene.add(g); return { c, t }
})
function drawSigns() { signs.forEach(({ c, t }, i) => { const g = c.getContext('2d'); g.clearRect(0, 0, 256, 64); g.fillStyle = '#4a3424'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#2a1c12'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 60); g.fillStyle = '#f4e7c6'; g.font = `700 ${lang === 'ja' ? 30 : 22}px "Hiragino Mincho ProN","Yu Mincho",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L[lang].signs[i], 128, 34); t.needsUpdate = true }) }
drawSigns(); window.__signsReady = true

// ---- 素材 ----
const baked = await loadDeer('./'); prog()
const herd = new Herd(scene, baked, 260)
herd.mat.color.setScalar(1.3)
const gl = new GLTFLoader()
const loadGLB = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer() }).then(ab => new Promise((ok, ng) => gl.parse(ab, url.replace(/[^/]*$/, ''), g => { prog(); ok(g) }, ng)))
const [manG, womanG] = await Promise.all([loadGLB('assets/people/man.glb'), loadGLB('assets/people/woman.glb')])
const PEOPLE = [manG, womanG].map(g => { const bb = new THREE.Box3().setFromObject(g.scene), sz = new THREE.Vector3(); bb.getSize(sz); g.scene.traverse(o => { if (o.isMesh) o.frustumCulled = false }); return { g, sc: 1.68 / sz.y, clips: Object.fromEntries(g.animations.map(a => [a.name, a])) } })
function person(who, x, z, ry) {
  const P = PEOPLE[who], o = skClone(P.g.scene); o.scale.setScalar(P.sc); o.position.set(x, 0, z); o.rotation.y = ry; scene.add(o)
  const mixer = new THREE.AnimationMixer(o), acts = {}; for (const n of ['Idle', 'Walk', 'Wave']) if (P.clips[n]) acts[n] = mixer.clipAction(P.clips[n])
  const p = { o, mixer, acts, cur: null, play(n) { if (this.cur === n) return; if (this.cur) this.acts[this.cur].fadeOut(0.2); this.acts[n].reset().fadeIn(0.2).play(); this.cur = n } }
  p.play('Idle'); return p
}
// 係員（自分）は右下の歩道に立って投げる
const STAFF = { x: 4.6, z: 17.5 }
const staff = person(0, STAFF.x, STAFF.z, Math.PI * 1.15)

// ---- 影 ----
const shadows = (() => {
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1e2010, transparent: true, opacity: 0.32, depthWrite: false }), 300)
  im.frustumCulled = false; im.renderOrder = 1; scene.add(im)
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  return { update(list) { let n = 0; for (const d of list) { p.set(d.x + 0.15, 0.03, d.z + 0.1); sc.set(0.5 * d.s, 1, 0.95 * d.s); q.setFromAxisAngle(up, d.yaw); m.compose(p, q, sc); im.setMatrixAt(n++, m) } im.count = n; im.instanceMatrix.needsUpdate = true } }
})()

// ---- 音 ----
Snd.def({ ok: 'snd/ok.mp3', ng: 'snd/ng.mp3', step: ['snd/step1.mp3', 'snd/step2.mp3'], crunch: ['snd/e_crunch1.mp3', 'snd/e_crunch2.mp3', 'snd/e_crunch3.mp3'], horn: ['snd/e_horn1.mp3', 'snd/e_horn2.mp3'], swish: ['snd/e_leap1.mp3', 'snd/e_leap2.mp3'] })
const sfx = (n, o) => { if (S && !S.sim) Snd.play(n, o) }

// ---- 鹿の性格（見た目で分かる: 大きさと毛の色）。stay は、せんべいを食べた後にその場に居座る秒数 ----
// 食いしん坊: 遠くからでも走ってくるが、すぐ飽きる／ビビり: クラクションで逃げる／ボス鹿: 長く居座り、クラクションでも動かない
const TYPES = {
  glut: { sight: 8.5, walk: 1.0, run: 3.6, s: 1.5, col: [1.08, 0.82, 0.62], mass: 1.3, react: 0.15, stay: [4, 7] },
  norm: { sight: 6.0, walk: 0.8, run: 2.6, s: 1.35, col: [1, 1, 1], mass: 1, react: 0.4, stay: [7, 11] },
  timid: { sight: 5.0, walk: 0.9, run: 4.2, s: 1.1, col: [1.25, 1.18, 1.05], mass: 0.6, react: 0.5, stay: [5, 8], scary: true },
  boss: { sight: 6.5, walk: 0.6, run: 1.8, s: 2.0, col: [0.62, 0.55, 0.5], mass: 4, react: 0.6, stay: [12, 16], stubborn: true },
}
const DEER_START = 70, DEER_CAP = 170, SEN_MAX = 6, SEN_REGEN = 2.4, STRIKES = 3, AMB_WAIT = 9
// 車: 長さ L・速さ v・色
const CARS = {
  taxi: { L: 3.8, W: 1.7, v: 5.6, col: 0x2b2b2e, top: 0xf1c33c },
  car: { L: 3.9, W: 1.75, v: 5.0, col: null },
  bus: { L: 8.6, W: 2.3, v: 4.2, col: 0xeee8d8, band: 0x2f6a4c },
  amb: { L: 4.8, W: 1.9, v: 6.4, col: 0xf6f4ef, band: 0xc8342a },
}
const CAR_COLS = [0x8a2f2a, 0x2f4f7a, 0xd8d4cc, 0x3f4a3a, 0x9a8a6a, 0x5a5a62]

let S = null
function addDeer(x, z, st = 'wander') {
  if (S.deer.length >= DEER_CAP) return null
  const r = S.R(), type = r < 0.07 ? 'boss' : r < 0.35 ? 'glut' : r < 0.62 ? 'timid' : 'norm', K = TYPES[type]
  const d = { x, z, vx: 0, vz: 0, yaw: S.R() * 6.28, type, K, st, t: S.R() * 2, tx: x, tz: z, ph: S.R() * 8, s: K.s * (0.94 + S.R() * 0.12), target: null, chk: S.R() * 0.3, inst: null }
  if (!S.sim) d.inst = herd.add({ x, z, y: 0, yaw: d.yaw, pose: 'idle', s: d.s, tint: 0.92 + S.R() * 0.14, color: new THREE.Color(...K.col) })
  S.deer.push(d); return d
}
const anyRoad = (x, z) => ROADS.some(r => onRoad(r, x, z))
function grassSpot() { for (let k = 0; k < 20; k++) { const x = (S.R() - 0.5) * 2 * (FIELD.x - 0.5), z = FIELD.zTop + 1 + S.R() * (FIELD.zBot - FIELD.zTop - 2); if (!anyRoad(x, z) && Math.hypot(x - STAFF.x, z - STAFF.z) > 2) return [x, z] } return [-8, 4] }
function start(seed, opt = {}) {
  herd.deer.length = 0
  if (S) { for (const c of S.cars) if (c.obj) scene.remove(c.obj); for (const s of S.sen) if (s.mesh) scene.remove(s.mesh); for (const p of S.puffs) scene.remove(p.m) }
  for (const r of ROADS) r.cars = []
  seed = seed ?? (Date.now() & 0xffffff)
  S = { R: rng(seed), seed, t: 0, deer: [], sen: [], cars: [], puffs: [], passed: 0, acc: 0, amb: 0, ambPassed: 0, used: 0, left: SEN_MAX, regen: 0, over: false, sim: !!opt.sim, preview: !!opt.preview, events: [], next: {}, ambT: 55, lastWhy: '' }
  for (let i = 0; i < DEER_START; i++) { const [x, z] = grassSpot(); addDeer(x, z) }
  if (opt.preview) { for (const r of ROADS.slice(0, 3)) for (let k = 0; k < 2; k++) spawnCar(r, k ? 'bus' : 'taxi', 6 + k * 18); return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', 'snd/birds.mp3', 0.3)
    show(null); $('#hud').hidden = false; $('#topbtn').hidden = true
    hudSen(); hudAcc(); $('#hScore').textContent = 0
    hint(TOUCH ? T('hintSP') : T('hintPC')); S.hintT = 6
  }
}
function show(id) { for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== id }
function hint(t) { const h = $('#hint'); h.innerHTML = t || ''; h.hidden = !t }
function hudSen() { const el = $('#senbei'); while (el.children.length < SEN_MAX) el.appendChild(document.createElement('i')); [...el.children].forEach((e, i) => e.classList.toggle('x', i >= S.left)) }
function hudAcc() { const el = $('#acc'); while (el.children.length < STRIKES) el.appendChild(document.createElement('i')); [...el.children].forEach((e, i) => e.classList.toggle('on', i < S.acc)) }

// ---- せんべいを投げる ----
function throwAt(x, z) {
  if (!S || S.over || S.preview) return false
  x = clamp(x, -FIELD.x, FIELD.x); z = clamp(z, FIELD.zTop, FIELD.zBot)
  if (S.left <= 0) return false
  S.left--; S.used++
  const s = { x, z, fx: STAFF.x, fz: STAFF.z, t: 0, fly: 0.5, landed: false, eaten: false, life: 10, mesh: null }
  if (!S.sim) { s.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), lam(0xcfa45c)); scene.add(s.mesh); hudSen(); sfx('swish', { vol: 0.35 }); staff.play('Wave'); S.waveT = 0.8 }
  S.sen.push(s); S.events.push(['throw', +S.t.toFixed(2), +x.toFixed(1), +z.toFixed(1)])
  return true
}
function land(s) {
  s.landed = true
  // 見えた鹿が寄ってくる（居座っている鹿も、新しいせんべいの方へ移る）
  for (const d of S.deer) {
    const L2 = Math.hypot(d.x - s.x, d.z - s.z)
    if (L2 < d.K.sight && d.st !== 'eat' && !(d.st === 'seek' && d.target && !d.target.eaten && Math.hypot(d.x - d.target.x, d.z - d.target.z) < L2)) { d.st = 'seek'; d.target = s; d.t = d.K.react * S.R() }
  }
  // 森の奥からも1頭来る（せんべいを使うほど鹿が増える）
  const d = addDeer((s.x < 0 ? -1 : 1) * (FIELD.x + 2 + S.R() * 2), s.z + (S.R() - 0.5) * 6, 'seek'); if (d) d.target = s
}
function flee(d, fx, fz, t) { const l = Math.hypot(fx, fz) || 1; d.st = 'run'; d.fx = fx / l; d.fz = fz / l; d.t = t; d.target = null }

// ---- 入力: タップ（クリック）＝投げる。追い払う操作は無い ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
function toWorld(cx, cy) { const r = cv.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null }
let fp = null
cv.addEventListener('pointerdown', e => { if (!S || S.over || S.preview || fp) return; e.preventDefault(); fp = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId) } catch (er) {} })
function up(e) { if (!fp || e.pointerId !== fp.id) return; const f = fp; fp = null; if (Math.hypot(e.clientX - f.x, e.clientY - f.y) < 30) { const w = toWorld(e.clientX, e.clientY); if (w) throwAt(w.x, w.z) } if (S && S.hintT > 0) S.hintT = Math.min(S.hintT, 1) }
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { if (fp && e.pointerId === fp.id) fp = null })

// ---- 車 ----
function carMesh(kind, R) {
  const K = CARS[kind], g = new THREE.Group(), body = new THREE.Group(); g.add(body)
  const col = K.col ?? CAR_COLS[Math.floor(R() * CAR_COLS.length)]
  const glass = lam(0x2b3640)
  if (kind === 'bus') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(K.W, 2.5, K.L), lam(col)); b.position.y = 1.55; body.add(b)
    const band = new THREE.Mesh(new THREE.BoxGeometry(K.W + 0.04, 0.32, K.L + 0.02), lam(K.band)); band.position.y = 0.95; body.add(band)
    const w = new THREE.Mesh(new THREE.BoxGeometry(K.W + 0.06, 0.75, K.L - 1.4), glass); w.position.set(0, 2.15, -0.3); body.add(w)
    const f = new THREE.Mesh(new THREE.BoxGeometry(K.W - 0.2, 1.1, 0.05), glass); f.position.set(0, 2.0, K.L / 2 + 0.01); body.add(f)
  } else {
    const lo = new THREE.Mesh(new THREE.BoxGeometry(K.W, 0.75, K.L), lam(col)); lo.position.y = 0.6; body.add(lo)
    const hi = new THREE.Mesh(new THREE.BoxGeometry(K.W - 0.15, kind === 'amb' ? 1.2 : 0.62, kind === 'amb' ? K.L * 0.72 : K.L * 0.55), kind === 'amb' ? lam(col) : glass); hi.position.set(0, kind === 'amb' ? 1.55 : 1.25, kind === 'amb' ? -0.5 : -0.15); body.add(hi)
    if (kind === 'taxi') { const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.25), lam(K.top)); lamp.position.set(0, 1.67, -0.1); body.add(lamp) }
    if (kind === 'amb') { const band = new THREE.Mesh(new THREE.BoxGeometry(K.W + 0.03, 0.2, K.L + 0.01), lam(K.band)); band.position.y = 0.95; body.add(band); const ws = new THREE.Mesh(new THREE.BoxGeometry(K.W - 0.2, 0.5, 0.05), glass); ws.position.set(0, 1.4, K.L * 0.36 - 0.5 + 0.02 + 0.2); body.add(ws)
      g.light = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.3), new THREE.MeshBasicMaterial({ color: 0xff3020 })); g.light.position.set(0, 2.25, 0.6); body.add(g.light) }
  }
  for (const z of [-K.L * 0.32, K.L * 0.32]) for (const x of [-K.W / 2, K.W / 2]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 10).rotateZ(Math.PI / 2), lam(0x1d1d1d)); w.position.set(x, 0.36, z); body.add(w) }
  // 車体は前が +z。前の端が原点に来るようにずらす
  body.position.z = -K.L / 2
  scene.add(g); return g
}
function spawnCar(r, kind, sAt = 0) {
  const K = CARS[kind], c = { r, kind, K, s: sAt + K.L, v: K.v * 0.8, st: 'drive', wait: 0, honk: 1.5, waitAmb: 0, obj: null, spin: 0 }
  if (!S.sim) c.obj = carMesh(kind, S.R)
  r.cars.push(c); S.cars.push(c); return c
}
function carPts(c) { const pts = []; for (let k = 0; k <= 2; k++) pts.push(posOf(c.r, c.s - c.K.L * k / 2)); return pts }
// 前に鹿・事故の車・同じ道の前の車があるか
function blocked(c, G) {
  const r = c.r, [fx, fz] = posOf(r, c.s), LA = 2.3 + c.v * 0.35
  let why = null
  const [mx, mz] = posOf(r, c.s + LA / 2)
  near(G, mx, mz, d => { if (why) return; const ax = (d.x - fx) * r.ux + (d.z - fz) * r.uz, lat = Math.abs((d.x - fx) * r.uz - (d.z - fz) * r.ux); if (ax > -0.4 && ax < LA && lat < RW + 0.2) why = 'deer' })
  if (why) return why
  // 事故の車と、横の道で止まっている車は、前にあれば避けられないので止まる（動いている車同士だけがぶつかる）
  for (const w of S.cars) { if (w === c || !(w.st === 'wreck' || w.r !== r && w.v < 1.5 && stuckInBox(w, r))) continue; for (const [px, pz] of carPts(w)) { const ax = (px - fx) * r.ux + (pz - fz) * r.uz, lat = Math.abs((px - fx) * r.uz - (pz - fz) * r.ux); if (ax > -0.2 && ax < LA + 0.5 && lat < 2.0) return 'wreck' } }
  let lead = null; for (const o of r.cars) if (o !== c && o.s > c.s && (!lead || o.s < lead.s)) lead = o
  if (lead && lead.s - lead.K.L - c.s < 1.6 + c.v * 0.25) return 'car'
  // 交差点の手前: 抜けた先に車体が収まらない（前の車が詰まっている・交差点の中や先に鹿がいる）なら、交差点に入らずに待つ
  for (const I of XS) {
    if (S.t < I.h.at) continue
    const sI = r === V ? I.sV : r === I.h ? I.sH : null; if (sI == null) continue
    const toEntry = sI - RW - c.s; if (toEntry < -0.05 || toEntry > 1.0 + c.v * 0.45) continue
    if (lead && lead.v < 3 && lead.s - lead.K.L < sI + RW + c.K.L + 0.8) return 'car'
    let dz = false; near(G, ...posOf(r, sI), d => { if (dz) return; if (!onRoad(r, d.x, d.z)) return; const ds = sOf(r, d.x, d.z); if (ds > c.s && ds < sI + RW + 0.8) dz = true }); if (dz) return 'deer'
  }
  return null
}
// 横の道の車が、自分の道との交差点の中で止まっているか
function stuckInBox(w, r) { for (const I of XS) { if (w.r === V && I.h === r && inBox(w, I.sV)) return true; if (w.r === I.h && r === V && inBox(w, I.sH)) return true } return false }
function carStep(c, dt, G) {
  if (c.st === 'wreck') { c.t -= dt; c.spin *= 0.9; if (c.t <= 0) c.st = 'gone'; return }
  const why = blocked(c, G)
  if (why) {
    c.v = 0; c.wait += dt
    if (why === 'deer') {
      c.honk -= dt
      // 待たされるとクラクション: ビビりの鹿は道の外へ逃げ、普通の鹿もときどき動く。ボス鹿は動かない
      const amb = c.kind === 'amb'
      // 救急車はサイレンで、待ってすぐから強く鳴らす（ボス鹿だけは動かない）
      if (c.wait > (amb ? 0.8 : 2.5) && c.honk <= 0) { c.honk = amb ? 1.4 : 2.6; sfx('horn', { vol: amb ? 0.45 : 0.35, rate: amb ? 1.3 : 1 }); const [fx, fz] = posOf(c.r, c.s); for (const d of S.deer) { const ax = (d.x - fx) * c.r.ux + (d.z - fz) * c.r.uz, lat = (d.x - fx) * c.r.uz - (d.z - fz) * c.r.ux; if (ax > -0.5 && ax < 4.5 && Math.abs(lat) < 2.4) { const sx = lat >= 0 ? 1 : -1; if (d.K.scary) flee(d, c.r.uz * sx, -c.r.ux * sx, 1.2); else if (!d.K.stubborn && S.R() < (amb ? 0.6 : 0.3)) flee(d, c.r.uz * sx, -c.r.ux * sx, 0.8) } } }
      if (c.kind === 'amb') { c.waitAmb += dt; if (c.waitAmb > AMB_WAIT && !c.late) { c.late = true; strike('amb', c) } }
    }
    c.hold = why === 'deer' ? 0.35 : 0
  } else if (c.hold > 0) { c.hold -= dt; c.v = 0 }
  // 鹿がどいても一呼吸おいてから動き出す（鹿のゆらぎで車がじわじわ進まないように）
  else { c.wait = 0; c.v = Math.min(c.K.v, c.v + 4 * dt) }
  c.s += c.v * dt
  // 車体に重なった鹿は横へ（当たらない）
  const r = c.r, [fx, fz] = posOf(r, c.s)
  for (const d of S.deer) { const ax = (d.x - fx) * r.ux + (d.z - fz) * r.uz; if (ax > 0.2 || ax < -c.K.L) continue; const lat = (d.x - fx) * r.uz - (d.z - fz) * r.ux; if (Math.abs(lat) < c.K.W / 2 + 0.3) { const sx = lat >= 0 ? 1 : -1, push = c.K.W / 2 + 0.3 - Math.abs(lat); d.x += r.uz * sx * push; d.z -= r.ux * sx * push } }
  if (c.s - c.K.L > r.len) { c.st = 'gone'; S.passed++; if (c.kind === 'amb') S.ambPassed++; S.events.push(['pass', +S.t.toFixed(2), c.kind]); if (!S.sim) $('#hScore').textContent = S.passed }
}
function strike(why, c) {
  S.acc++; S.lastWhy = why; S.events.push([why, +S.t.toFixed(2), S.acc])
  if (!S.sim) { hudAcc(); sfx('ng', { vol: 0.5 }) }
  if (S.acc >= STRIKES && !S.endAt) S.endAt = S.t + 1.6
}
// 交差点: 縦の道の車と横の道の車が同時に箱の中にいると、ぶつかる
function inBox(c, sI) { return c.s > sI - RW && c.s - c.K.L < sI + RW }
function checkCrash(I) {
  const a = V.cars.filter(c => c.st !== 'gone' && inBox(c, I.sV)), b = I.h.cars.filter(c => c.st !== 'gone' && inBox(c, I.sH))
  if (!a.length || !b.length) return
  const fresh = [...a, ...b].filter(c => c.st !== 'wreck')
  if (!fresh.length) return
  S.events.push(['crash', +S.t.toFixed(2), I.i, a.map(c => c.kind + ':' + c.v.toFixed(1) + ':' + c.wait.toFixed(1)).join(' '), b.map(c => c.kind + ':' + c.v.toFixed(1) + ':' + c.wait.toFixed(1)).join(' '), deerAt(V, I.sV), deerAt(I.h, I.sH)])
  for (const c of [...a, ...b]) { if (c.st !== 'wreck') { c.st = 'wreck'; c.t = 3.6; c.v = 0; c.spin = (S.R() - 0.5) * 0.9 } }
  strike('acc')
  if (!S.sim) { sfx('horn', { vol: 0.7, rate: 0.9 }); sfx('crunch', { vol: 0.7, rate: 0.6 }); puff(I.x, I.z) }
}
// 事故の煙（人のけがは描かない）
const puffGeo = new THREE.IcosahedronGeometry(0.6, 1)
function puff(x, z) { for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(puffGeo, new THREE.MeshLambertMaterial({ color: 0xbdb8ad, transparent: true, opacity: 0.8, depthWrite: false })); m.position.set(x + (S.R() - 0.5) * 2, 0.8 + S.R(), z + (S.R() - 0.5) * 2); scene.add(m); S.puffs.push({ m, t: 0, life: 2 + S.R() * 1.2, vy: 0.6 + S.R() * 0.6 }) } }

// ---- 車の流れ: 時間とともに増える。横の道が順に開く・観光バスの列・救急車 ----
function traffic(dt) {
  const gap = Math.max(2.8, 8.2 - S.t * 0.03)
  for (const r of ROADS) {
    if (S.t < r.at) continue
    if (S.next[r.id] == null) S.next[r.id] = S.t + (r.at ? 1 : 0.5 + S.R() * 2)
    if (S.t < S.next[r.id]) continue
    // 入口に前の車が詰まっていれば待つ
    const last = r.cars.reduce((m, c) => c.st !== 'gone' && (!m || c.s < m.s) ? c : m, null)
    if (last && last.s - last.K.L < 10) { S.next[r.id] = S.t + 0.5; continue }
    const x = S.R(), kind = x < 0.36 ? 'taxi' : x < 0.8 ? 'car' : 'bus'
    spawnCar(r, kind)
    if (kind === 'bus' && S.t > 40 && S.R() < 0.4) S.busTrain = { r, n: 1 + Math.floor(S.R() * 2) }
    S.next[r.id] = S.t + gap * (0.6 + S.R() * 0.8)
  }
  // 観光バスの列（同じ道に続けて入る）
  if (S.busTrain) { const r = S.busTrain.r, last = r.cars.reduce((m, c) => c.st !== 'gone' && (!m || c.s < m.s) ? c : m, null); if (!last || last.s - last.K.L > 12) { spawnCar(r, 'bus'); if (--S.busTrain.n <= 0) S.busTrain = null } }
  // 救急車（必ず通す）
  if (S.t >= S.ambT) { const act = ROADS.filter(r => S.t >= r.at); const r = act[Math.floor(S.R() * act.length)]; const last = r.cars.reduce((m, c) => c.st !== 'gone' && (!m || c.s < m.s) ? c : m, null); if (!last || last.s - last.K.L > 10) { spawnCar(r, 'amb'); S.ambT = S.t + 40 + S.R() * 25; S.events.push(['ambIn', +S.t.toFixed(2), r.id]) } }
}

// ---- 鹿の動き ----
const CELL = 2
function grid() { const m = new Map(); for (const d of S.deer) { const k = Math.floor(d.x / CELL) * 1000 + Math.floor(d.z / CELL); let a = m.get(k); if (!a) m.set(k, a = []); a.push(d) } return m }
function near(m, x, z, f) { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = m.get((cx + i) * 1000 + cz + j); if (a) for (const o of a) f(o) } }
function deerThink(d, dt) {
  const K = d.K
  d.t -= dt
  let wx = 0, wz = 0, sp = 0
  if (d.st === 'seek') {
    const s = d.target
    if (!s || s.eaten && s.landed) { d.st = 'stay'; d.t = 1 + S.R() * 2; d.cx = s ? s.x : d.x; d.cz = s ? s.z : d.z }
    else if (s.landed && d.t <= 0) {
      const dx = s.x - d.x, dz = s.z - d.z, L2 = Math.hypot(dx, dz)
      if (L2 < 0.5 + d.s * 0.2) { s.eaten = true; d.st = 'eat'; d.t = 1.6; d.cx = s.x; d.cz = s.z; sfx('crunch', { vol: 0.3 }) }
      else { wx = dx / L2; wz = dz / L2; sp = L2 > 2.5 ? K.run : K.walk * 1.6 }
    }
  } else if (d.st === 'eat') { if (d.t <= 0) { d.st = 'stay'; d.t = K.stay[0] + S.R() * (K.stay[1] - K.stay[0]) } }
  else if (d.st === 'stay') {
    // せんべいの跡を嗅いで、その場に居座る
    const dx = d.cx - d.x, dz = d.cz - d.z, L2 = Math.hypot(dx, dz)
    if (L2 > 0.9) { wx = dx / L2; wz = dz / L2; sp = K.walk }
    if (d.t <= 0) { d.st = 'wander'; d.t = 0; d.leave = true }
  } else if (d.st === 'run') {
    wx = d.fx; wz = d.fz; sp = K.run
    if (d.t <= 0) { d.st = 'wander'; d.t = 0.5 + S.R(); d.leave = true }
  } else {
    // ふらふら: 芝の上で草を食む。道に出るのはたまに。居座りが終わった鹿は芝へ戻る
    if (d.t <= 0) {
      if (!d.leave && S.R() < 0.5) { d.tx = d.x; d.tz = d.z; d.t = 2 + S.R() * 3; d.graze = true }
      else {
        d.graze = false
        let tx = 0, tz = 0
        for (let k = 0; k < 6; k++) { tx = clamp(d.x + (S.R() - 0.5) * 9, -FIELD.x, FIELD.x); tz = clamp(d.z + (S.R() - 0.5) * 9, FIELD.zTop, FIELD.zBot); if (!anyRoad(tx, tz) || S.R() < 0.05) break }
        d.tx = tx; d.tz = tz; d.t = 4 + S.R() * 4; d.leave = false
      }
    }
    const dx = d.tx - d.x, dz = d.tz - d.z, L2 = Math.hypot(dx, dz)
    if (L2 > 0.4 && !d.graze) { wx = dx / L2; wz = dz / L2; sp = K.walk * (anyRoad(d.x, d.z) ? 1.6 : 1) }
  }
  const tvx = wx * sp, tvz = wz * sp, k = Math.min(1, dt * (d.st === 'run' ? 8 : 4))
  d.vx += (tvx - d.vx) * k; d.vz += (tvz - d.vz) * k
}
function shove(G) {
  for (const d of S.deer) {
    const rd = 0.28 * d.s
    near(G, d.x, d.z, o => {
      if (o === d) return
      const dx = o.x - d.x, dz = o.z - d.z, L2 = dx * dx + dz * dz, R = rd + 0.28 * o.s
      if (L2 < R * R && L2 > 1e-6) { const l = Math.sqrt(L2), ov = R - l, wd = o.K.mass / (d.K.mass + o.K.mass), wo = 1 - wd; d.x -= dx / l * ov * wd * 0.5; d.z -= dz / l * ov * wd * 0.5; o.x += dx / l * ov * wo * 0.5; o.z += dz / l * ov * wo * 0.5 }
    })
  }
}
function update(dt) {
  if (!S || S.over || S.preview) return
  S.t += dt
  if (S.bot) S.bot(dt)
  let G = grid()
  for (const d of S.deer) deerThink(d, dt)
  for (const d of S.deer) {
    d.x += d.vx * dt; d.z += d.vz * dt
    d.x = clamp(d.x, -FIELD.x - 5, FIELD.x + 5); d.z = clamp(d.z, FIELD.zTop - 3, FIELD.zBot + 2)
    const sp = Math.hypot(d.vx, d.vz); if (sp > 0.15) { const ty = Math.atan2(d.vx, d.vz); let dy = ty - d.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; d.yaw += dy * Math.min(1, dt * 8) }
    d.ph += sp * dt
  }
  if ((S._sh = (S._sh || 0) + 1) % 2 === 0) shove(G)
  G = grid()
  // せんべい
  for (const s of S.sen) { if (!s.landed) { s.t += dt; if (s.t >= s.fly) land(s) } else if (!s.eaten) { s.life -= dt; if (s.life <= 0) s.eaten = true } }
  S.sen = S.sen.filter(s => { if (s.eaten && s.landed) { if (s.mesh) scene.remove(s.mesh); return false } return true })
  if (S.left < SEN_MAX) { S.regen += dt; if (S.regen >= SEN_REGEN) { S.regen = 0; S.left++; if (!S.sim) hudSen() } } else S.regen = 0
  // 森から鹿が少しずつ出てくる
  if (S.R() < dt / 3 && S.deer.length < 120) { const sx = S.R() < 0.5 ? -1 : 1; const d = addDeer(sx * (FIELD.x + 3), FIELD.zTop + 3 + S.R() * 38); if (d) { d.tx = sx * (FIELD.x - 4); d.tz = d.z; d.t = 6 } }
  // 車
  traffic(dt)
  for (const c of S.cars) carStep(c, dt, G)
  for (const I of XS) if (S.t >= I.h.at) checkCrash(I)
  S.cars = S.cars.filter(c => { if (c.st === 'gone') { if (c.obj) scene.remove(c.obj); c.r.cars.splice(c.r.cars.indexOf(c), 1); return false } return true })
  if (!S.sim) {
    if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
    if (S.waveT > 0) { S.waveT -= dt; if (S.waveT <= 0) staff.play('Idle') }
  }
  if (S.endAt && S.t >= S.endAt) end()
}
function end() {
  if (S.over) return; S.over = true
  const n = S.passed
  const title = n >= 90 ? 'master' : n >= 55 ? 'boss' : n >= 30 ? 'ok' : n >= 12 ? 'lure' : 'ruin'
  let best = n; if (!S.sim) { try { best = Math.max(n, +(localStorage.getItem('jamBest') || 0)); localStorage.setItem('jamBest', best) } catch (e) {} }
  S.result = { passed: n, acc: S.acc, used: S.used, time: S.t, best, title, line: S.acc < STRIKES ? 'short' : S.lastWhy === 'amb' ? 'amb' : 'acc', amb: S.ambPassed, deer: S.deer.length }
  window.__jamResult = S.result
  if (S.sim) return
  $('#hud').hidden = true; hint(''); fillResult()
  setTimeout(() => { show('result'); $('#topbtn').hidden = false }, 500)
}
function fmtT(t) { t = Math.floor(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') }
function fillResult() {
  const r = S.result; if (!r) return
  const Lx = L[lang]
  $('#rline').textContent = Lx.lines[r.line]
  const rows = [['passed', r.passed], ['best', r.best], ['time', fmtT(r.time)], ['used', r.used], ['amb', r.amb]]
  $('#rdl').innerHTML = rows.map(([k, v]) => `<dt>${Lx.rows[k]}</dt><dd>${v}${Lx.unit[k]}</dd>`).join('')
  $('#rtitle').textContent = `${Lx.titleP}「${Lx.titles[r.title]}」`
}
$('#share').addEventListener('click', () => { const r = S.result, url = location.origin + location.pathname; window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(L[lang].share(r.passed, L[lang].titles[r.title])) + '&url=' + encodeURIComponent(url), '_blank') })

// ---- 描画 ----
const proj = new THREE.Vector3()
function scr(x, y, z) { proj.set(x, y, z).project(camera); const r = cv.getBoundingClientRect(); return { x: r.left + (proj.x * 0.5 + 0.5) * r.width, y: r.top + (-proj.y * 0.5 + 0.5) * r.height, ok: proj.z < 1 } }
let lastT = performance.now()
const PERF = { n: 0, t0: performance.now(), level: 0 }
function perfCheck(now) {
  PERF.n++; if (now - PERF.t0 < 2000) return
  const fps = PERF.n * 1000 / (now - PERF.t0); PERF.n = 0; PERF.t0 = now
  if (fps >= 40 || !S || S.preview || PERF.level >= 2) return
  PERF.level++
  if (PERF.level === 1) { renderer.setPixelRatio(Math.min(1.25, renderer.getPixelRatio())); VW = 0 } else { shadowsOn = false; shadows.update([]) }
  if (S && S.events) S.events.push(['perf', PERF.level, Math.round(fps)])
}
let shadowsOn = true
function render() {
  fit()
  perfCheck(performance.now())
  const now = performance.now(), rdt = Math.min(0.05, (now - lastT) / 1000); lastT = now
  if (S) {
    for (const d of S.deer) {
      const m = d.inst; if (!m) continue
      m.x = d.x; m.z = d.z; m.yaw = d.yaw
      const sp = Math.hypot(d.vx, d.vz)
      m.pose = d.st === 'eat' ? 'eat' + (3 + Math.floor(S.t * 7 + d.ph) % 2) : (d.st === 'stay' && sp < 0.3) || d.graze && sp < 0.2 ? 'eat' + (2 + Math.floor(d.ph * 3 + S.t * 0.8) % 2) : sp > 2.0 ? 'run' + (Math.floor(d.ph * 1.6) % 8) : sp > 0.2 ? 'walk' + (Math.floor(d.ph * 3.2) % 8) : 'idle'
    }
    for (const s of S.sen) if (s.mesh) {
      if (!s.landed) { const k = s.t / s.fly; s.mesh.position.set(s.fx + (s.x - s.fx) * k, 1.6 + Math.sin(k * Math.PI) * 4 - k * 1.5, s.fz + (s.z - s.fz) * k); s.mesh.rotation.x = s.t * 14 }
      else { s.mesh.position.set(s.x, 0.05, s.z); s.mesh.rotation.x = 0 }
    }
    for (const c of S.cars) if (c.obj) {
      const [x, z] = posOf(c.r, c.s); c.obj.position.set(x, 0, z); c.obj.rotation.y = Math.atan2(c.r.ux, c.r.uz) + c.spin
      if (c.obj.light) c.obj.light.visible = Math.floor(now / 180) % 2 === 0
      if (c.st === 'wreck') c.obj.position.y = 0.04 * Math.sin(now / 40) * Math.max(0, c.t - 3)
    }
    for (const p of S.puffs) { p.t += rdt; p.m.position.y += p.vy * rdt; p.m.scale.setScalar(1 + p.t * 1.2); p.m.material.opacity = Math.max(0, 0.8 * (1 - p.t / p.life)) }
    S.puffs = S.puffs.filter(p => { if (p.t >= p.life) { scene.remove(p.m); return false } return true })
    staff.mixer.update(rdt)
  }
  herd.update(); if (S && shadowsOn) shadows.update(S.deer); renderer.render(scene, camera)
}
const dbg = (() => {
  let acc = 0, last = performance.now(); const dt = 1 / 60
  const o = { paused: false, pause(p = true) { o.paused = p }, step(n = 1) { for (let i = 0; i < n; i++) update(dt); render() } }
  function f(now) { requestAnimationFrame(f); const e = Math.min(0.1, (now - last) / 1000); last = now; if (!o.paused) { acc += e; let k = 0; while (acc >= dt && k++ < 6) { acc -= dt; update(dt) } if (k >= 6) acc = 0 } render() }
  requestAnimationFrame(f); return o
})()
$('#start').addEventListener('click', () => start())
$('#bAgain').addEventListener('click', () => { Snd.init(); start() })
start(3, { preview: true }); show('title'); $('#load').hidden = true

// ---- 人の速さの bot（検査用） ----
// read（交差点を読む）: 0.9〜1.4秒おきに見て、手は0.45〜0.8秒あとに動く。両方から車が来る交差点では、後から着く側の道の手前に投げて止める。
//   止めている側が待たされ、反対側が空いていれば、反対側に投げて切り替える（鹿が移って止める側が入れ替わる）。救急車の来る側は止めない
// spam（適当に投げる）: 同じ速さで、場所を見ずに投げる／idle: 何もしない
function approach(r, sI) { let best = null; for (const c of r.cars) { if (c.st !== 'drive' || c.s > sI - RW + 0.2) continue; const d = sI - RW - c.s; if (!best || d < best.d) best = { c, d, eta: d / Math.max(c.v, 2.5) } } return best }
function deerAt(r, sI) { let n = 0; for (const d of S.deer) { if (!onRoad(r, d.x, d.z)) continue; const s = sOf(r, d.x, d.z); if (s > sI - RW - 4.5 && s < sI - RW + 0.4) n++ } return n }
function makeBot(mode, seed) {
  const R = rng(seed * 13 + 5), q = []
  let next = 1.0
  const later = (dly, f) => q.push([S.t + dly, f])
  const hold = {}
  return () => {
    for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= S.t) { const f = q[j][1]; q.splice(j, 1); f() }
    if (mode === 'idle' || S.t < next) return
    next = S.t + 0.9 + R() * 0.5
    const dly = 0.45 + R() * 0.35
    if (mode === 'spam') { const x = (R() - 0.5) * 2 * FIELD.x, z = FIELD.zTop + R() * (FIELD.zBot - FIELD.zTop); later(dly, () => throwAt(x, z)); return }
    if (S.left <= 0) return
    let pick = null
    // 信号の代わりに、交差点ごとにいつもどちらか片方を鹿で止めておく。止めた側が待たされ、反対側が空いたら切り替える
    for (const I of XS) {
      if (S.t < I.h.at) continue
      if (hold[I.i] && hold[I.i] > S.t) continue
      const a = approach(V, I.sV), b = approach(I.h, I.sH), da = deerAt(V, I.sV), db = deerAt(I.h, I.sH)
      const ea = a ? a.eta : 99, eb = b ? b.eta : 99
      const boxA = V.cars.some(c => inBox(c, I.sV)), boxB = I.h.cars.some(c => inBox(c, I.sH))
      const ambA = a && a.c.kind === 'amb', ambB = b && b.c.kind === 'amb'
      let stop = null, urg = 0
      if (!da && !db) { if (Math.min(ea, eb) < 7) { stop = ambA ? 'h' : ambB ? 'v' : ea > eb ? 'v' : 'h'; urg = 10 - Math.min(ea, eb) } }
      else if (da && !db) { if ((ambA || a && a.c.v < 1 && a.d < 6) && eb > 3.2 && !boxB) { stop = 'h'; urg = 4 } else if (da <= 1 && eb < 6) { stop = 'v'; urg = 2 } }
      else if (db && !da) { if ((ambB || b && b.c.v < 1 && b.d < 6) && ea > 3.2 && !boxA) { stop = 'v'; urg = 4 } else if (db <= 1 && ea < 6) { stop = 'h'; urg = 2 } }
      if (stop && (!pick || urg > pick.urg)) pick = { I, stop, urg }
    }
    if (!pick) return
    const { I, stop } = pick, r = stop === 'v' ? V : I.h, sI = stop === 'v' ? I.sV : I.sH
    const [x, z] = posOf(r, sI - RW - 1.8)
    hold[I.i] = S.t + 2.2
    later(dly, () => throwAt(x + (R() - 0.5) * 0.8, z + (R() - 0.5) * 0.8))
  }
}
function sim(mode, seed) {
  dbg.pause(true)
  start(seed, { sim: true }); S.bot = makeBot(mode, seed)
  while (!S.over && S.t < 900) update(1 / 30)
  if (!S.over) end()
  const r = { mode, seed, ...S.result, throws: S.used, ev: S.events.filter(e => e[0] === 'crash' || e[0] === 'throw' || e[0] === 'dec') }
  S = null; dbg.pause(false); start(3, { preview: true }); show('title')
  return r
}
window.__jam = {
  dbg, get S() { return S }, sim, throwAt,
  addDeer: (x, z) => S && addDeer(x, z),
  spawnCar: (id, kind, s) => S && spawnCar(ROADS.find(r => r.id === id), kind, s || 0),
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr: renderer.getPixelRatio() }),
  autoplay: (mode = 'read', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  endNow: () => { if (S) end() },
  simState: (mode, seed, until) => { dbg.pause(true); start(seed, { sim: true }); S.bot = makeBot(mode, seed); while (!S.over && S.t < until) update(1 / 30); const out = { t: S.t, acc: S.acc, passed: S.passed, cars: S.cars.map(c => [c.r.id, c.kind, +c.s.toFixed(1), +c.v.toFixed(1), c.st, +c.wait.toFixed(1)]), box: XS.map(I => [V.cars.filter(c => inBox(c, I.sV)).length, I.h.cars.filter(c => inBox(c, I.sH)).length, deerAt(V, I.sV), deerAt(I.h, I.sH)]) }; S = null; dbg.pause(false); start(3, { preview: true }); return out },
  world: () => S ? { t: S.t, deer: S.deer.length, left: S.left, used: S.used, passed: S.passed, acc: S.acc, over: S.over, cars: S.cars.length } : null,
  // 地面の点の画面座標（本物の指で押す検査用）
  screenOf: (x, z) => scr(x, 0, z),
  roadPoint: (id, k) => { const r = ROADS.find(r => r.id === id), I = XS.find(I => I.h === r) || XS[0], sI = r === V ? I.sV : I.sH; return posOf(r, sI - RW - (k ?? 1.8)) },
}
window.__jamReady = true
