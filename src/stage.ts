import * as THREE from 'three'
import { loadTextures, makeBottle, makeKit } from './bottle'
import { blurredSprite, chilli, garlic, makeSplash, piquin, rng } from './props'

const { lerp, clamp, smoothstep, smootherstep, damp } = THREE.MathUtils

// The lighting: a fake photo studio made of glowing panels, so there's no big
// HDR file to download. These are what you see reflected in the glass
function studio(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene()
  const box = (color: string, power: number, pos: [number, number, number], w: number, h: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m)
  }
  s.background = new THREE.Color('#120706')
  box('#fff4e6', 17, [-4.2, 0.8, 3.0], 0.95, 5.2)
  box('#ffe9cf', 14, [4.4, 0.4, 1.4], 0.45, 6)
  box('#ffffff', 6, [0, 5, 1.5], 4, 2)
  box('#ff8a4a', 5, [3.2, -0.6, -4], 2, 5)
  box('#ffb14a', 4, [-3.4, 0, -4], 1.6, 5)
  box('#ffe2c0', 0.42, [0, 0.4, 6], 7, 5)
  box('#5a1a10', 1.6, [0, -5, 0], 8, 8)
  const p = new THREE.PMREMGenerator(renderer)
  const t = p.fromScene(s, 0.02).texture
  p.dispose()
  return t
}

// One row for each scene as you scroll:
// x, y = where the bottle is, rx, ry, rz = how it's tilted, z = camera distance,
// cap = 1 when the cap is off, edge and glow = background colours,
// mx, my, mz = the same positions but for phones
//
// This is the place to change things if a scene feels off
type Key = { x: number; y: number; rx: number; ry: number; rz: number; z: number; cap: number; edge: string; glow: string; mx?: number; my?: number; mz?: number }
const TAU = Math.PI * 2
const KEYS: Key[] = [
  { x: 1.12, y: 0.0, rx: 0.06, ry: -0.24, rz: -0.24, z: 6.1, cap: 0, edge: '#6f0709', glow: '#d42a14', my: 0.46, mz: 8.7 },
  { x: -1.05, y: -0.92, rx: 0.42, ry: 0.35, rz: 0.17, z: 5.3, cap: 1, edge: '#140303', glow: '#7c1208', my: -0.35, mz: 7.4 },
  { x: 1.12, y: 0.0, rx: -0.05, ry: TAU + 0.18, rz: 0.24, z: 6.2, cap: 0, edge: '#05291a', glow: '#1c7a46', my: 0.46, mz: 8.7 },
  { x: -0.66, y: 0.4, rx: 0.0, ry: TAU + 0.22, rz: -0.05, z: 3.3, cap: 0, edge: '#7a0a08', glow: '#e23a16', my: 0.68, mz: 4.9 },
  { x: 0, y: 0, rx: 0.02, ry: TAU * 2, rz: 0, z: 8.6, cap: 0, edge: '#efaa0c', glow: '#ffd84a', my: 0.1, mz: 9 },
]
const COL = KEYS.map((k) => ({ edge: new THREE.Color(k.edge), glow: new THREE.Color(k.glow) }))
export const LAST = KEYS.length - 1
// Same cream as the section after the 3D, so there's no edge when it slides in
const PAPER = new THREE.Color('#fff3dc')

// The canvas never draws more pixels than this, whatever the screen size. Going
// past it is barely visible but costs a lot on big or very sharp screens
const MAX_PIXELS = { high: 3_000_000, low: 1_300_000 }

// Sets up the whole 3D scene and gives back a render function for main.ts to call
// Where the cream background finishes. main.ts works this out from the page layout
let OUT = LAST + 0.6
export const setOut = (v: number) => { OUT = v }

// Slow start, then picks up speed, like something being lifted
const lift3 = (k: number) => { const c = Math.max(0, k); return c * c * (3 - Math.min(c, 1) * 2) }

export async function createStage(canvas: HTMLCanvasElement, opts: { high: boolean; onProgress: (k: number) => void }) {
  const { high } = opts
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2 || !high, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.transmissionResolutionScale = 0.5
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40)
  const env = studio(renderer)
  scene.environment = env

  const key = new THREE.DirectionalLight('#fff3e2', 2.1); key.position.set(-2.4, 3.6, 4.5)
  const rim = new THREE.DirectionalLight('#ffb070', 1.6); rim.position.set(3, 1.5, -3)
  scene.add(key, rim, new THREE.AmbientLight('#ffe9d8', 0.22))
  if (high) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 3; key.shadow.normalBias = 0.02
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 0.5, far: 14 })
  }

  // Background: a wall with soft window light on it. It's one flat shape
  // covering the screen, with the colours worked out in the shader
  const wall = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { edge: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, c: { value: new THREE.Vector2() }, asp: { value: 1 }, slats: { value: 0 }, pan: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `varying vec2 p; uniform vec3 edge, glow; uniform vec2 c; uniform float asp, slats, pan;
      float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 q = (p - c) * vec2(min(asp, 1.7), 1.0);
        float g = exp(-dot(q, q) * 0.85);
        vec2 r = vec2(p.x * asp * 0.8 + p.y * 0.55 + pan, p.y - p.x * asp * 0.28);
        float band = smoothstep(0.1, 0.32, abs(fract(r.y * 1.55 + 0.1) - 0.5)) * smoothstep(-1.5, -0.5, r.x) * (1.0 - smoothstep(0.7, 1.7, r.x));
        vec3 col = mix(edge, glow, clamp(g * (1.0 - 0.3 * slats) + band * 0.34 * slats * (0.35 + g), 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(gl_FragCoord.xy) - 0.5) / 160.0;
      }`,
  })
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wall)
  wallMesh.frustumCulled = false; wallMesh.renderOrder = -10
  scene.add(wallMesh)

  const tex = await loadTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()), opts.onProgress)
  const kit = makeKit(tex, high)

  // The main bottle, with the sauce swirling around it
  const hero = makeBottle(kit)
  const holder = new THREE.Group()
  const splash = makeSplash(high)
  holder.add(hero.group, splash.group)
  scene.add(holder)

  // Drops that jump out when the cap comes off
  const popN = 34, pr = rng(5)
  const pop = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), splash.mat, popN)
  pop.frustumCulled = false
  const popSeeds = Array.from({ length: popN }, () => ({ a: pr() * TAU, out: Math.pow(pr(), 0.8), h: pr(), s: 0.01 + 0.042 * Math.pow(pr(), 2.6), p: pr() * TAU }))
  hero.group.add(pop)

  // The row of bottles at the end, in front of the spinning sign
  // These use the lighter bottle, since they're small on screen and there's a lot
  // of them. The first one takes over from the main bottle halfway through
  const COUNT = 9
  const lightKit = high ? makeKit(tex, false) : kit
  const line = Array.from({ length: COUNT }, () => { const b = makeBottle(lightKit); b.group.visible = false; scene.add(b.group); return b })
  const sign = makeSign()
  scene.add(sign)

  // Peppers and garlic floating at different distances, which is where most of
  // the depth comes from
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.14, envMapIntensity: 0.95 })
  const matte = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.7 })
  const redGeo = chilli('red', high), greenGeo = chilli('green', high), small = piquin(high)
  const r = rng(23)
  const between = (a: number, b: number) => a + r() * (b - a)
  type Seed = { x: number; y: number; z: number; s: number; e: THREE.Euler; v: number; ring: boolean; a: number }
  const layer = (geo: THREE.BufferGeometry, mat: THREE.Material, field: number, ring: number, size: [number, number]) => {
    const n = field + ring
    const mesh = new THREE.InstancedMesh(geo, mat, n)
    mesh.frustumCulled = false; mesh.castShadow = high && geo !== small
    const seeds: Seed[] = Array.from({ length: n }, (_, i) => {
      const isRing = i >= field
      return { x: between(-4.6, 4.6), y: between(-3, 3), z: between(-4.2, -0.9), s: between(...size), e: new THREE.Euler(r() * TAU, r() * TAU, r() * TAU), v: between(-0.25, 0.25), ring: isRing, a: isRing ? ((i - field + r() * 0.5) / ring) * TAU : 0 }
    })
    scene.add(mesh)
    return { mesh, seeds }
  }
  const k = high ? 1 : 0.55
  const layers = [
    layer(redGeo, skin, Math.round(14 * k), Math.round(10 * k), [0.55, 0.95]),
    layer(greenGeo, skin, Math.round(5 * k), Math.round(4 * k), [0.5, 0.85]),
    layer(small, skin, Math.round(22 * k), Math.round(22 * k), [0.6, 1.15]),
    layer(garlic(high), matte, Math.round(3 * k), Math.round(4 * k), [0.55, 0.8]),
  ]

  // Blurry chillies right in front of the camera
  const softTex = [blurredSprite(renderer, env, redGeo, skin, 3), blurredSprite(renderer, env, greenGeo, skin, 3)]
  const near = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTex[i % 3 === 2 ? 1 : 0], transparent: true, depthWrite: false, toneMapped: false }))
    m.renderOrder = 10; scene.add(m)
    return { m, side: i % 2 ? 1 : -1, y: [-0.72, 0.8, 0.35, -0.55, 0.9, -0.85][i], d: [2.0, 1.7, 2.6, 1.5, 2.3, 1.9][i], s: [0.9, 0.7, 0.75, 0.8, 0.7, 0.8][i], rot: i * 1.9 }
  })

  // Soft shadow behind the main bottle
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3, 5.4), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { o: { value: 0.4 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform float o; void main(){ float d = length(u * vec2(1.25, 1.0)); gl_FragColor = vec4(0.05, 0.0, 0.0, o * pow(smoothstep(1.0, 0.0, d), 1.6)); }',
  }))
  shade.renderOrder = -5
  scene.add(shade)

  let W = 1, H = 1, quality = 1
  const resize = (q = quality) => {
    quality = q
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight
    const sharp = Math.min(devicePixelRatio || 1, high ? 2 : 1.75, Math.sqrt((high ? MAX_PIXELS.high : MAX_PIXELS.low) / (W * H)))
    renderer.setPixelRatio(sharp * quality)
    renderer.setSize(W, H, false)
    camera.aspect = W / H; camera.updateProjectionMatrix()
  }

  // Made once and reused, so scrolling never has to stop for memory clean-up
  const from = new THREE.Vector3(), to = new THREE.Vector3()
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), eu = new THREE.Euler()
  // Loops a value around, so peppers that leave the top come back at the bottom
  const wrap = (y: number, h: number) => ((((y + h) % (2 * h)) + 2 * h) % (2 * h)) - h

  // Draws one frame. t is how far you've scrolled, and everything is worked out
  // from it, so scrolling back up plays it all in reverse
  // now is the exact scroll position and t follows just behind it. The background
  // uses now, so it's always fully cream before the next section shows up
  function render(t: number, time: number, px = 0, py = 0, now = t) {
    // Tall screens put the bottle up top and the text underneath
    const mobile = W / H < 0.85
    // Which two scenes we're between, and how far through
    const seg = clamp(Math.floor(t), 0, LAST - 1)
    const e = smootherstep(clamp(t - seg, 0, 1), 0.08, 0.92)
    const A = KEYS[seg], B = KEYS[seg + 1]
    const at = (n: 'x' | 'y' | 'rx' | 'ry' | 'rz' | 'z' | 'cap') => {
      const pick = (o: Key) => (mobile ? (n === 'x' ? o.mx ?? 0 : n === 'y' ? o.my ?? o.y : n === 'z' ? o.mz ?? o.z : o[n]) : o[n])
      return lerp(pick(A), pick(B), e)
    }
    const bump = (c: number, w: number) => smoothstep(t, c - w, c - w * 0.35) * (1 - smoothstep(t, c + w * 0.35, c + w))
    const lineup = smootherstep(t, 3.2, 3.95)
    // The ending: background goes cream while the bottles lift away
    const paper = smootherstep(now, LAST + 0.14, OUT), leave = Math.max(0, t - LAST - 0.18) / 0.62
    const sway = 1 - lineup

    wall.uniforms.edge.value.copy(COL[seg].edge).lerp(COL[seg + 1].edge, e)
    wall.uniforms.glow.value.copy(COL[seg].glow).lerp(COL[seg + 1].glow, e)
    wall.uniforms.edge.value.lerp(PAPER, paper); wall.uniforms.glow.value.lerp(PAPER, paper)
    wall.uniforms.slats.value = (1 - 0.55 * lineup) * (1 - paper)
    wall.uniforms.pan.value = Math.sin(time * 0.12) * 0.08 + t * 0.12

    camera.position.set(px * 0.26, py * 0.16, at('z'))
    camera.lookAt(px * 0.05, 0, 0)

    // Main bottle
    holder.position.set(at('x'), at('y') + Math.sin(time * 0.8) * 0.035 * sway, 0)
    holder.rotation.set(at('rx') - py * 0.05, 0, at('rz') + Math.sin(time * 0.5) * 0.015 * sway)
    hero.group.rotation.y = at('ry') + px * 0.18 + Math.sin(time * 0.35) * 0.06 * sway
    const cap = at('cap')
    const lift = smoothstep(cap, 0.25, 1)
    hero.cap.position.set(0.34 * lift, 1.3 + cap * 0.1 + lift * 0.42 + Math.sin(time * 0.9) * 0.02 * lift, 0)
    hero.cap.rotation.set(0.25 * lift, -cap * 5, -0.55 * lift)
    pos.set(holder.position.x, holder.position.y, 0).project(camera)
    wall.uniforms.c.value.set(pos.x * 0.9, mobile ? 0.35 : 0.05); wall.uniforms.asp.value = W / H
    shade.position.set(holder.position.x + 0.55, holder.position.y - 0.3, -1.4)
    shade.rotation.z = holder.rotation.z
    ;(shade.material as THREE.ShaderMaterial).uniforms.o.value = 0.5 * (1 - lineup)

    // The sauce travels from the bottom to the top between the first two scenes
    const head = lerp(0.62, 1.5, smoothstep(t, 0.05, 0.95)), tail = lerp(0.04, 1.45, smoothstep(t, 0.1, 1.0))
    if (t < 1.02) splash.update(tail, Math.min(head, 1.5), time)
    else splash.group.visible = false

    pop.visible = lift > 0.01
    if (pop.visible) popSeeds.forEach((d, i) => {
      const up = lift * (0.08 + d.h * 0.62), w = lift * d.out * (0.12 + d.h * 0.42)
      // The cap floats off to the right, so send the drops left to stay out of its way
      const cx = Math.cos(d.a) * w
      pos.set(cx > 0 ? cx * 0.4 - d.h * 0.2 * lift : cx - d.h * 0.14 * lift, 1.2 + up + Math.sin(time * 0.9 + d.p) * 0.015, Math.sin(d.a) * w)
      const hidden = pos.distanceTo(hero.cap.position) < 0.27
      const s = (hidden ? 0 : d.s * smoothstep(lift, d.h * 0.4, d.h * 0.4 + 0.4)) + 1e-5
      pop.setMatrixAt(i, m4.compose(pos, q.identity(), scl.set(s, s * 1.12, s)))
    })
    if (pop.visible) pop.instanceMatrix.needsUpdate = true

    // Peppers
    const ringIn = bump(2, 0.95)
    const halfW = Math.tan(THREE.MathUtils.degToRad(15)) * camera.aspect
    // Shrink anything floating behind the text so you can still read it. The text
    // swaps sides each scene, so this does too
    const side = -Math.cos(t * Math.PI), stage = 1 - smoothstep(t, 3.4, 3.8)
    const clear = () => {
      const x = pos.x / (halfW * (camera.position.z - pos.z)), y = (pos.y * camera.aspect) / (halfW * (camera.position.z - pos.z))
      const box = mobile
        ? 1 - smoothstep(y, -0.15, 0.1)
        : smoothstep(x * side, -0.14, 0.04) * (1 - smoothstep(x * side, 0.93, 1.05)) * (1 - smoothstep(Math.abs(y), 0.56, 0.74)) * smoothstep(Math.abs(side), 0.3, 0.75)
      return 1 - box * stage
    }
    for (const l of layers) {
      l.seeds.forEach((d, i) => {
        q.setFromEuler(eu.set(d.e.x + time * d.v * 0.5 + t * d.v * 3, d.e.y + time * d.v * 0.4, d.e.z + t * d.v * 2))
        if (d.ring) {
          const a = d.a + t * 1.7 + time * 0.07, R = lerp(3.4, mobile ? 1.05 : 1.3, ringIn) + d.v * 0.7
          pos.set(Math.sin(a) * R, d.y * 0.2 + Math.sin(a) * 0.42, Math.cos(a) * R).applyQuaternion(q2.setFromEuler(eu.set(0.85, 0, 0.2))).add(holder.position)
          const s = d.s * ringIn * 0.62 * clear() + 1e-5
          l.mesh.setMatrixAt(i, m4.compose(pos, q, scl.set(s, s, s)))
        } else {
          // Closer things move further when you scroll, same as looking out a car window
          const depth = camera.position.z - d.z, par = 5.2 / depth
          const y = wrap(d.y + t * par * 1.15 + time * 0.012, 3.1)
          pos.set((d.x / 4.6) * halfW * depth * 1.05, y, d.z)
          const s = d.s * (1 - 0.35 * lineup) * (1 - paper) * clear() + 1e-5
          l.mesh.setMatrixAt(i, m4.compose(pos, q, scl.set(s, s, s)))
        }
      })
      l.mesh.instanceMatrix.needsUpdate = true
    }

    near.forEach((n) => {
      const hh = Math.tan(THREE.MathUtils.degToRad(15)) * n.d, y = wrap(n.y * 1.2 + t * 1.5 * (2 / n.d) + time * 0.01, 1.75)
      n.m.position.set(camera.position.x * (1 - n.d * 0.1) + n.side * hh * camera.aspect * (mobile ? 1.0 : 0.94), y * hh + camera.position.y, camera.position.z - n.d)
      n.m.scale.setScalar(n.s * hh * 1.7 * (mobile ? 0.7 : 1)); n.m.rotation.z = n.rot + t * 0.5 * n.side
      ;(n.m.material as THREE.MeshBasicMaterial).opacity = 0.96 * (1 - paper)
      n.m.visible = paper < 1
    })

    // Row of bottles: the main one is in the middle and the rest slide in from the
    // sides, then they all move along as you scroll
    const travel = Math.max(0, t - LAST) * 1.5
    const gap = mobile ? 1.15 : 1.42
    const place = (o: THREE.Object3D, slot: number, base: number) => {
      const u = wrap(slot - travel, COUNT / 2)
      const spread = 1 + (1 - lineup) * 1.6
      o.position.set(u * gap * spread, -0.24 - u * u * 0.06 + lift3(leave - Math.abs(u) * 0.07) * 5.6 + Math.sin(time * 0.7 + slot * 1.7) * 0.04, 0.55 - Math.abs(u) * 0.62)
      o.rotation.set(0.04, base - u * 0.42 + px * 0.12, -u * 0.15 + Math.sin(slot * 2.4) * 0.05)
    }
    const half = halfW * 1.25 * camera.position.z
    line.forEach((b, i) => {
      b.group.visible = i ? lineup > 0.001 : lineup > 0.5
      if (!b.group.visible) return
      place(b.group, i, 0)
      // Skip any that are off the screen
      if (Math.abs(b.group.position.x) > half + 0.6 || b.group.position.y > 4.2) b.group.visible = false
    })
    hero.group.visible = lineup <= 0.5
    if (lineup > 0) {
      from.copy(holder.position)
      const rz = holder.rotation.z, rx = holder.rotation.x, ry = hero.group.rotation.y
      place(holder, 0, 0)
      const by = holder.rotation.y
      to.copy(holder.position)
      holder.position.lerpVectors(from, to, lineup)
      holder.rotation.set(lerp(rx, holder.rotation.x, lineup), 0, lerp(rz, holder.rotation.z, lineup))
      hero.group.rotation.y = ry + by * lineup
      if (line[0].group.visible) {
        line[0].group.position.copy(holder.position)
        line[0].group.rotation.copy(holder.rotation)
        line[0].group.rotateY(hero.group.rotation.y)
      }
    }
    sign.visible = lineup > 0.001 && leave < 1
    sign.position.set(0, lerp(-5.6, mobile ? -1.8 : -1.42, lineup) - 5 * lift3(leave * 1.25), -2.6)
    sign.rotation.z = -t * 0.55 - time * 0.03

    renderer.render(scene, camera)
  }

  resize()

  // Draw every scene once while the loading screen is still up. Otherwise the
  // graphics card sets things up the first time you scroll to them, and it hitches
  const warm = async () => {
    for (const t of [0.5, 1, 2, 3, 3.5, 4]) {
      render(t, 0)
      await new Promise((r) => setTimeout(r))
    }
  }

  return { warm, render, resize, renderer, scene, camera, parts: { holder, hero, shade, wall, layers, near, sign, line, splash } }
}

// The red sign, with the words drawn around the edge one letter at a time
function makeSign() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#c5180f'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 4, 0, TAU); g.fill()
  g.fillStyle = '#ffc928'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '176px "Holtwood One SC", Georgia, serif'
  const text = 'ORIGINAL ✦ HOT SAUCE ✦ '.repeat(2), R = S / 2 - 170
  const widths = [...text].map((ch) => g.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0)
  let a = 0
  ;[...text].forEach((ch, i) => {
    const w = (widths[i] / total) * TAU
    g.save(); g.translate(S / 2, S / 2); g.rotate(a + w / 2); g.fillText(ch, 0, -R); g.restore()
    a += w
  })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const m = new THREE.Mesh(new THREE.CircleGeometry(3.3, 96), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }))
  m.renderOrder = -6
  return m
}

export { damp }
