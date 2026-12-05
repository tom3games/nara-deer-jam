// 鹿の絵（Quaternius Deer・CC0）。骨付きモデルを、ポーズごとに固定の形へ焼き込み、InstancedMesh で何百頭も出す
import * as THREE from 'three'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js'

let bakedPromise = null
// poses: {名前: [clip, 0..1の位置]} の配列から焼く
export function loadDeer(base = '../') {
  if (bakedPromise) return bakedPromise
  bakedPromise = new Promise((ok, ng) => {
    // fetch で受け取ってから組み立てる（load の途中経過の読み方だと Chromium が受け取り済みの通信を中断と記録した）
    fetch(base + 'assets/deer.glb').then(r => r.arrayBuffer()).then(ab => new GLTFLoader().parse(ab, base + 'assets/', gltf => ok(bake(gltf)), ng)).catch(ng)
  })
  return bakedPromise
}

const SPEC = (() => {
  const s = []
  for (let i = 0; i < 8; i++) s.push(['walk' + i, 'Walk', i / 8])
  for (let i = 0; i < 8; i++) s.push(['run' + i, 'Gallop', i / 8])
  s.push(['idle', 'Idle', 0], ['idle2', 'Idle_2', 0.3], ['low', 'Idle_Headlow', 0.5])
  // 頭を下げる深さ 0..4（Eating の頭の位置を時間で拾う）
  for (let i = 0; i < 6; i++) s.push(['eat' + i, 'Eating', i / 6])
  return s
})()

function bake(gltf) {
  const scene = gltf.scene
  const clips = {}
  for (const a of gltf.animations) clips[a.name.replace('AnimalArmature|', '')] = a
  const mixer = new THREE.AnimationMixer(scene)
  const skinned = []
  scene.traverse(o => { if (o.isSkinnedMesh) skinned.push(o) })
  const geos = {}
  const v = new THREE.Vector3()
  let norm = null
  for (const [name, clipName, f] of SPEC) {
    mixer.stopAllAction()
    const clip = clips[clipName] || clips.Idle
    const act = mixer.clipAction(clip); act.play(); act.paused = true
    act.time = clip.duration * f; mixer.update(0)
    scene.updateMatrixWorld(true)
    const parts = []
    for (const m of skinned) {
      m.skeleton.update()
      const pos = m.geometry.attributes.position, n = pos.count
      const arr = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); arr.set([v.x, v.y, v.z], i * 3) }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
      if (m.geometry.index) g.setIndex(m.geometry.index.clone())
      const mat = Array.isArray(m.material) ? m.material[0] : m.material
      const c = mat.color.clone()
      const isEye = /Eye/i.test(mat.name)
      const col = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      parts.push(g)
    }
    const merged = mergeGeometries(parts.map(p => p.toNonIndexed ? p.toNonIndexed() : p), false)
    merged.computeVertexNormals()
    if (!norm) {
      // 大きさ・向きをそろえる（体長1・足が y=0・頭が +Z）
      merged.computeBoundingBox()
      const bb = merged.boundingBox, sz = new THREE.Vector3(); bb.getSize(sz)
      norm = { bb: bb.clone(), sz }
    }
    geos[name] = merged
  }
  // 向き: 体の長い軸と、目（暗い小さい色）の側を頭とみなす
  const g0 = geos.idle
  const sz = norm.sz
  const longX = sz.x > sz.z
  // 頭の側: 頂点のうち最も高い y 付近（角）の長軸方向の平均 を使う
  const pos = g0.attributes.position
  let hs = 0, hn = 0
  const top = norm.bb.max.y - sz.y * 0.15
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > top) { hs += longX ? pos.getX(i) : pos.getZ(i); hn++ }
  const headSign = Math.sign(hs / Math.max(1, hn) - (longX ? (norm.bb.min.x + norm.bb.max.x) / 2 : (norm.bb.min.z + norm.bb.max.z) / 2)) || 1
  const len = longX ? sz.x : sz.z
  const S = 1 / len
  const cx = (norm.bb.min.x + norm.bb.max.x) / 2, cz = (norm.bb.min.z + norm.bb.max.z) / 2, y0 = norm.bb.min.y
  const m4 = new THREE.Matrix4()
  const rot = new THREE.Matrix4().makeRotationY(longX ? (headSign > 0 ? -Math.PI / 2 : Math.PI / 2) : (headSign > 0 ? 0 : Math.PI))
  m4.multiply(rot).multiply(new THREE.Matrix4().makeScale(S, S, S)).multiply(new THREE.Matrix4().makeTranslation(-cx, -y0, -cz))
  for (const k in geos) { geos[k].applyMatrix4(m4); geos[k].computeVertexNormals(); geos[k].computeBoundingSphere() }
  return { geos, names: SPEC.map(s => s[0]), height: sz.y * S }
}

// 群れ。各頭 {x,z,yaw,pose,s,tint,y,pitch}。毎フレーム update() で並べ直す
export class Herd {
  constructor(scene, baked, cap = 400) {
    this.cap = cap; this.baked = baked; this.deer = []; this.meshes = {}
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true })
    for (const n of baked.names) {
      const im = new THREE.InstancedMesh(baked.geos[n], this.mat, cap)
      im.count = 0; im.frustumCulled = false; im.castShadow = false
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)
      scene.add(im); this.meshes[n] = im
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color()
    this.counts = {}
  }
  add(d) { d.s = d.s || 1; d.tint = d.tint ?? 1; d.pose = d.pose || 'idle'; d.y = d.y || 0; d.pitch = d.pitch || 0; d.roll = d.roll || 0; this.deer.push(d); return d }
  update() {
    for (const n in this.meshes) this.meshes[n].count = 0
    for (const d of this.deer) {
      if (d.hidden) continue
      const im = this.meshes[d.pose]; if (!im || im.count >= this.cap) continue
      const i = im.count++
      this._e.set(d.pitch, d.yaw || 0, d.roll, 'YXZ'); this._q.setFromEuler(this._e)
      this._p.set(d.x, d.y, d.z); this._s.setScalar(d.s)
      this._m.compose(this._p, this._q, this._s); im.setMatrixAt(i, this._m)
      this._c.setScalar(d.tint); if (d.color) this._c.copy(d.color).multiplyScalar(d.tint); im.setColorAt(i, this._c)
    }
    for (const n in this.meshes) { const im = this.meshes[n]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true }
  }
}
