import * as THREE from 'three'
import type { Tier } from '../config'

// The lighting: a fake photo studio made of glowing panels, so there's no big
// HDR file to download. These are what you see reflected in the glass
export function makeStudio(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene()
  room.background = new THREE.Color('#100605')
  const plane = new THREE.PlaneGeometry(1, 1)
  const made: THREE.Material[] = []
  // Real softboxes are brightest in the middle and fade at the edges. Flat white
  // rectangles are what makes 3D glass look like 3D glass
  const softbox = (color: string, power: number, at: [number, number, number], w: number, h: number, soft = 0.3) => {
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, s: { value: new THREE.Vector2(Math.min(0.5, soft), Math.min(0.5, (soft * w) / h)) } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; uniform vec3 c; uniform vec2 s;
        void main(){ vec2 d = smoothstep(vec2(0.0), s, min(u, 1.0 - u)); float k = d.x * d.y; gl_FragColor = vec4(c * k * (0.72 + 0.28 * u.y), 1.0); }`,
    })
    made.push(m)
    const mesh = new THREE.Mesh(plane, m)
    mesh.scale.set(w, h, 1); mesh.position.set(...at); mesh.lookAt(0, 0, 0)
    room.add(mesh)
  }
  softbox('#fff4e6', 21, [-4.2, 0.9, 3.0], 1.15, 5.6, 0.28) // big one on the left, the long highlight down the bottle
  softbox('#fff4e6', 3.2, [-3.0, 0.4, 4.6], 0.5, 4.4, 0.5) // faint second edge beside it
  softbox('#ffe9cf', 15, [4.4, 0.4, 1.4], 0.55, 6, 0.35) // thin strip on the right
  softbox('#ffffff', 6, [0, 5, 1.5], 4.4, 2.4, 0.4) // overhead, for the cap and shoulders
  softbox('#ff8a4a', 7, [3.2, -0.4, -4], 2, 5.4, 0.45) // warm pair behind, for the glowing outline
  softbox('#ffb14a', 5.5, [-3.4, 0, -4], 1.7, 5.4, 0.45)
  softbox('#ffe2c0', 0.5, [0, 0.4, 6], 8, 5, 0.5) // the room behind the camera
  softbox('#6a2010', 1.7, [0, -5, 0], 8, 8, 0.4) // red bounce off the floor
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(room, 0.015)
  pmrem.dispose(); plane.dispose(); made.forEach((m) => m.dispose())
  return target
}

export function makeLights(tier: Tier) {
  const key = new THREE.DirectionalLight('#fff3e2', 2.1); key.position.set(-2.4, 3.6, 4.5)
  const rim = new THREE.DirectionalLight('#ffa866', 2.1); rim.position.set(3, 1.5, -3)
  const fill = new THREE.HemisphereLight('#ffeedd', '#4a120a', 0.34)
  if (tier === 'high') {
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 3; key.shadow.normalBias = 0.02
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 0.5, far: 14 })
  }
  return [key, rim, fill]
}

// Tiny bumps shared by anything that shouldn't look factory perfect: glass,
// paper, pepper skin and sauce. Red is the bumps, green is how rough it is
export function makeGrain(seed = 3) {
  const S = 128, cells = [4, 9, 23], data = new Uint8Array(S * S * 4)
  let n = seed
  const rand = () => { n = (Math.imul(n, 1664525) + 1013904223) | 0; return (n >>> 0) / 4294967296 }
  const grids = cells.map((c) => Float32Array.from({ length: c * c }, rand))
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0
    cells.forEach((c, k) => {
      // Wraps around at the edges so it can repeat without a seam
      const u = (x / S) * c, w = (y / S) * c, x0 = Math.floor(u), y0 = Math.floor(w)
      const fx = THREE.MathUtils.smoothstep(u - x0, 0, 1), fy = THREE.MathUtils.smoothstep(w - y0, 0, 1)
      const g = (a: number, b: number) => grids[k][(b % c) * c + (a % c)]
      v += THREE.MathUtils.lerp(THREE.MathUtils.lerp(g(x0, y0), g(x0 + 1, y0), fx), THREE.MathUtils.lerp(g(x0, y0 + 1), g(x0 + 1, y0 + 1), fx), fy) * [0.5, 0.32, 0.18][k]
    })
    const i = (y * S + x) * 4
    data[i] = v * 255; data[i + 1] = 90 + v * 165; data[i + 2] = 0; data[i + 3] = 255
  }
  const t = new THREE.DataTexture(data, S, S)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.needsUpdate = true
  return t
}
