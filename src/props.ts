import * as THREE from 'three'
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
  const pos: number[] = [], idx: number[] = [], p = new THREE.Vector3()
  for (let i = 0; i <= rows; i++) {
    curve.getPointAt(i / rows, p)
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2, r = radius(i / rows, a)
      const c = Math.cos(a) * r, s = Math.sin(a) * r, n = f.normals[i], b = f.binormals[i]
      pos.push(p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s)
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1
    idx.push(a, a + 1, b, b, a + 1, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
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
// colours stored per vertex, which is cheaper to draw
export function chilli(kind: 'red' | 'green', high: boolean) {
  const [rows, cols] = high ? [56, 28] : [26, 14]
  const body = sweep(
    new THREE.CatmullRomCurve3([V(0, 0.5), V(0.03, 0.25), V(0.01, -0.05), V(-0.09, -0.34), V(-0.24, -0.56)]),
    (s, a) => {
      const r = 0.088 * Math.pow(Math.min(1, s / 0.07), 0.45) * Math.pow(Math.max(0, 1 - Math.pow(s, 2.1)), 0.72)
      return Math.max(0.0005, r * (1 + 0.05 * Math.sin(a * 3 + s * 5) + 0.03 * Math.sin(s * 34 + a * 2) * (1 - s)))
    }, rows, cols)
  const hi = new THREE.Color(kind === 'red' ? '#d3170c' : '#4f8a1c'), lo = new THREE.Color(kind === 'red' ? '#8c0806' : '#2c5a12')
  paint(body, (_, y) => lo.clone().lerp(hi, THREE.MathUtils.smoothstep(y, -0.6, 0.2)))
  const stem = sweep(
    new THREE.CatmullRomCurve3([V(0, 0.44), V(0, 0.5), V(-0.005, 0.56), V(0.03, 0.68), V(0.1, 0.8)]),
    (s, a) => (s < 0.16 ? 0.08 + 0.012 * Math.cos(a * 5) : s < 0.36 ? THREE.MathUtils.lerp(0.085, 0.024, THREE.MathUtils.smoothstep(s, 0.16, 0.36)) : s > 0.985 ? 0.001 : 0.021 + 0.012 * s * s), high ? 36 : 18, high ? 20 : 10)
  const g0 = new THREE.Color('#5b7d1e'), g1 = new THREE.Color('#7f8a3c')
  paint(stem, (_, y) => g0.clone().lerp(g1, THREE.MathUtils.smoothstep(y, 0.5, 0.8)))
  return mergeGeometries([body, stem])!
}

// Piquin: the tiny round one
export function piquin(high: boolean) {
  const [rows, cols] = high ? [24, 18] : [12, 10]
  const body = sweep(new THREE.LineCurve3(V(0, 0.16), V(0, -0.18)), (s) => Math.max(0.0005, 0.082 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.62)), rows, cols)
  paint(body, (_, y) => new THREE.Color('#a90d05').lerp(new THREE.Color('#ea3a10'), THREE.MathUtils.smoothstep(y, -0.18, 0.16)))
  const stem = sweep(new THREE.CatmullRomCurve3([V(0, 0.14), V(0, 0.2), V(0.03, 0.3)]), (s) => (s < 0.2 ? 0.036 : 0.012), 10, 8)
  paint(stem, () => new THREE.Color('#6c8a2a'))
  return mergeGeometries([body, stem])!
}

// A clove of garlic, a bit lumpy so it doesn't look like an egg
export function garlic(high: boolean) {
  const [rows, cols] = high ? [36, 24] : [18, 12]
  const g = sweep(new THREE.CatmullRomCurve3([V(0.06, 0.27), V(0.01, 0.14), V(0, 0), V(0.03, -0.17)]),
    (s, a) => Math.max(0.0005, 0.12 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(s, 1.35))), 0.7) * (1 + 0.2 * Math.cos(a) * Math.cos(a) + 0.03 * Math.cos(a * 7))), rows, cols)
  return paint(g, (_, y) => new THREE.Color('#f3e2c4').lerp(new THREE.Color('#b98a55'), THREE.MathUtils.smoothstep(y, 0.12, 0.27) + THREE.MathUtils.smoothstep(-y, 0.11, 0.18) * 0.8))
}

// The ribbon of sauce that spirals up around the bottle, plus the loose drops
export function makeSplash(high: boolean) {
  const ROWS = high ? 200 : 110, COLS = high ? 18 : 10, N = high ? 210 : 90
  const mat = new THREE.MeshPhysicalMaterial({ color: '#a01c06', emissive: '#5a0a02', emissiveIntensity: 0.25, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.35 })
  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array((ROWS + 1) * (COLS + 1) * 3), nor = new Float32Array(pos.length), idx: number[] = []
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
    const a = i * (COLS + 1) + j, b = a + COLS + 1
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setIndex(idx)
  const ribbon = new THREE.Mesh(geo, mat)
  ribbon.frustumCulled = false
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, high ? 24 : 14, high ? 16 : 10), mat, N)
  drops.frustumCulled = false
  const r = rng(11)
  const seeds = Array.from({ length: N }, () => ({ lag: Math.pow(r(), 1.5), side: r() < 0.62 ? -1 : 1, o: V((r() - 0.5) * 2, (r() - 0.5) * 2, (r() - 0.5) * 2), s: 0.007 + 0.05 * Math.pow(r(), 3.4), p: r() * 6.28 }))
  const group = new THREE.Group()
  group.add(ribbon, drops)

  // Where the sauce is at any point along the spiral
  const path = (s: number, time: number, out: THREE.Vector3) => {
    const a = 0.1 + s * Math.PI * 3.4 + time * 0.12
    const rad = 0.62 + 0.16 * Math.sin(s * 5.2 + 0.6) + 0.035 * Math.sin(s * 17 + time * 0.7)
    return out.set(Math.sin(a) * rad, -1.5 + s * 2.9 + 0.1 * Math.sin(s * 9 + time * 0.5), Math.cos(a) * rad)
  }
  const p = V(0, 0), q = V(0, 0), t = V(0, 0), n = V(0, 0), b = V(0, 0), up = V(0, 1), nn = V(0, 0)
  const m = new THREE.Matrix4(), quat = new THREE.Quaternion(), sc = V(1, 1, 1)

  // a and bEnd are how far along the spiral the sauce starts and stops
  const update = (a: number, bEnd: number, time: number) => {
    const len = bEnd - a
    group.visible = len > 0.01
    if (!group.visible) return
    // Thin at both ends with a few fat bits in the middle
    const width = (k: number, s: number) => {
      const taper = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 0.75))), 0.7)
      const beads = 1 + 0.3 * Math.sin(s * 31 + time * 0.6) + 0.22 * Math.sin(s * 53 - time * 0.4)
      return 0.062 * taper * beads * Math.min(1, len * 3) + 0.0004
    }
    for (let i = 0; i <= ROWS; i++) {
      const k = i / ROWS, s = a + len * k
      path(s, time, p); path(s + 0.004, time, q)
      t.subVectors(q, p).normalize(); n.crossVectors(t, up).normalize(); b.crossVectors(n, t)
      const w = width(k, s), slope = (width(Math.min(1, k + 0.004), s + 0.004 * len) - w) / (0.004 * len * 11)
      for (let j = 0; j <= COLS; j++) {
        const an = (j / COLS) * Math.PI * 2, c = Math.cos(an), d = Math.sin(an), o = (i * (COLS + 1) + j) * 3
        // Flatten it a bit so it looks like liquid and not a hose
        const x = c * w * 0.62, y = d * w * 1.35
        pos[o] = p.x + n.x * x + b.x * y; pos[o + 1] = p.y + n.y * x + b.y * y; pos[o + 2] = p.z + n.z * x + b.z * y
        nn.copy(n).multiplyScalar(c / 0.62).addScaledVector(b, d / 1.35).normalize().addScaledVector(t, -slope).normalize()
        nor[o] = nn.x; nor[o + 1] = nn.y; nor[o + 2] = nn.z
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true
    seeds.forEach((e, i) => {
      const s = e.side < 0 ? a + len * 0.3 - e.lag * 0.55 : a + len * (0.2 + 0.8 * e.lag) + e.lag * 0.12
      path(s, time, p)
      const spread = 0.05 + 0.2 * e.lag
      p.addScaledVector(e.o, spread); p.y += Math.sin(time * 0.6 + e.p) * 0.02
      const rr = Math.hypot(p.x, p.z)
      if (rr < 0.46) { p.x *= 0.46 / rr; p.z *= 0.46 / rr } // keep drops out of the glass
      const live = THREE.MathUtils.smoothstep(s, -0.35, -0.05) * (1 - THREE.MathUtils.smoothstep(s, 1.15, 1.4)) * Math.min(1, len * 4)
      const z = Math.max(1e-5, e.s * live)
      drops.setMatrixAt(i, m.compose(p, quat, sc.set(z, z * (1 + 0.16 * Math.sin(time * 1.1 + e.p)), z)))
    })
    drops.instanceMatrix.needsUpdate = true
  }
  return { group, update, mat }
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
