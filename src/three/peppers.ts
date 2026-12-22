import * as THREE from 'three'
import type { Tier } from '../config'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Random numbers from a seed, so the peppers land in the same spots every visit
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Colours a shape per vertex based on where each point sits
function paint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => THREE.Color) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

// Makes a tube along a curve that can get fatter and thinner as it goes. All
// the peppers and the garlic are made with this
function sweep(curve: THREE.Curve<THREE.Vector3>, radius: (s: number, a: number) => number, rows: number, cols: number) {
  const f = curve.computeFrenetFrames(rows, false)
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [], p = new THREE.Vector3()
  for (let i = 0; i <= rows; i++) {
    curve.getPointAt(i / rows, p)
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2, r = radius(i / rows, a)
      const c = Math.cos(a) * r, s = Math.sin(a) * r, n = f.normals[i], b = f.binormals[i]
      uvs.push((j / cols) * 2, (i / rows) * 4)
      pos.push(p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s)
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1
    idx.push(a, a + 1, b, b, a + 1, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Match up the lighting where the tube joins, otherwise you get a visible line
  const n = g.attributes.normal
  for (let i = 0; i <= rows; i++) {
    const a = i * (cols + 1), b = a + cols
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l)
  }
  return g
}

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)

// Arbol chilli: the long skinny one. The skin and stem are one mesh with the
// colours stored per vertex, which is cheaper to draw. No two peppers grow the
// same, so each shape number bends, thins and wrinkles its own way
export function chilli(kind: 'red' | 'green', tier: Tier, shape: number) {
  const r = rng(shape * 97 + (kind === 'red' ? 1 : 2))
  const [rows, cols] = tier === 'high' ? [40, 16] : [22, 12]
  const bend = 0.5 + r() * 1.1, kink = (r() - 0.5) * 0.16, twist = (r() - 0.5) * 0.3, girth = 0.076 + r() * 0.02, phase = r() * 6
  const body = sweep(
    new THREE.CatmullRomCurve3([V(0, 0.5), V(0.03 + kink * 0.4, 0.25), V(0.01 + kink, -0.05, twist * 0.3), V(-0.09 * bend, -0.34, twist * 0.6), V(-0.26 * bend, -0.6, twist)]),
    (s, a) => {
      const base = girth * Math.pow(Math.min(1, s / 0.07), 0.45) * Math.pow(Math.max(0, 1 - Math.pow(s, 2.1)), 0.72)
      // Dents and wrinkles are deeper by the stem, like a real dried-out shoulder
      const dents = 0.07 * Math.sin(a * 3 + s * 5 + phase) + 0.035 * Math.sin(s * 34 + a * 2 + phase) * (1 - s) + 0.04 * Math.sin(s * 11 + phase * 2)
      return Math.max(0.0005, base * (1 + dents))
    }, rows, cols)
  const hi = new THREE.Color(kind === 'red' ? '#cf150b' : '#5a921f'), lo = new THREE.Color(kind === 'red' ? '#7c0705' : '#2a5611'), warm = new THREE.Color(kind === 'red' ? '#e2420f' : '#8fb032')
  paint(body, (x, y, z) => lo.clone().lerp(hi, THREE.MathUtils.smoothstep(y, -0.6, 0.2)).lerp(warm, 0.28 * Math.max(0, Math.sin(y * 7 + x * 20 + z * 14 + phase))))
  const lean = 0.05 + r() * 0.12
  const stem = sweep(
    new THREE.CatmullRomCurve3([V(0, 0.44), V(0, 0.5), V(-0.005, 0.56), V(lean * 0.35, 0.68), V(lean, 0.8)]),
    (s, a) => (s < 0.16 ? girth * 0.92 + 0.012 * Math.cos(a * 5) : s < 0.36 ? THREE.MathUtils.lerp(girth * 0.96, 0.022, THREE.MathUtils.smoothstep(s, 0.16, 0.36)) : s > 0.985 ? 0.001 : 0.019 + 0.013 * s * s), tier === 'high' ? 22 : 14, tier === 'high' ? 10 : 8)
  const g0 = new THREE.Color('#55781c'), g1 = new THREE.Color('#8a8a42')
  paint(stem, (_, y) => g0.clone().lerp(g1, THREE.MathUtils.smoothstep(y, 0.5, 0.8)))
  const g = mergeGeometries([body, stem])!
  body.dispose(); stem.dispose()
  return g
}

// Piquin: the tiny round one
export function piquin(tier: Tier) {
  const [rows, cols] = tier === 'high' ? [16, 12] : [10, 9]
  const body = sweep(new THREE.LineCurve3(V(0, 0.16), V(0, -0.18)), (s, a) => Math.max(0.0005, 0.082 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.62) * (1 + 0.045 * Math.sin(a * 3 + s * 4))), rows, cols)
  paint(body, (_, y) => new THREE.Color('#a90d05').lerp(new THREE.Color('#ea3a10'), THREE.MathUtils.smoothstep(y, -0.18, 0.16)))
  const stem = sweep(new THREE.CatmullRomCurve3([V(0, 0.14), V(0, 0.2), V(0.03, 0.3)]), (s) => (s < 0.2 ? 0.036 : 0.012), 6, 6)
  paint(stem, () => new THREE.Color('#6c8a2a'))
  const g = mergeGeometries([body, stem])!
  body.dispose(); stem.dispose()
  return g
}

// A clove of garlic, a bit lumpy so it doesn't look like an egg
export function garlic(tier: Tier) {
  const [rows, cols] = tier === 'high' ? [24, 18] : [16, 12]
  const g = sweep(new THREE.CatmullRomCurve3([V(0.06, 0.27), V(0.01, 0.14), V(0, 0), V(0.03, -0.17)]),
    (s, a) => Math.max(0.0005, 0.12 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(s, 1.35))), 0.7) * (1 + 0.2 * Math.cos(a) * Math.cos(a) + 0.03 * Math.cos(a * 7) + 0.04 * Math.sin(a * 2 + s * 6))), rows, cols)
  return paint(g, (_, y) => new THREE.Color('#f3e2c4').lerp(new THREE.Color('#b98a55'), THREE.MathUtils.smoothstep(y, 0.12, 0.27) + THREE.MathUtils.smoothstep(-y, 0.11, 0.18) * 0.8))
}

// Takes a picture of a pepper and blurs it, for the ones right up close to the
// camera. Way cheaper than doing real depth of field every frame
export function blurredSprite(renderer: THREE.WebGLRenderer, env: THREE.Texture, geo: THREE.BufferGeometry, mat: THREE.Material, radius: number) {
  const S = 160
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 })
  const scene = new THREE.Scene(); scene.environment = env
  const mesh = new THREE.Mesh(geo, mat); mesh.rotation.set(0.3, 0.5, 0.7); mesh.scale.setScalar(0.8)
  const light = new THREE.DirectionalLight('#fff', 2.5); light.position.set(-1, 2, 2)
  scene.add(mesh, light)
  const cam = new THREE.OrthographicCamera(-0.85, 0.85, 0.85, -0.85, -5, 5)
  const old = renderer.getClearAlpha()
  renderer.setClearAlpha(0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam)
  const raw = new Uint8Array(S * S * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, S, S, raw)
  renderer.setRenderTarget(null); renderer.setClearAlpha(old); rt.dispose()
  let src = Float32Array.from(raw)
  for (let i = 0; i < src.length; i += 4) { const k = src[i + 3] / 255; src[i] *= k; src[i + 1] *= k; src[i + 2] *= k }
  const w = radius * 2 + 1
  // Blur sideways then up and down, three times each
  for (let pass = 0; pass < 6; pass++) {
    const dst = new Float32Array(src.length), step = pass % 2 ? S * 4 : 4, line = pass % 2 ? 4 : S * 4
    for (let l = 0; l < S; l++) for (let c = 0; c < 4; c++) {
      let sum = 0
      const at = (i: number) => (i < 0 || i >= S ? 0 : src[l * line + i * step + c])
      for (let i = -radius; i <= radius; i++) sum += at(i)
      for (let i = 0; i < S; i++) { dst[l * line + i * step + c] = sum / w; sum += at(i + radius + 1) - at(i - radius) }
    }
    src = dst
  }
  const out = new Uint8Array(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const k = src[i + 3] / 255 || 1
    // Convert back to normal screen colours, otherwise it comes out too dark
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, 255 * Math.pow(Math.min(1, src[i + c] / k / 255), 1 / 2.2))
    out[i + 3] = src[i + 3]
  }
  const tex = new THREE.DataTexture(out, S, S)
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true
  return tex
}
