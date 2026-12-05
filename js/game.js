// 奈良公園の鹿渋滞を解消しろ（試作）: 係員になって、鹿せんべいと身ぶりで鹿を動かし、観光バスの通る道を空ける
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

// ---- 文言 ----
const L = {
  ja: { sub: '奈良公園', name: '鹿渋滞を<br>解消しろ', k1: 'タップ', v1: 'せんべいを投げる。鹿が集まる', k2: 'スワイプ', v2: '追い払う。走った鹿にほかの鹿がつられる', k3: '目的', v3: '観光バスが通る道を空ける。5台中3台を通せばクリア', start: '業務開始', credit: '鹿・人の3D: Quaternius（CC0）。音: Wikimedia Commons ほか（CC0・PD）。奈良の鹿は国の天然記念物。鹿せんべい以外は与えない。', hTime: 'のこり', hBus: '観光バス', hSen: 'せんべい', logT: '本日の業務日誌', retry: 'もう一回', loading: '鹿が集まってきた',
    hintPC: 'クリックでせんべいを投げる　ドラッグで追い払う', hintSP: 'タップでせんべいを投げる<br>スワイプで追い払う', road: n => `道に鹿 ${n}頭`, clear: '道が空いた', stuck: '渋滞', stall: n => `せんべい売り場<br>+4枚（${n}）`, stallOk: 'せんべい売り場<br>+4枚', buy: '+4枚', bus: '観光バスが来る', pass: '通過', fail: '飲み込まれた', empty: 'せんべいが無い',
    lines: { clear: n => `観光バスが${n}台、無事に東大寺へ。`, eaten: '観光バスが鹿の群れに飲み込まれました。', occupied: '本日の奈良公園は鹿によって占拠されました。', short: '業務は途中で終わりました。', mult: x => `鹿せんべいを使った結果、鹿が${x}倍になりました。` },
    rows: { buses: '通した観光バス', lured: '道からどかした鹿', used: '使ったせんべい', dense: '最大の密集', jams: '渋滞', chaos: '混乱度' }, unit: { buses: '台', lured: '頭', used: '枚', dense: '頭', jams: '回' },
    titles: { boss: '奈良公園交通整理係', ok: '鹿使い見習い', call: '鹿の群れを呼ぶ者', lure: '鹿せんべいの誘惑者', ruin: '奈良公園崩壊の原因' }, titleP: '称号', share: (b, t) => `奈良公園の鹿渋滞、観光バス${b}台を通した。称号は「${t}」` },
  en: { sub: 'Nara Park', name: 'Clear the<br>Deer Jam', k1: 'Tap', v1: 'Throw a deer cracker. Deer gather.', k2: 'Swipe', v2: 'Shoo them. Running deer drag others along.', k3: 'Goal', v3: 'Keep the road clear for tour buses. Pass 3 of 5.', start: 'Start shift', credit: '3D: Quaternius (CC0). Sounds: Wikimedia Commons etc. (CC0/PD). Nara deer are a protected species; feed them deer crackers only.', hTime: 'Time', hBus: 'Buses', hSen: 'Crackers', logT: "Today's duty log", retry: 'Again', loading: 'Deer are gathering',
    hintPC: 'Click to throw a cracker. Drag to shoo.', hintSP: 'Tap to throw a cracker<br>Swipe to shoo', road: n => `${n} deer on the road`, clear: 'Road clear', stuck: 'Jammed', stall: n => `Cracker stand<br>+4 (${n})`, stallOk: 'Cracker stand<br>+4', buy: '+4', bus: 'Bus coming', pass: 'Passed', fail: 'Swallowed', empty: 'Out of crackers',
    lines: { clear: n => `${n} tour buses reached Todaiji safely.`, eaten: 'A tour bus was swallowed by the herd.', occupied: 'Nara Park has been occupied by deer today.', short: 'The shift ended early.', mult: x => `Thanks to your crackers, there are now ${x}x as many deer.` },
    rows: { buses: 'Buses passed', lured: 'Deer moved off the road', used: 'Crackers used', dense: 'Biggest crowd', jams: 'Jams', chaos: 'Chaos' }, unit: { buses: '', lured: '', used: '', dense: '', jams: '' },
    titles: { boss: 'Nara Park Traffic Officer', ok: 'Apprentice Deer Handler', call: 'Summoner of Herds', lure: 'Cracker Temptress', ruin: 'Cause of the Nara Park Collapse' }, titleP: 'Title', share: (b, t) => `Nara Park deer jam: I got ${b} tour buses through. Title: ${t}` },
}
let lang = /^ja/.test(navigator.language || 'ja') ? 'ja' : 'en'
try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'ja') lang = q } catch (e) {}
const T = k => L[lang][k]
function applyLang() { document.documentElement.lang = lang; for (const el of document.querySelectorAll('[data-t]')) { const v = L[lang][el.dataset.t]; if (typeof v === 'string') el.innerHTML = v } $('#lang').textContent = lang === 'ja' ? 'EN' : 'JA' }
applyLang()
$('#lang').addEventListener('click', () => { lang = lang === 'ja' ? 'en' : 'ja'; applyLang(); if (S && S.over) fillResult() })
let muted = false
$('#mute').addEventListener('click', () => { muted = !muted; Snd.setMute(muted); $('#mutewave').style.opacity = muted ? 0 : 1 })
const TOUCH = matchMedia('(pointer: coarse)').matches

// ---- 舞台 ----
const cv = $('#cv')
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xc9d8cf); scene.fog = new THREE.Fog(0xc9d8cf, 70, 150)
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 200)
scene.add(new THREE.HemisphereLight(0xfff4dc, 0x8a9455, 2.0))
const sun = new THREE.DirectionalLight(0xfff0cf, 1.6); sun.position.set(-8, 14, 6); scene.add(sun)
const CAM = { tx: 0, tz: -2, pitch: 0.98 }
let VW = 0, VH = 0
function fit() {
  const w = cv.clientWidth, h = cv.clientHeight
  if (w === VW && h === VH) return
  VW = w; VH = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  // 縦長でも横長でも、道の両側の芝が入る距離にする
  const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect)
  const D = Math.max(10.5 / Math.tan(hf / 2), 33 / Math.tan(vf / 2) * 0.5)
  camera.position.set(CAM.tx, D * Math.sin(CAM.pitch), CAM.tz + D * Math.cos(CAM.pitch)); camera.lookAt(CAM.tx, 0, CAM.tz)
}
fit(); addEventListener('resize', fit); if (window.visualViewport) visualViewport.addEventListener('resize', fit)
const lam = c => new THREE.MeshLambertMaterial({ color: c })
let loaded = 0; const TOTAL = 3
const prog = () => { loaded++; const b = $('#loadbar'); if (b) b.style.width = Math.round(loaded / TOTAL * 100) + '%' }

// 場所（m）: 道は縦に一本（下から入って上の南大門へ）
const FIELD = { x: 14, zTop: -27, zBot: 19 }, ROAD = 2.6, JAM = { z0: -17, z1: 11 }
function canvasTex(w, h, draw, rx, ry) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t }
const tr = rng(11)
const grass = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#a9b26c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const l = 42 + tr() * 22, hh = 52 + tr() * 32; g.fillStyle = `hsla(${hh},${26 + tr() * 22}%,${l}%,.42)`; g.fillRect(tr() * w, tr() * h, 2 + tr() * 3, 2 + tr() * 5) } }, 14, 14)
const asph = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#6a6a66'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `hsla(30,5%,${30 + tr() * 30}%,.5)`; g.fillRect(tr() * w, tr() * h, 1 + tr() * 2, 1 + tr() * 2) } }, 1, 12)
const gravel = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#c9b994'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1800; i++) { g.fillStyle = `hsla(38,${15 + tr() * 15}%,${55 + tr() * 25}%,.6)`; g.fillRect(tr() * w, tr() * h, 2, 2) } }, 1, 16)
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: grass })); ground.position.set(0, 0, -5); scene.add(ground)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD * 2, 70).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: asph })); road.position.set(0, 0.01, -5); scene.add(road)
  for (const sx of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 70).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gravel })); walk.position.set(sx * (ROAD + 0.8), 0.012, -5); scene.add(walk)
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 70).rotateX(-Math.PI / 2), lam(0xe8e4d4)); line.position.set(sx * (ROAD - 0.2), 0.02, -5); scene.add(line)
  }
  // 渋滞させてはいけない区間（道の色を少しだけ変える）
  const jam = new THREE.Mesh(new THREE.PlaneGeometry(ROAD * 2, JAM.z1 - JAM.z0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8a040, transparent: true, opacity: 0.12, depthWrite: false })); jam.position.set(0, 0.025, (JAM.z0 + JAM.z1) / 2); scene.add(jam)
  // 南大門（奥）
  const gate = new THREE.Group(); gate.position.set(0, 0, -31)
  const red = lam(0xa8452c), dk = lam(0x3b302a)
  for (const x of [-5, -1.8, 1.8, 5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), red); p.position.set(x, 3.5, 0); gate.add(p) }
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(12, 0.8, 2.6), red); b1.position.y = 6.6; gate.add(b1)
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(15, 0.9, 5), dk); r1.position.y = 7.6; gate.add(r1)
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(11, 0.9, 3.6), dk); r2.position.y = 9.2; gate.add(r2)
  const r3 = new THREE.Mesh(new THREE.BoxGeometry(13, 0.5, 4.4), dk); r3.position.y = 10.2; gate.add(r3)
  scene.add(gate)
  // 木（杉と落葉樹）。道と芝の真ん中は避ける
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6).translate(0, 1.2, 0), cone = new THREE.ConeGeometry(1.7, 4.6, 7).translate(0, 4.2, 0), ball = new THREE.IcosahedronGeometry(2.2, 0).translate(0, 4.2, 0)
  const pts = []
  for (let i = 0; i < 70; i++) { const sx = tr() < 0.5 ? -1 : 1; const x = sx * (FIELD.x + 2.5 + tr() * 12), z = FIELD.zTop - 6 + tr() * 44; pts.push([x, z]) }
  for (let i = 0; i < 5; i++) { const sx = tr() < 0.5 ? -1 : 1; pts.push([sx * (10 + tr() * 3), -26 + tr() * 30]) }
  const im = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, pts.length); scene.add(m); return m }
  const T1 = im(trunk, lam(0x5a4026)), C1 = im(cone, lam(0x2f5a3a)), B1 = im(ball, lam(0x8c7a3a))
  const m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0)
  pts.forEach(([x, z], i) => { const s = 0.8 + tr() * 0.7; m4.makeScale(s, s, s).setPosition(x, 0, z); T1.setMatrixAt(i, m4); const sugi = tr() < 0.55; C1.setMatrixAt(i, sugi ? m4 : zero); B1.setMatrixAt(i, sugi ? zero : m4) })
  // 石灯籠を道ぞいに（1つの形にまとめて一度に描く）
  const lanGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.3, 0.36, 0.25, 6).translate(0, 0.12, 0), new THREE.CylinderGeometry(0.11, 0.13, 0.9, 6).translate(0, 0.7, 0),
    new THREE.BoxGeometry(0.34, 0.32, 0.34).translate(0, 1.3, 0), new THREE.ConeGeometry(0.5, 0.34, 6).translate(0, 1.62, 0)].map(g => g.toNonIndexed()))
  const lanPts = []; for (let z = -26; z < 18; z += 6) for (const sx of [-1, 1]) { if (sx < 0 && z > 5 && z < 15) continue; lanPts.push([sx * (ROAD + 2.2), z]) }
  const lan = new THREE.InstancedMesh(lanGeo, lam(0x9d978a), lanPts.length); lanPts.forEach(([x, z], i) => lan.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z))); scene.add(lan)
}
// せんべい売り場（左下）
const STALL = { x: -6.6, z: 10 }
{
  const st = new THREE.Group(); st.position.set(STALL.x, 0, STALL.z)
  const wood = lam(0x7a5233)
  const tb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.1), wood); tb.position.y = 0.45; st.add(tb)
  const cvr = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 1.6), lam(0xb3392b)); cvr.position.y = 2.1; st.add(cvr)
  for (const [x, z] of [[-1.2, -0.6], [1.2, -0.6], [-1.2, 0.6], [1.2, 0.6]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.08), wood); p.position.set(x, 1.05, z); st.add(p) }
  for (let j = 0; j < 8; j++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 12), lam(0xcfa45c)); s.position.set(-0.8 + j * 0.23, 0.93 + (j % 3) * 0.03, 0); st.add(s) }
  scene.add(st)
}

// ---- 素材 ----
const baked = await loadDeer('./'); prog()
const herd = new Herd(scene, baked, 420)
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
// 係員（自分）は手前の歩道に立つ
const staff = person(0, 4.0, 15.5, Math.PI)
const vendor = person(1, STALL.x, STALL.z - 1.1, 0)

// ---- 影 ----
const shadows = (() => {
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2a12, transparent: true, opacity: 0.28, depthWrite: false }), 420)
  im.frustumCulled = false; im.renderOrder = 1; scene.add(im)
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  return { update(list) { let n = 0; for (const d of list) { p.set(d.x, 0.03, d.z); sc.set(0.5 * d.s, 1, 0.95 * d.s); q.setFromAxisAngle(up, d.yaw); m.compose(p, q, sc); im.setMatrixAt(n++, m) } im.count = n; im.instanceMatrix.needsUpdate = true } }
})()

// ---- 音 ----
Snd.def({ ok: 'snd/ok.mp3', ng: 'snd/ng.mp3', step: ['snd/step1.mp3', 'snd/step2.mp3'], crunch: ['snd/e_crunch1.mp3', 'snd/e_crunch2.mp3', 'snd/e_crunch3.mp3'], horn: ['snd/e_horn1.mp3', 'snd/e_horn2.mp3'], swish: ['snd/e_leap1.mp3', 'snd/e_leap2.mp3'] })
const sfx = (n, o) => { if (S && !S.sim) Snd.play(n, o) }

// ---- 鹿の性格（見た目で分かる: 大きさと毛の色） ----
// 食いしん坊: よく見つけて走る・少し大きく赤茶／ビビり: 小さく白っぽい・追われると走り、周りをつられさせる／ボス鹿: 大きく黒っぽい・せんべいの前を譲らない・追い払っても動かない
const TYPES = {
  glut: { sight: 9.5, walk: 1.0, run: 3.6, follow: 0.18, s: 1.55, col: [1.08, 0.82, 0.62], mass: 1.3, react: 0.15 },
  norm: { sight: 6.0, walk: 0.8, run: 2.6, follow: 0.35, s: 1.35, col: [1, 1, 1], mass: 1, react: 0.4 },
  timid: { sight: 4.5, walk: 0.9, run: 4.6, follow: 0.6, s: 1.1, col: [1.25, 1.18, 1.05], mass: 0.6, react: 0.5, scary: true },
  boss: { sight: 7.0, walk: 0.6, run: 1.7, follow: 0.03, s: 2.0, col: [0.62, 0.55, 0.5], mass: 4, react: 0.6, stubborn: true },
}
let DEER_CAP_NOW = 999
const DEER_START = 130, DEER_CAP = 340, DUR = 90, BUS_AT = [7, 25, 43, 61, 77], BUS_PATIENCE = 14, SEN0 = 12

let S = null
function addDeer(x, z, st = 'wander') {
  if (S.deer.length >= Math.min(DEER_CAP, DEER_CAP_NOW)) return null
  const r = S.R(), type = r < 0.07 ? 'boss' : r < 0.37 ? 'glut' : r < 0.67 ? 'timid' : 'norm', K = TYPES[type]
  const d = { x, z, vx: 0, vz: 0, yaw: S.R() * 6.28, type, K, st, t: S.R() * 2, tx: x, tz: z, ph: S.R() * 8, s: K.s * (0.94 + S.R() * 0.12), target: null, byYou: false, onRoad: Math.abs(x) < ROAD, chk: S.R() * 0.3, inst: null }
  if (!S.sim) d.inst = herd.add({ x, z, y: 0, yaw: d.yaw, pose: 'idle', s: d.s, tint: 0.92 + S.R() * 0.14, color: new THREE.Color(...K.col) })
  S.deer.push(d); return d
}
function start(seed, opt = {}) {
  herd.deer.length = 0
  for (const e of document.querySelectorAll('.bbar')) e.remove()
  if (S) { for (const b of S.buses) if (b.obj) scene.remove(b.obj); for (const s of S.sen) if (s.mesh) scene.remove(s.mesh); for (const p of S.tour) scene.remove(p.o) }
  seed = seed ?? (Date.now() & 0xffffff)
  S = { R: rng(seed), seed, t: 0, deer: [], sen: [], buses: [], tour: [], busI: 0, passed: 0, failed: 0, used: 0, left: SEN0, stallT: 0, lured: 0, jams: 0, dense: 0, chaos: 0, over: false, sim: !!opt.sim, preview: !!opt.preview, events: [], swipeT: 0, roadN: 0, attract: [] }
  // 道の上にたむろする鹿（はじめから渋滞ぎみ）と、芝の鹿
  for (let i = 0; i < DEER_START; i++) {
    const onRoad = i < 28
    const x = onRoad ? (S.R() - 0.5) * ROAD * 2.2 : (S.R() < 0.5 ? -1 : 1) * (ROAD + 1.5 + S.R() * (FIELD.x - ROAD - 2))
    const z = onRoad ? JAM.z0 + S.R() * (JAM.z1 - JAM.z0) : FIELD.zTop + 4 + S.R() * (FIELD.zBot - FIELD.zTop - 6)
    addDeer(x, z)
  }
  if (!S.sim) {
    // 道ぞいを歩く観光客（せんべいを買うと鹿が寄る）
    for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1; const p = person(i % 2, sx * (ROAD + 0.8), -26 + i * 8, sx > 0 ? Math.PI : 0); p.play('Walk'); p.vz = (sx > 0 ? 1 : -1) * 0.9; p.x = sx * (ROAD + 0.8); p.z = -26 + i * 8; S.tour.push(p) }
  }
  if (opt.preview) return
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', 'snd/birds.mp3', 0.3)
    show(null); $('#hud').hidden = false; $('#road').hidden = false; $('#topbtn').hidden = true; $('#stallbtn').hidden = false
    hudSen(); hudBus()
    hint(TOUCH ? T('hintSP') : T('hintPC')); S.hintT = 6
  }
}
function show(id) { for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== id }
function hint(t) { const h = $('#hint'); h.innerHTML = t || ''; h.hidden = !t }
function msg(t, ms = 1000, small = '') { const m = $('#msg'); m.innerHTML = t + (small ? `<small>${small}</small>` : ''); m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }
function hudSen() { const el = $('#senbei'); const n = Math.max(S.left, SEN0); while (el.children.length < n) el.appendChild(document.createElement('i')); while (el.children.length > n) el.lastChild.remove(); [...el.children].forEach((e, i) => e.classList.toggle('x', i >= S.left)) }
function hudBus() { const el = $('#buses'); while (el.children.length < BUS_AT.length) el.appendChild(document.createElement('i')); [...el.children].forEach((e, i) => { const b = S.buses[i]; e.className = b ? (b.st === 'gone' ? 'ok' : b.st === 'fail' ? 'ng' : '') : '' }) }

// ---- せんべいを投げる・追い払う ----
function throwAt(x, z) {
  if (!S || S.over) return false
  x = clamp(x, -FIELD.x + 1, FIELD.x - 1); z = clamp(z, FIELD.zTop + 2, FIELD.zBot - 1)
  if (S.left <= 0) { if (!S.sim) msg(T('empty'), 700); return false }
  S.left--; S.used++
  const s = { x, z, fx: 4.0, fz: 15.5, t: 0, fly: 0.55, landed: false, eaten: false, life: 12, mesh: null }
  if (!S.sim) { s.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), lam(0xcfa45c)); scene.add(s.mesh); hudSen(); sfx('swish', { vol: 0.4 }); staff.play('Wave'); S.waveT = 0.8 }
  S.sen.push(s); S.events.push(['throw', +S.t.toFixed(2), +x.toFixed(1), +z.toFixed(1)])
  return true
}
function land(s) {
  s.landed = true
  // 見えた鹿が寄ってくる。性格で見える距離と反応の速さが違う
  for (const d of S.deer) {
    const L2 = Math.hypot(d.x - s.x, d.z - s.z)
    if (L2 < d.K.sight && d.st !== 'eat' && !(d.st === 'seek' && d.target && !d.target.eaten && Math.hypot(d.x - d.target.x, d.z - d.target.z) < L2)) {
      d.st = 'seek'; d.target = s; d.t = d.K.react * S.R(); d.byYou = true
    }
  }
  // 森の奥からも来る（せんべいを使うほど鹿が増える）
  const side = s.x < 0 ? -1 : 1
  for (let i = 0; i < 3; i++) { const d = addDeer(side * (FIELD.x + 2 + S.R() * 3), s.z + (S.R() - 0.5) * 10, 'seek'); if (d) { d.target = s; d.byYou = true } }
}
function shoo(ax, az, bx, bz) {
  if (!S || S.over || S.t < S.swipeT) return
  S.swipeT = S.t + 0.35
  const dx = bx - ax, dz = bz - az, L2 = Math.hypot(dx, dz) || 1, ux = dx / L2, uz = dz / L2
  let n = 0
  for (const d of S.deer) {
    // 線分までの距離
    const px = d.x - ax, pz = d.z - az, u = clamp((px * ux + pz * uz) / L2, 0, 1), cx = ax + dx * u, cz = az + dz * u
    if (Math.hypot(d.x - cx, d.z - cz) > 2.4) continue
    n++
    if (d.K.stubborn) { d.vx += ux * 0.6; d.vz += uz * 0.6; continue }
    // 線から離れる向きを少し混ぜる
    const ox = d.x - cx, oz = d.z - cz, ol = Math.hypot(ox, oz) || 1
    flee(d, ux * 0.8 + ox / ol * 0.4, uz * 0.8 + oz / ol * 0.4, d.K.scary ? 2.2 : 1.3)
    d.byYou = true
  }
  if (n) { sfx('swish', { vol: 0.5, rate: 0.8 }); S.events.push(['shoo', +S.t.toFixed(2), n]) }
}
function flee(d, fx, fz, t) { const l = Math.hypot(fx, fz) || 1; d.st = 'run'; d.fx = fx / l; d.fz = fz / l; d.t = t; d.target = null; S.chaos++ }

// ---- 入力: タップ＝投げる、スワイプ（ドラッグ）＝追い払う ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
function toWorld(cx, cy) { const r = cv.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null }
let fp = null
cv.addEventListener('pointerdown', e => { if (!S || S.over || S.preview || fp) return; e.preventDefault(); fp = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false }; try { cv.setPointerCapture(e.pointerId) } catch (er) {} })
cv.addEventListener('pointermove', e => {
  if (!fp || e.pointerId !== fp.id) return
  if (Math.hypot(e.clientX - fp.x, e.clientY - fp.y) > 18) fp.moved = true
  if (fp.moved && Math.hypot(e.clientX - fp.lx, e.clientY - fp.ly) > 24) { const a = toWorld(fp.lx, fp.ly), b = toWorld(e.clientX, e.clientY); if (a && b) shoo(a.x, a.z, b.x, b.z); fp.lx = e.clientX; fp.ly = e.clientY }
})
function up(e) { if (!fp || e.pointerId !== fp.id) return; const f = fp; fp = null; if (!f.moved) { const w = toWorld(e.clientX, e.clientY); if (w) throwAt(w.x, w.z) } if (S && S.hintT > 0) S.hintT = Math.min(S.hintT, 1) }
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { if (fp && e.pointerId === fp.id) fp = null })
function buyStall() { if (!S || S.over || S.t < S.stallT) return false; S.stallT = S.t + 22; S.left += 4; if (!S.sim) { hudSen(); msg(T('buy'), 600); sfx('ok', { vol: 0.4 }) } S.events.push(['buy', +S.t.toFixed(2)]); return true }
$('#stallbtn').addEventListener('click', buyStall)

// ---- バス ----
function busMesh() {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.6, 10), lam(0xf1ece0)); body.position.y = 1.65; g.add(body)
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.3, 10.02), lam(0x2e6b4f)); band.position.y = 1.0; g.add(band)
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.8, 8.6), lam(0x2b3640)); win.position.set(0, 2.2, 0.5); g.add(win)
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.2, 0.06), lam(0x2b3640)); front.position.set(0, 2.1, -5.02); g.add(front)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 9.4), lam(0xd9d2c0)); roof.position.y = 3.05; g.add(roof)
  for (const z of [-3.4, 3.2]) for (const x of [-1.2, 1.2]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12).rotateZ(Math.PI / 2), lam(0x222222)); w.position.set(x, 0.5, z); g.add(w) }
  return g
}
function busStep(b, dt) {
  if (b.st === 'gone' || b.st === 'fail2') return
  const front = b.z
  // 前の3mに鹿がいたら止まる（ひかない）
  let block = 0
  for (const d of S.deer) if (Math.abs(d.x) < 1.9 && d.z < front + 0.5 && d.z > front - 3.2) block++
  if (b.st === 'fail') { b.t -= dt; b.z += 1.5 * dt; if (b.t <= 0) { b.st = 'fail2'; if (b.obj) b.obj.visible = false } return }
  if (block) {
    b.v = Math.max(0, b.v - 10 * dt)
    if (b.st !== 'stuck') { b.st = 'stuck'; b.stuckT = 0 }
    b.stuckT += dt; if (b.stuckT > 1.5 && !b.counted) { b.counted = true; S.jams++; S.events.push(['jam', +S.t.toFixed(2), S.buses.indexOf(b)]) }
    b.pat -= dt; b.honk -= dt
    if (b.honk <= 0) {
      b.honk = 2.4; sfx('horn', { vol: 0.5 })
      // クラクション: ビビりは横へ走る。ほかは少しよける
      for (const d of S.deer) if (Math.abs(d.x) < 2.6 && d.z < front + 1 && d.z > front - 4.5) { const sx = d.x === 0 ? (S.R() < 0.5 ? -1 : 1) : Math.sign(d.x); if (d.K.scary) flee(d, sx, -0.2, 1.4); else if (!d.K.stubborn && S.R() < 0.6) flee(d, sx, 0, 0.9) }
    }
    if (b.pat <= 0) { b.st = 'fail'; b.t = 2; S.failed++; S.events.push(['fail', +S.t.toFixed(2)]); sfx('ng', { vol: 0.6 }); if (!S.sim) { msg(T('fail'), 1400, L[lang].lines.eaten); hudBus() } }
  } else {
    if (b.st === 'stuck') { b.st = 'drive'; b.counted = false }
    b.v = Math.min(4.2, b.v + 3 * dt)
  }
  b.z -= b.v * dt
  // 車体に重なった鹿は横へ（当たらない）
  for (const d of S.deer) if (Math.abs(d.x) < 1.6 && d.z > front && d.z < front + 10) d.x = (d.x >= 0 ? 1.6 : -1.6)
  if (b.z < FIELD.zTop - 4) { b.st = 'gone'; S.passed++; S.events.push(['pass', +S.t.toFixed(2)]); sfx('ok', { vol: 0.6 }); if (!S.sim) { msg(T('pass'), 900); hudBus() }; if (b.obj) b.obj.visible = false }
}

// ---- 鹿の動き ----
const CELL = 2
function grid() { const m = new Map(); for (const d of S.deer) { const k = Math.floor(d.x / CELL) * 1000 + Math.floor(d.z / CELL); let a = m.get(k); if (!a) m.set(k, a = []); a.push(d) } return m }
function near(m, x, z, f) { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = m.get((cx + i) * 1000 + cz + j); if (a) for (const o of a) f(o) } }
function deerThink(d, dt, G) {
  const K = d.K
  d.t -= dt; d.chk -= dt
  let wx = 0, wz = 0, sp = 0
  if (d.st === 'seek') {
    const s = d.target
    if (!s || s.eaten || !s.landed) { if (s && s.landed === false) { /* 落ちる前は待つ */ } else { d.st = 'crowd'; d.t = 3 + S.R() * 4; d.cx = s ? s.x : d.x; d.cz = s ? s.z : d.z } }
    else if (d.t <= 0) {
      const dx = s.x - d.x, dz = s.z - d.z, L2 = Math.hypot(dx, dz)
      if (L2 < 0.55 + d.s * 0.2) {
        // ボス鹿がそばにいれば譲る
        let yield_ = false
        if (!K.stubborn) near(G, s.x, s.z, o => { if (o.K.stubborn && o.st === 'seek' && o.target === s && Math.hypot(o.x - s.x, o.z - s.z) < 1.6) yield_ = true })
        if (!yield_) { s.eaten = true; d.st = 'eat'; d.t = 1.6; S.events.push(['eat', +S.t.toFixed(2), d.type]); sfx('crunch', { vol: 0.35 }) }
      } else { wx = dx / L2; wz = dz / L2; sp = L2 > 2.5 ? K.run : K.walk * 1.6 }
    }
  } else if (d.st === 'eat') { if (d.t <= 0) { d.st = 'crowd'; d.t = 3 + S.R() * 3; d.cx = d.x; d.cz = d.z } }
  else if (d.st === 'crowd') {
    // せんべいの跡を嗅いでうろうろ（ここで密集・押し合う）
    const dx = d.cx - d.x, dz = d.cz - d.z, L2 = Math.hypot(dx, dz)
    if (L2 > 1.2) { wx = dx / L2; wz = dz / L2; sp = K.walk }
    if (d.t <= 0) { d.st = 'wander'; d.t = 0 }
  } else if (d.st === 'run') {
    wx = d.fx; wz = d.fz; sp = K.run
    if (d.t <= 0) { d.st = 'wander'; d.t = 0.5 + S.R() }
  } else {
    // ふらふら: 目的地を決めて歩く・止まって草を食む。人の多い道へ少し寄りがち
    if (d.t <= 0) {
      if (S.R() < 0.45) { d.tx = d.x; d.tz = d.z; d.t = 1.5 + S.R() * 3; d.graze = true }
      else {
        d.graze = false
        const toRoad = S.R() < 0.05
        d.tx = toRoad ? (S.R() - 0.5) * ROAD * 1.8 : clamp(d.x + (S.R() - 0.5) * 8, -FIELD.x + 1, FIELD.x - 1)
        d.tz = clamp(d.z + (S.R() - 0.5) * 8, FIELD.zTop + 1, FIELD.zBot - 1)
        d.t = 3 + S.R() * 4
      }
    }
    const dx = d.tx - d.x, dz = d.tz - d.z, L2 = Math.hypot(dx, dz)
    if (L2 > 0.4 && !d.graze) { wx = dx / L2; wz = dz / L2; sp = K.walk }
    // 観光客がせんべいを持っていると寄っていく
    for (const a of S.attract) if (Math.hypot(a.x - d.x, a.z - d.z) < a.r && S.R() < 0.02) { d.st = 'seek'; d.target = a.s; d.t = 0; d.byYou = false }
  }
  // つられる: 近くで走り出した鹿がいると、同じ向きに走り出す（性格で違う）
  if (d.chk <= 0) {
    d.chk = 0.3
    if ((d.st === 'wander' || d.st === 'crowd') && S.R() < 0.9) {
      let lead = null
      near(G, d.x, d.z, o => { if (!lead && o !== d && o.st === 'run' && Math.hypot(o.x - d.x, o.z - d.z) < 2.6) lead = o })
      if (lead && S.R() < K.follow) { flee(d, lead.fx, lead.fz, 0.8 + S.R() * 0.9); d.byYou = lead.byYou }
    }
  }
  // 速度をなめらかに
  const tvx = wx * sp, tvz = wz * sp, k = Math.min(1, dt * (d.st === 'run' ? 8 : 4))
  d.vx += (tvx - d.vx) * k; d.vz += (tvz - d.vz) * k
}
function shove(G) {
  // 密集すると押し合う（重い鹿が押し勝つ）
  for (const d of S.deer) {
    const rd = 0.3 * d.s
    near(G, d.x, d.z, o => {
      if (o === d || o._p === d) return
      const dx = o.x - d.x, dz = o.z - d.z, L2 = dx * dx + dz * dz, R = rd + 0.3 * o.s
      if (L2 < R * R && L2 > 1e-6) { const l = Math.sqrt(L2), ov = R - l, wd = o.K.mass / (d.K.mass + o.K.mass), wo = 1 - wd; d.x -= dx / l * ov * wd * 0.6; d.z -= dz / l * ov * wd * 0.6; o.x += dx / l * ov * wo * 0.6; o.z += dz / l * ov * wo * 0.6 }
    })
  }
}
function update(dt) {
  if (!S || S.over || S.preview) return
  S.t += dt
  if (S.bot) S.bot(dt)
  const G = grid()
  for (const d of S.deer) deerThink(d, dt, G)
  for (const d of S.deer) {
    d.x += d.vx * dt; d.z += d.vz * dt
    d.x = clamp(d.x, -FIELD.x - 6, FIELD.x + 6); d.z = clamp(d.z, FIELD.zTop - 2, FIELD.zBot + 2)
    const sp = Math.hypot(d.vx, d.vz); if (sp > 0.15) { const ty = Math.atan2(d.vx, d.vz); let dy = ty - d.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; d.yaw += dy * Math.min(1, dt * 8) }
    d.ph += sp * dt
    const on = Math.abs(d.x) < ROAD && d.z > JAM.z0 && d.z < JAM.z1
    if (d.onRoad && !on && d.byYou) S.lured++
    d.onRoad = on
  }
  shove(G)
  // せんべい
  for (const s of S.sen) {
    if (!s.landed) { s.t += dt; if (s.t >= s.fly) land(s) }
    else if (!s.eaten) { s.life -= dt; if (s.life <= 0) s.eaten = true }
  }
  S.sen = S.sen.filter(s => { if (s.eaten && s.landed) { if (s.mesh) scene.remove(s.mesh); return false } return true })
  // 観光客がせんべいを買う（道ぞいに鹿が寄る）
  S.attract = S.attract.filter(a => (a.life -= dt) > 0)
  if (S.t > 10 && S.R() < dt / 11) { const sx = S.R() < 0.5 ? -1 : 1, z = JAM.z0 + 4 + S.R() * (JAM.z1 - JAM.z0 - 8); const s = { x: sx * (ROAD + 0.6), z, landed: true, eaten: false }; S.attract.push({ x: s.x, z, r: 7, life: 6, s }); S.events.push(['tourist', +S.t.toFixed(2)]) }
  // 森から鹿が少しずつ出てくる
  if (S.R() < dt / 1.4) { const sx = S.R() < 0.5 ? -1 : 1; const d = addDeer(sx * (FIELD.x + 3), FIELD.zTop + 4 + S.R() * 40); if (d) { d.tx = sx * (FIELD.x - 6); d.tz = d.z; d.t = 6 } }
  // バス
  if (S.busI < BUS_AT.length && S.t >= BUS_AT[S.busI]) { const b = { z: FIELD.zBot + 6, v: 4.2, st: 'drive', pat: BUS_PATIENCE, honk: 0, obj: null, t: 0 }; if (!S.sim) { b.obj = busMesh(); scene.add(b.obj); msg(T('bus'), 900) } S.buses.push(b); S.busI++; S.events.push(['bus', +S.t.toFixed(2)]); if (!S.sim) hudBus() }
  for (const b of S.buses) busStep(b, dt)
  // 数える
  let rn = 0; for (const d of S.deer) if (d.onRoad) rn++
  S.roadN = rn
  if ((S._dc = (S._dc || 0) - dt) <= 0) { S._dc = 0.5; const m = new Map(); for (const d of S.deer) { const k = Math.floor(d.x / 3) * 1000 + Math.floor(d.z / 3); m.set(k, (m.get(k) || 0) + 1) } for (const v of m.values()) S.dense = Math.max(S.dense, v) }
  if (!S.sim) {
    $('#hTime').textContent = Math.max(0, Math.ceil(DUR - S.t))
    if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
    if (S.waveT > 0) { S.waveT -= dt; if (S.waveT <= 0) staff.play('Idle') }
  }
  if (S.t >= DUR || S.passed + S.failed >= BUS_AT.length && S.buses.every(b => b.st === 'gone' || b.st === 'fail2')) end()
}
function end() {
  if (S.over) return; S.over = true
  const mult = +(S.deer.length / DEER_START).toFixed(1)
  // 混乱度: 走り出した鹿の延べ数・使った枚数・増えた鹿の数から。bot の分布で、読んで投げると2〜3、乱れ投げは4〜5、何もしないと1になる目盛
  const stars = clamp(Math.round((S.chaos / 1000 + S.used / 8 + (S.deer.length - DEER_START) / 40 - 2) / 2), 1, 5)
  const ok = S.passed >= 3
  let line, title
  // 終わり方ごとの一言（飲み込まれたのは、本当にバスが飲み込まれた時だけ）
  if (ok) line = 'clear'; else if (mult >= 1.8 && S.used >= 8) line = 'mult'; else if (S.roadN >= 40) line = 'occupied'; else if (S.failed > 0) line = 'eaten'; else line = 'short'
  if (S.passed >= 4 && S.used <= 8) title = 'boss'; else if (ok) title = 'ok'; else if (S.dense >= 22) title = 'call'; else if (S.used >= 12) title = 'lure'; else title = 'ruin'
  S.result = { passed: S.passed, failed: S.failed, lured: S.lured, used: S.used, dense: S.dense, jams: S.jams, stars, mult, line, title, ok, deer: S.deer.length, chaosRaw: S.chaos, shoos: S.events.filter(e => e[0] === 'shoo').length }
  window.__jamResult = S.result
  if (S.sim) return
  for (const id of ['#hud', '#road', '#stallbtn']) $(id).hidden = true
  for (const e of document.querySelectorAll('.bbar')) e.remove()
  hint(''); fillResult()
  setTimeout(() => { show('result'); $('#topbtn').hidden = false }, 700)
  sfx(ok ? 'ok' : 'ng', { vol: 0.6 })
}
function fillResult() {
  const r = S.result; if (!r) return
  const Lx = L[lang]
  $('#rline').textContent = r.line === 'clear' ? Lx.lines.clear(r.passed) : r.line === 'mult' ? Lx.lines.mult(r.mult) : Lx.lines[r.line]
  const rows = [['buses', `${r.passed} / ${BUS_AT.length}`], ['lured', r.lured], ['used', r.used], ['dense', r.dense], ['jams', r.jams], ['chaos', '<span class="meter">' + Array.from({ length: 5 }, (_, i) => `<i class="${i < r.stars ? 'on' : ''}"></i>`).join('') + '</span>']]
  $('#rdl').innerHTML = rows.map(([k, v]) => `<dt>${Lx.rows[k]}</dt><dd>${v}${k === 'chaos' || k === 'buses' ? '' : Lx.unit[k]}</dd>`).join('')
  $('#rtitle').textContent = `${Lx.titleP}「${Lx.titles[r.title]}」`
}
$('#share').addEventListener('click', () => { const r = S.result, url = location.origin + location.pathname; window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(L[lang].share(r.passed, L[lang].titles[r.title])) + '&url=' + encodeURIComponent(url), '_blank') })

// ---- 描画 ----
const proj = new THREE.Vector3()
function scr(x, y, z) { proj.set(x, y, z).project(camera); const r = cv.getBoundingClientRect(); return { x: r.left + (proj.x * 0.5 + 0.5) * r.width, y: r.top + (-proj.y * 0.5 + 0.5) * r.height, ok: proj.z < 1 } }
let lastT = performance.now()
// 重い端末では自動で軽くする: 2秒ごとに fps を見て、40 を割れば解像度→影→鹿の上限の順に下げる
const PERF = { n: 0, t0: performance.now(), level: 0 }
function perfCheck(now) {
  PERF.n++; if (now - PERF.t0 < 2000) return
  const fps = PERF.n * 1000 / (now - PERF.t0); PERF.n = 0; PERF.t0 = now
  if (fps >= 40 || !S || S.preview || PERF.level >= 3) return
  PERF.level++
  if (PERF.level === 1) { renderer.setPixelRatio(Math.min(1.25, renderer.getPixelRatio())); VW = 0 }
  else if (PERF.level === 2) { shadowsOn = false; shadows.update([]) }
  else DEER_CAP_NOW = 240
  if (S && S.events) S.events.push(['perf', PERF.level, Math.round(fps)])
}
let shadowsOn = true
function render() {
  fit()
  perfCheck(performance.now())
  const now = performance.now(), rdt = Math.min(0.05, (now - lastT) / 1000); lastT = now
  if (S) {
    for (const d of S.deer) {
      let m = d.inst; if (!m) continue
      m.x = d.x; m.z = d.z; m.yaw = d.yaw
      const sp = Math.hypot(d.vx, d.vz)
      m.pose = d.st === 'eat' ? 'eat' + (3 + Math.floor(S.t * 7 + d.ph) % 2) : (d.st === 'crowd' && sp < 0.3) || d.graze && sp < 0.2 ? 'eat' + (2 + Math.floor(d.ph * 3) % 2) : sp > 2.0 ? 'run' + (Math.floor(d.ph * 1.6) % 8) : sp > 0.2 ? 'walk' + (Math.floor(d.ph * 3.2) % 8) : 'idle'
    }
    for (const s of S.sen) if (s.mesh) {
      if (!s.landed) { const k = s.t / s.fly; s.mesh.position.set(s.fx + (s.x - s.fx) * k, 1.6 + Math.sin(k * Math.PI) * 4 - k * 1.5, s.fz + (s.z - s.fz) * k); s.mesh.rotation.x = s.t * 14 }
      else { s.mesh.position.set(s.x, 0.05, s.z); s.mesh.rotation.x = 0 }
    }
    for (const b of S.buses) if (b.obj && b.obj.visible) b.obj.position.set(0, 0, b.z + 5)
    // 観光客
    for (const p of S.tour) { p.z += p.vz * rdt; if (p.z > 22) p.z = -30; if (p.z < -30) p.z = 22; p.o.position.set(p.x, 0, p.z); p.mixer.update(rdt) }
    staff.mixer.update(rdt); vendor.mixer.update(rdt)
    drawUI()
  }
  herd.update(); if (S && shadowsOn) shadows.update(S.deer); renderer.render(scene, camera)
}
function drawUI() {
  if (S.preview || S.over) return
  const rd = $('#road')
  rd.textContent = S.roadN ? L[lang].road(S.roadN) : T('clear'); rd.classList.toggle('ok', S.roadN === 0)
  // バスの我慢の残り
  S.buses.forEach((b, i) => {
    let el = document.getElementById('bb' + i)
    const show_ = b.st === 'stuck' || b.st === 'drive' && b.z < FIELD.zBot
    if (!el) { el = document.createElement('div'); el.className = 'bbar'; el.id = 'bb' + i; el.innerHTML = '<b></b>'; $('#bars').appendChild(el) }
    if (!show_ || b.st === 'gone' || b.st === 'fail' || b.st === 'fail2') { el.hidden = true; return }
    const q = scr(0, 3.6, b.z + 2); el.hidden = !q.ok; el.style.left = q.x + 'px'; el.style.top = q.y + 'px'
    el.firstChild.style.width = Math.max(0, b.pat / BUS_PATIENCE * 100) + '%'; el.classList.toggle('low', b.pat < 3)
  })
  const sb = $('#stallbtn'), q = scr(STALL.x, 2.6, STALL.z); sb.style.left = clamp(q.x, 60, innerWidth - 60) + 'px'; sb.style.top = clamp(q.y, 140, innerHeight - 10) + 'px'
  const wait = Math.ceil(S.stallT - S.t); sb.disabled = wait > 0; sb.innerHTML = wait > 0 ? L[lang].stall(wait) : T('stallOk')
}
const dbg = (() => {
  let acc = 0, last = performance.now(); const dt = 1 / 60
  const o = { paused: false, pause(p = true) { o.paused = p }, step(n = 1) { for (let i = 0; i < n; i++) update(dt); render() } }
  function f(now) { requestAnimationFrame(f); const e = Math.min(0.1, (now - last) / 1000); last = now; if (!o.paused) { acc += e; let k = 0; while (acc >= dt && k++ < 6) { acc -= dt; update(dt) } if (k >= 6) acc = 0 } render() }
  requestAnimationFrame(f); return o
})()
$('#start').addEventListener('click', () => start())
$('#retry').addEventListener('click', () => { Snd.init(); start() })
start(3, { preview: true }); show('title'); $('#load').hidden = true

// ---- 人の速さの bot（検査用） ----
// read（読んで投げる）: 1〜1.6秒おきに見て、次のバスの前の道にいる一番大きな塊を探し、その塊の外側の芝に投げる。手が動くのは0.5〜0.9秒あと
// spam（乱れ投げ）: 同じ速さで、場所を見ずに投げ続け、たまに適当に追い払う／idle: 何もしない
function makeBot(mode, seed) {
  const R = rng(seed * 13 + 5), q = []
  let next = 1.5
  const later = (dly, f) => q.push([S.t + dly, f])
  return () => {
    for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= S.t) { const f = q[j][1]; q.splice(j, 1); f() }
    if (mode === 'idle' || S.t < next) return
    next = S.t + (mode === 'spam' ? 0.8 + R() * 0.5 : 1.0 + R() * 0.6)
    const dly = 0.5 + R() * 0.4
    if (S.left <= 2 && S.t >= S.stallT) later(dly, buyStall)
    if (mode === 'spam') {
      if (R() < 0.25) { const ax = (R() - 0.5) * 30, az = -25 + R() * 40; later(dly, () => shoo(ax, az, ax + (R() - 0.5) * 8, az + (R() - 0.5) * 8)) }
      else { const x = (R() - 0.5) * 34, z = -30 + R() * 50; later(dly, () => throwAt(x, z)) }
      return
    }
    // 次のバス（来ているか、8秒以内に来る）の前の区間
    const b = S.buses.find(b => b.st === 'drive' || b.st === 'stuck')
    const soon = b || (S.busI < BUS_AT.length && BUS_AT[S.busI] - S.t < 8)
    const zFront = b ? b.z : FIELD.zBot
    // 道の上の鹿を 4m ごとに数える
    const bins = new Map()
    for (const d of S.deer) if (Math.abs(d.x) < ROAD + 0.4 && d.z < zFront && d.z > FIELD.zTop) { const k = Math.floor(d.z / 4); const o = bins.get(k) || { n: 0, sx: 0, sz: 0 }; o.n++; o.sx += d.x; o.sz += d.z; bins.set(k, o) }
    let best = null; for (const o of bins.values()) { const sc = o.n + (b ? Math.max(0, 6 - (zFront - o.sz / o.n) / 4) : 0); if (!best || sc > best.sc) best = { ...o, sc } }
    // 止まったバスの目の前の少数は、外へ追い払う
    if (b && b.st === 'stuck') {
      const fr = S.deer.filter(d => Math.abs(d.x) < 1.9 && d.z < b.z + 0.5 && d.z > b.z - 3.2)
      if (fr.length && fr.length <= 5) { const ax = fr.reduce((a, d) => a + d.x, 0) / fr.length, az = fr[0].z, sx = ax >= 0 ? 1 : -1; later(dly, () => shoo(-sx * 0.5, az + 1, sx * 4, az)); return }
    }
    if (!best || best.n < 3 || !(soon || best.n > 10)) return
    const cx = best.sx / best.n, cz = best.sz / best.n
    // 同じ所にまだ食べられていないせんべいがあれば待つ
    if (S.sen.some(s => !s.eaten && Math.hypot(s.x - cx, s.z - cz) < 10)) return
    if (S.left <= 1 && S.busI < BUS_AT.length - 1 && !b) return
    const side = Math.abs(cx) > 0.4 ? Math.sign(cx) : (R() < 0.5 ? -1 : 1)
    const tx = side * (8.5 + R() * 3), tz = cz - 1 + (R() - 0.5) * 3
    later(dly, () => throwAt(tx + (R() - 0.5) * 1.5, tz))
  }
}
function sim(mode, seed) {
  dbg.pause(true)
  start(seed, { sim: true }); S.bot = makeBot(mode, seed)
  while (!S.over && S.t < DUR + 1) update(1 / 30)
  const r = { mode, seed, ...S.result, throws: S.used }
  S = null; dbg.pause(false); start(3, { preview: true }); show('title')
  return r
}
window.__jam = {
  dbg, get S() { return S }, sim, throwAt, shoo, buyStall,
  addDeer: (x, z) => S && addDeer(x, z),
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr: renderer.getPixelRatio() }),
  autoplay: (mode = 'read', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  endNow: () => { if (S) end() },
  world: () => S ? { t: S.t, deer: S.deer.length, road: S.roadN, left: S.left, used: S.used, passed: S.passed, failed: S.failed, over: S.over, buses: S.buses.map(b => [b.st, +b.z.toFixed(1)]) } : null,
  // 地面の点の画面座標（本物の指で押す検査用）
  screenOf: (x, z) => scr(x, 0, z),
}
window.__jamReady = true
