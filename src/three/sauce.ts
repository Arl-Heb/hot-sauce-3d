import * as THREE from 'three'
import type { Tier } from '../config'
import { rng } from './peppers'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { lerp, smoothstep } = THREE.MathUtils

// The ribbon of sauce that spirals up around the bottle, plus the loose drops.
// It's not a real fluid simulation, just a tube whose shape is worked out again
// every frame. Real sauce pulls into sheets, bunches up into beads and leaves thin
// strings behind, so that's what the maths below is copying
export function makeSauce(tier: Tier, flecks: THREE.Texture, grain: THREE.Texture | null) {
  const high = tier === 'high'
  const COLS = high ? 14 : 10, N = high ? 190 : 76
  // One fat strand and a few thin ones that keep peeling off it and joining back on
  const STRANDS = [
    { rows: high ? 180 : 78, size: 1, stray: 0, phase: 0, lo: 0, hi: 1 },
    { rows: high ? 110 : 46, size: 0.36, stray: 0.13, phase: 0.4, lo: 0.1, hi: 0.97 },
    { rows: high ? 90 : 36, size: 0.24, stray: 0.17, phase: 2.5, lo: 0.3, hi: 1.02 },
    { rows: high ? 70 : 0, size: 0.17, stray: 0.2, phase: 4.4, lo: 0.02, hi: 0.7 },
  ].filter((s) => s.rows)
  const RINGS = STRANDS.reduce((n, s) => n + s.rows + 1, 0)
  // The light version swaps the clear coat for one shinier surface, which is a lot cheaper
  const mat = !high ? new THREE.MeshStandardMaterial({ map: flecks, color: '#e0604a', emissive: '#4a0a02', emissiveIntensity: 0.22, roughness: 0.17, envMapIntensity: 1.1 }) : new THREE.MeshPhysicalMaterial({
    map: flecks, color: '#e0604a', emissive: '#4a0a02', emissiveIntensity: 0.22,
    roughness: 0.3, roughnessMap: grain, bumpMap: grain, bumpScale: 0.5, clearcoat: 0.85, clearcoatRoughness: 0.09, envMapIntensity: 0.95,
  })
  // Thin sauce lets light through and goes orange, thick sauce stays deep red.
  // That difference is most of what makes it read as liquid and not plastic
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
      outgoingLight *= mix(vec3(1.12, 0.92, 0.8), vec3(0.86, 0.74, 0.7), smoothstep(0.25, 0.95, facing));
      outgoingLight += vec3(0.6, 0.1, 0.008) * pow(1.0 - facing, 2.2) * 0.4;
      #include <opaque_fragment>`)
  }
  const dropMat = mat.clone()
  dropMat.onBeforeCompile = mat.onBeforeCompile

  const geo = new THREE.BufferGeometry()
  const pos = new Float32Array(RINGS * (COLS + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array(RINGS * (COLS + 1) * 2), idx: number[] = []
  let ring = 0
  for (const { rows } of STRANDS) for (let i = 0; i <= rows; i++, ring++) for (let j = 0; j <= COLS; j++) {
    const a = ring * (COLS + 1) + j, b = a + COLS + 1
    uv.set([(j / COLS) * 0.35, (i / rows) * 3.2], a * 2)
    if (i < rows && j < COLS) idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const posAttr = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), norAttr = new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('position', posAttr); geo.setAttribute('normal', norAttr)
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setIndex(idx)
  const ribbon = new THREE.Mesh(geo, mat)
  ribbon.frustumCulled = false; ribbon.castShadow = high

  // Drops are pulled out of round a little, since nothing mid-air is a perfect ball
  const dropGeo = new THREE.SphereGeometry(1, high ? 14 : 10, high ? 10 : 8)
  const dp = dropGeo.attributes.position
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), y = dp.getY(i), z = dp.getZ(i), k = 1 + 0.07 * Math.sin(x * 2.6 + 1) * Math.cos(z * 2.2) + 0.05 * Math.sin(y * 3.1 + x)
    dp.setXYZ(i, x * k, y * k * (y > 0 ? 1 + 0.22 * y * y : 1), z * k)
  }
  dropGeo.computeVertexNormals()
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, N)
  drops.frustumCulled = false; drops.castShadow = high
  const r = rng(11)
  const seeds = Array.from({ length: N }, () => ({ lag: Math.pow(r(), 1.5), side: r() < 0.62 ? -1 : 1, o: V((r() - 0.5) * 2, (r() - 0.5) * 2, (r() - 0.5) * 2), s: 0.006 + 0.046 * Math.pow(r(), 4), p: r() * 6.28, pull: 0.1 + r() * 0.75 }))
  const group = new THREE.Group()
  group.add(ribbon, drops)

  // Where the sauce is at any point along the spiral
  const path = (s: number, time: number, out: THREE.Vector3) => {
    const a = -0.5 + s * Math.PI * 3.4 + time * 0.12
    const rad = 0.61 + 0.17 * Math.sin(s * 5.2 + 0.6) + 0.045 * Math.sin(s * 13 + time * 0.55) + 0.02 * Math.sin(s * 29 - time * 0.8)
    return out.set(Math.sin(a) * rad, -1.5 + s * 2.9 + 0.12 * Math.sin(s * 9 + time * 0.5) + 0.03 * Math.sin(s * 23 - time * 0.4), Math.cos(a) * rad)
  }
  const p = V(), q = V(), t = V(), n = V(), b = V(), n1 = V(), b1 = V(), up = V(0, 1), nn = V()
  const m = new THREE.Matrix4(), quat = new THREE.Quaternion(), sc = V(1, 1, 1)

  // from and until are how far along the spiral the sauce starts and stops
  const update = (from: number, until: number, time: number) => {
    const len = until - from
    group.visible = len > 0.01
    if (!group.visible) return
    // Long thin tail, a fat belly, then a blunt leading edge with beads forming
    const width = (k: number, s: number) => {
      const taper = Math.pow(smoothstep(k, 0, 0.62), 1.25) * Math.pow(Math.max(0, 1 - Math.pow(k, 9)), 0.5)
      const lumps = 1 + 0.36 * Math.sin(s * 19 + time * 0.6) + 0.26 * Math.sin(s * 47 - time * 0.45) + 0.16 * Math.sin(s * 83 + time * 0.9)
      return 0.064 * taper * lumps * Math.min(1, len * 3) + 0.0035 * smoothstep(k, 0, 0.05) * (1 - smoothstep(k, 0.97, 1)) + 0.0002
    }
    let v = 0
    for (const strand of STRANDS) for (let i = 0; i <= strand.rows; i++) {
      const k = i / strand.rows, s = from + len * lerp(strand.lo, strand.hi, k)
      path(s, time, p); path(s + 0.004, time, q)
      t.subVectors(q, p).normalize(); n1.crossVectors(t, up).normalize(); b1.crossVectors(n1, t)
      // Thin strands wander off to one side and back, crossing the main one as they go
      const stray = strand.stray * Math.sin(s * 15 + strand.phase + time * 0.2) * smoothstep(k, 0, 0.2)
      p.addScaledVector(b1, stray).addScaledVector(n1, stray * 0.5 * Math.cos(s * 9 + strand.phase))
      // Slowly twists as it goes, so you see it flat on and then edge on
      const roll = 0.9 * Math.sin(s * 6.5 + time * 0.25 + strand.phase), cr = Math.cos(roll), sr = Math.sin(roll)
      n.copy(n1).multiplyScalar(cr).addScaledVector(b1, sr); b.copy(b1).multiplyScalar(cr).addScaledVector(n1, -sr)
      const at = s + strand.phase, w = width(k, at) * strand.size
      const slope = (width(Math.min(1, k + 0.004), at + 0.004 * len) * strand.size - w) / (0.004 * len * 11)
      const thin = 0.36 + 0.3 * (0.5 + 0.5 * Math.sin(s * 12 - time * 0.3)), wide = 1.8 - thin
      for (let j = 0; j <= COLS; j++, v += 3) {
        const an = (j / COLS) * Math.PI * 2, c = Math.cos(an), d = Math.sin(an)
        // The sheet curls over a little at its edges
        const x = (c * thin + 0.45 * d * d) * w, y = d * w * wide
        pos[v] = p.x + n.x * x + b.x * y; pos[v + 1] = p.y + n.y * x + b.y * y; pos[v + 2] = p.z + n.z * x + b.z * y
        nn.copy(n).multiplyScalar(c / thin).addScaledVector(b, (d - 0.9 * c * d) / wide).normalize().addScaledVector(t, -slope).normalize()
        nor[v] = nn.x; nor[v + 1] = nn.y; nor[v + 2] = nn.z
      }
    }
    posAttr.needsUpdate = norAttr.needsUpdate = true
    seeds.forEach((e, i) => {
      const s = e.side < 0 ? from + len * 0.3 - e.lag * 0.55 : from + len * (0.2 + 0.8 * e.lag) + e.lag * 0.12
      path(s, time, p); path(s + 0.01, time, q)
      // Stretch each drop along the way it's travelling
      quat.setFromUnitVectors(up, t.subVectors(q, p).normalize())
      p.addScaledVector(e.o, 0.05 + 0.2 * e.lag); p.y += Math.sin(time * 0.6 + e.p) * 0.02
      const rr = Math.hypot(p.x, p.z)
      if (rr < 0.46) { p.x *= 0.46 / rr; p.z *= 0.46 / rr } // keep drops out of the glass
      const live = smoothstep(s, -0.35, -0.05) * (1 - smoothstep(s, 1.15, 1.4)) * Math.min(1, len * 4)
      const z = Math.max(1e-5, e.s * live), long = 1 + e.pull * (0.8 + 0.2 * Math.sin(time * 1.1 + e.p))
      drops.setMatrixAt(i, m.compose(p, quat, sc.set(z / Math.sqrt(long), z * long, z / Math.sqrt(long))))
    })
    drops.instanceMatrix.needsUpdate = true
  }
  return { group, update, dropMat, dropGeo }
}
