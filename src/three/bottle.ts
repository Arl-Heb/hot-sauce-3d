import * as THREE from 'three'
import type { Tier } from '../config'
import labelUrl from '../assets/label.webp'
import neckUrl from '../assets/neck.webp'
import woodUrl from '../assets/wood.webp'
import sauceUrl from '../assets/sauce.webp'
// Half size ones for phones. You can't see the difference and they need a quarter of the memory
import labelSmall from '../assets/label-small.webp'
import neckSmall from '../assets/neck-small.webp'
import woodSmall from '../assets/wood-small.webp'
import sauceSmall from '../assets/sauce-small.webp'

// All the sizes here were traced off a photo of the bottle, so 1 unit = 400
// pixels in that photo. That's why the numbers look so random
const v = (x: number, y: number) => new THREE.Vector2(x, y)

// The side of the bottle from the base up to the neck, as [radius, height]
const SHOULDER: [number, number][] = [
  [0.3625, -1.0], [0.3625, 0.1], [0.361, 0.17], [0.354, 0.23], [0.337, 0.29], [0.309, 0.345], [0.275, 0.395],
  [0.245, 0.445], [0.224, 0.495], [0.2125, 0.54], [0.2075, 0.6], [0.197, 0.82], [0.1865, 1.0],
]

// Rounds off the traced outline. Without this you can see little kinks where
// the light runs over the shoulder of the bottle
function smooth(pts: [number, number][], n: number) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal')
  return c.getPoints(n).map((p) => v(p.x, p.y))
}

export type Textures = Awaited<ReturnType<typeof loadTextures>>
type Part = 'glass' | 'sauce' | 'cap' | 'insert' | 'label' | 'neck'
export type Kit = { geo: Record<Part, THREE.BufferGeometry>; mat: Record<Part, THREE.Material> }

// Loads the four images and reports progress for the loading drop
export async function loadTextures(tier: Tier, maxAniso: number, onProgress: (k: number) => void) {
  const loader = new THREE.TextureLoader()
  let done = 0
  const load = async (url: string) => {
    const t = await loader.loadAsync(url)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = maxAniso
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    onProgress(++done / 4)
    return t
  }
  const [label, neck, wood, sauce] = await Promise.all((tier === 'high' ? [labelUrl, neckUrl, woodUrl, sauceUrl] : [labelSmall, neckSmall, woodSmall, sauceSmall]).map(load))
  return { label, neck, wood, sauce }
}

// Builds the shapes and materials once so every bottle can share them. Pass in another
// kit to borrow its materials and get rougher shapes, for bottles that are small on screen
export function makeKit(tex: Textures, grain: THREE.Texture | null, tier: Tier, borrow?: Kit): Kit {
  const high = tier === 'high'
  const seg = high ? 128 : borrow ? 36 : 64
  const wall = smooth(SHOULDER, high ? 72 : borrow ? 22 : 36)

  const glassPts = [
    v(0.0001, -1.445), v(0.2, -1.45), v(0.27, -1.47), v(0.3, -1.4875), v(0.325, -1.4845), v(0.345, -1.472), v(0.357, -1.45), v(0.363, -1.42),
    v(0.3645, -1.38), v(0.3642, -1.3), v(0.3625, -1.2), ...wall,
    // Glass ring under the cap, then the lip that the cap sits over
    v(0.1862, 1.035), v(0.19, 1.044), v(0.198, 1.05), v(0.202, 1.062), v(0.2, 1.076), v(0.19, 1.085), v(0.17, 1.092),
    v(0.158, 1.1), v(0.15, 1.115), v(0.15, 1.17), v(0.148, 1.183), v(0.142, 1.19), v(0.132, 1.19), v(0.126, 1.183), v(0.124, 1.17), v(0.124, 1.0),
  ]
  // The sauce is the same shape as the glass, just slightly smaller. It stops well
  // short of the bottom, because the base of a real bottle is a thick lump of glass
  const inset = 0.017
  const saucePts = [
    v(0.0001, -1.36), v(0.24, -1.372), v(0.31, -1.37), v(0.336, -1.345), v(0.3455, -1.3),
    ...wall.map((p) => v(p.x - inset, p.y)), v(0.168, 1.01), ...(high ? [] : [v(0.15, 1.05), v(0.138, 1.09), v(0.138, 1.165)]), v(0.0001, high ? 1.0 : 1.17),
  ]

  // Wooden cap: a ball with a flat top and bottom, hollowed out underneath
  const cap: THREE.Vector2[] = [v(0.0001, 0.02), v(0.13, 0.02), v(0.152, 0.01), v(0.154, -0.172), v(0.158, -0.177)]
  for (let i = 0; i <= 40; i++) {
    const a = -0.72 + (i / 40) * (Math.PI / 2 + 0.72)
    const e = 2 / 2.35
    const c = Math.cos(a), s = Math.sin(a)
    cap.push(v(Math.max(0.0001, 0.2135 * Math.pow(Math.max(0, c), e)), (s < 0 ? -0.25 : 0.187) * Math.pow(Math.abs(s), e)))
  }
  const capGeo = new THREE.LatheGeometry(cap, seg)
  {
    // Run the wood grain straight through the ball like real timber, instead of
    // wrapping it around like a sticker
    const p = capGeo.attributes.position, uv = capGeo.attributes.uv
    const shade = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      uv.setXY(i, x * 1.7 + 0.5, (y + z) * 1.1 + 0.5)
      // Darker in the hollow and around the bottom edge, where less light gets in
      const inside = Math.hypot(x, z) < 0.156 && y < 0.03
      const k = inside ? 0.28 : 0.62 + 0.38 * THREE.MathUtils.smoothstep(y, -0.2, -0.02)
      shade.set([k, k * (inside ? 0.86 : 0.95), k * (inside ? 0.74 : 0.88)], i * 3)
    }
    capGeo.setAttribute('color', new THREE.BufferAttribute(shade, 3))
  }
  // The white plastic shaker bit you see once the cap is off
  const insertGeo = new THREE.LatheGeometry([v(0.022, 1.1), v(0.022, 1.2), v(0.027, 1.206), v(0.05, 1.206), v(0.06, 1.2), v(0.112, 1.2), v(0.132, 1.206), v(0.143, 1.205), v(0.147, 1.198), v(0.147, 1.188)], seg)

  // Labels are just thin sleeves sitting a hair outside the glass
  const strip = (r0: number, y0: number, r1: number, y1: number, turn: number) => {
    const g = new THREE.LatheGeometry([v(r0, y0), v(r1, y1)], seg)
    g.rotateY(turn)
    return g
  }

  const geo = {
    glass: new THREE.LatheGeometry(glassPts, seg),
    sauce: new THREE.LatheGeometry(saucePts, seg),
    cap: capGeo,
    insert: insertGeo,
    label: strip(0.3662, -1.275, 0.3645, 0.1675, Math.PI),
    neck: strip(0.2125, 0.5375, 0.1872, 1.0375, -Math.PI / 2),
  }
  if (borrow) return { geo, mat: borrow.mat }
  // Repeat the sauce texture so the little flecks stay small
  tex.sauce.repeat.set(3, 3)

  // Printed paper with a light varnish, and a touch of texture so it isn't plastic
  const paper = { roughness: 0.5, roughnessMap: grain, bumpMap: grain, bumpScale: 0.12, clearcoat: 0.32, clearcoatRoughness: 0.3, envMapIntensity: 0.8 }
  // Real refraction looks best but it draws the scene twice, so only bigger
  // screens get it
  const glass = high
    ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 0.09, ior: 1.52, roughness: 0.05, roughnessMap: grain, bumpMap: grain, bumpScale: 0.18, specularIntensity: 1, envMapIntensity: 1.75, attenuationColor: new THREE.Color('#dcecdf'), attenuationDistance: 0.9 })
    : new THREE.MeshStandardMaterial({ color: '#3a2a24', transparent: true, roughness: 0.02, envMapIntensity: 4, depthWrite: false })
  // Two coats of varnish and fuzzy edges cost nearly double per pixel, so the light
  // version mostly makes do with one shiny surface
  const mat = high ? {
    glass,
    sauce: new THREE.MeshPhysicalMaterial({ map: tex.sauce, color: '#d8a898', roughness: 0.45, emissive: '#6a1203', emissiveIntensity: 0.2, envMapIntensity: 0.5 }),
    cap: new THREE.MeshPhysicalMaterial({ map: tex.wood, vertexColors: true, bumpMap: tex.wood, bumpScale: 0.6, roughness: 0.58, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff0d8'), envMapIntensity: 0.8 }),
    insert: new THREE.MeshPhysicalMaterial({ color: '#f5f1e8', roughness: 0.35, clearcoat: 0.4, side: THREE.DoubleSide }),
    label: new THREE.MeshPhysicalMaterial({ map: tex.label, alphaTest: 0.5, ...paper }),
    neck: new THREE.MeshPhysicalMaterial({ map: tex.neck, ...paper }),
  } : {
    glass,
    // Keeps its clear coat, because that's the bright streak you see down the glass
    sauce: new THREE.MeshPhysicalMaterial({ map: tex.sauce, color: '#d8a898', roughness: 0.45, clearcoat: 0.9, clearcoatRoughness: 0.05, emissive: '#6a1203', emissiveIntensity: 0.2, envMapIntensity: 0.5 }),
    cap: new THREE.MeshStandardMaterial({ map: tex.wood, vertexColors: true, bumpMap: tex.wood, bumpScale: 0.6, roughness: 0.58, envMapIntensity: 0.9 }),
    insert: new THREE.MeshStandardMaterial({ color: '#f5f1e8', roughness: 0.3, side: THREE.DoubleSide }),
    label: new THREE.MeshStandardMaterial({ map: tex.label, alphaTest: 0.5, roughness: 0.42, envMapIntensity: 0.85 }),
    neck: new THREE.MeshStandardMaterial({ map: tex.neck, roughness: 0.42, envMapIntensity: 0.85 }),
  }
  // Cheaper glass for phones: see-through front on, brighter at the edges and
  // wherever a light reflects
  if (!high) glass.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rimK = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.0);
      float lum = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b);
      gl_FragColor.a = clamp(0.07 + rimK * 0.4 + smoothstep(0.62, 1.0, lum) * 0.6, 0.0, 1.0);`)
  }
  // Darken the sauce towards the sides, since you're looking through more of it
  mat.sauce.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
      outgoingLight *= mix(vec3(0.34, 0.2, 0.16), vec3(1.0), smoothstep(0.0, 0.75, facing));
      // A bit of light comes through from behind, strongest just inside the edge
      outgoingLight += vec3(0.34, 0.045, 0.0) * pow(1.0 - facing, 1.5) * smoothstep(0.02, 0.3, facing) * 0.55;
      #include <opaque_fragment>`)
  }
  return { geo, mat }
}

// Puts one bottle together. The cap is its own group so it can fly off
export function makeBottle(kit: Kit) {
  const g = new THREE.Group()
  const cap = new THREE.Group()
  const m = (k: keyof Kit['geo'], order = 0) => {
    const mesh = new THREE.Mesh(kit.geo[k], kit.mat[k])
    mesh.renderOrder = order
    mesh.castShadow = k !== 'glass' && k !== 'sauce'
    mesh.receiveShadow = k !== 'glass'
    return mesh
  }
  // Labels go first, so the sauce hidden behind them never gets drawn
  g.add(m('sauce'), m('glass', 2), m('label', -2), m('neck', -2), m('insert'))
  cap.add(m('cap'))
  cap.position.y = 1.3
  g.add(cap)
  return { group: g, cap }
}
