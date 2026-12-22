import * as THREE from 'three'
import { BUDGET, COLOURS, LAST, SCENES, type SceneKey, type Tier } from '../config'
import { loadTextures, makeBottle, makeKit } from './bottle'
import { blurredSprite, chilli, garlic, piquin, rng } from './peppers'
import { makeSauce } from './sauce'
import { makeGrain, makeLights, makeStudio } from './studio'
import { makeShade, makeWall } from './wall'
import { makeSign, makeWord } from './words'

const { lerp, clamp, smoothstep, smootherstep, degToRad } = THREE.MathUtils
const TAU = Math.PI * 2, FOV = 30, TAN = Math.tan(degToRad(FOV / 2))
const COL = SCENES.map((k) => ({ edge: new THREE.Color(k.edge), glow: new THREE.Color(k.glow) }))
const PAPER = new THREE.Color(COLOURS.paper), MILD = new THREE.Color(COLOURS.mild), FIERCE = new THREE.Color(COLOURS.fierce)

// Everything that decides what one frame looks like. Same numbers in, same
// picture out, which is why scrolling backwards just works
export type View = {
  t: number // scroll position in scenes, a little behind the real one
  now: number // the real scroll position, right now
  time: number // seconds, for the floating and swirling
  px: number; py: number // mouse, -1 to 1
  spin: number // how far the bottle has been turned by hand, in radians
  shake: number // 1 right after a tap, fading to 0
  cap: number // 1 puts the cap back on in the cap scene
  pepper: number // -1 picks arbol, 1 picks piquin, 0 neither
  heat: number // -1 mild to 1 very hot, 0 is the sauce itself
  row: number // how far the row of bottles has been slid by hand
}
export const REST: View = { t: 0, now: 0, time: 0, px: 0, py: 0, spin: 0, shake: 0, cap: 0, pepper: 0, heat: 0, row: 0 }

// Slow start, then picks up speed, like something being lifted
const rise = (k: number) => { const c = Math.max(0, k); return c * c * (3 - Math.min(c, 1) * 2) }
// Loops a value around, so peppers that leave the top come back at the bottom
const wrap = (y: number, h: number) => ((((y + h) % (2 * h)) + 2 * h) % (2 * h)) - h

export type Stage = Awaited<ReturnType<typeof createStage>>

// Builds the whole 3D scene and gives back what main.ts needs to run it
export async function createStage(canvas: HTMLCanvasElement, opts: { tier: Tier; onProgress?: (k: number) => void }) {
  const { tier } = opts, high = tier === 'high'
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2 || !high, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.02
  // The refracted copy of the scene is only seen through thin glass, so half size is plenty
  renderer.transmissionResolutionScale = 0.5
  renderer.shadowMap.enabled = high
  renderer.shadowMap.type = THREE.PCFShadowMap

  let tex: Awaited<ReturnType<typeof loadTextures>>
  try {
    tex = await loadTextures(tier, Math.min(high ? 8 : 4, renderer.capabilities.getMaxAnisotropy()), (k) => opts.onProgress?.(k * 0.6))
  } catch (e) { renderer.dispose(); throw e }

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40)
  const env = makeStudio(renderer)
  // The fine texture costs a lot per pixel and you can't see it at phone size, so the
  // light version and the little bottles in the row go without
  const grain = high ? makeGrain() : null
  scene.environment = env.texture
  scene.add(...makeLights(tier))
  const wall = makeWall(), shade = makeShade()
  scene.add(wall.mesh, shade.mesh)

  // The main bottle, with the sauce swirling around it
  const kit = makeKit(tex, grain, tier)
  const hero = makeBottle(kit), holder = new THREE.Group(), sauce = makeSauce(tier, tex.sauce, grain)
  holder.add(hero.group, sauce.group)
  scene.add(holder)

  // Drops that jump out when the cap comes off
  const pr = rng(5)
  const popSeeds = Array.from({ length: 38 }, () => ({ a: pr() * TAU, out: Math.pow(pr(), 0.8), h: pr(), s: 0.007 + 0.034 * Math.pow(pr(), 3), p: pr() * TAU, long: 1 + pr() * 0.7 }))
  const pop = new THREE.InstancedMesh(sauce.dropGeo, sauce.dropMat, popSeeds.length)
  pop.frustumCulled = false
  hero.group.add(pop)

  // The headline, standing between the wall and the bottle
  const words = { shake: makeWord('Shake', COLOURS.paper), it: makeWord('it', COLOURS.paper), on: makeWord('on.', COLOURS.paper) }
  scene.add(words.shake.mesh, words.it.mesh, words.on.mesh)

  // The row of bottles at the end, in front of the spinning sign. These use the
  // lighter bottle, since they're small on screen and there's a lot of them. The
  // first one takes over from the main bottle halfway through
  const COUNT = 9
  const lightKit = makeKit(tex, null, 'low', high ? undefined : kit)
  const line = Array.from({ length: COUNT }, () => { const b = makeBottle(lightKit); b.group.visible = false; scene.add(b.group); return b })
  const sign = makeSign(!high)
  scene.add(sign)

  // Peppers and garlic floating at different distances, which is where most of
  // the depth comes from
  const skin = !high ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, envMapIntensity: 1.05 }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, roughnessMap: grain, bumpMap: grain, bumpScale: 0.7, clearcoat: 0.75, clearcoatRoughness: 0.2, envMapIntensity: 0.95 })
  const matte = !high ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.8 }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, bumpMap: grain, bumpScale: 0.5, sheen: 0.3, sheenColor: new THREE.Color('#fff2dc'), envMapIntensity: 0.7 })
  const r = rng(23), between = (a: number, b: number) => a + r() * (b - a), tint = new THREE.Color()
  type Kind = 'arbol' | 'piquin' | 'other'
  const layer = (kind: Kind, geo: THREE.BufferGeometry, mat: THREE.Material, field: number, ring: number, size: [number, number]) => {
    const n = field + ring, mesh = new THREE.InstancedMesh(geo, mat, n)
    mesh.frustumCulled = false; mesh.castShadow = high && kind !== 'piquin'; mesh.receiveShadow = high
    const seeds = Array.from({ length: n }, (_, i) => {
      const isRing = i >= field
      // Every one gets its own shade, some riper and some a bit past it
      mesh.setColorAt(i, tint.setRGB(between(0.72, 1.12), between(0.7, 1.2), between(0.7, 1.1)))
      return { x: between(-4.6, 4.6), y: between(-3, 3), z: between(-4.2, -0.9), s: between(...size), e: new THREE.Euler(r() * TAU, r() * TAU, r() * TAU), v: between(-0.25, 0.25), ring: isRing, a: isRing ? ((i - field + r() * 0.5) / ring) * TAU : 0 }
    })
    scene.add(mesh)
    return { kind, mesh, seeds, field }
  }
  const k = high ? 1 : 0.55, some = (n: number) => Math.max(1, Math.round(n * k))
  const reds = [1, 2, 3].map((i) => chilli('red', tier, i)), greens = [4, 5].map((i) => chilli('green', tier, i))
  const layers = [
    ...reds.map((g) => layer('arbol', g, skin, some(5), some(4), [0.5, 0.95])),
    ...greens.map((g) => layer('arbol', g, skin, some(3), some(2), [0.5, 0.85])),
    layer('piquin', piquin(tier), skin, some(22), some(22), [0.6, 1.15]),
    layer('other', garlic(tier), matte, some(3), some(4), [0.55, 0.8]),
  ]

  // Blurry chillies right in front of the camera
  const softTex = [reds[0], greens[0], reds[1]].map((g) => blurredSprite(renderer, env.texture, g, skin, 3))
  const near = [-0.72, 0.8, 0.35, -0.55, 0.9, -0.85].map((y, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTex[i % 3], transparent: true, depthWrite: false, toneMapped: false }))
    m.renderOrder = 10; scene.add(m)
    return { m, side: i % 2 ? 1 : -1, y, d: [2.0, 1.7, 2.6, 1.5, 2.3, 1.9][i], s: [0.9, 0.7, 0.75, 0.8, 0.7, 0.8][i], rot: i * 1.9 }
  })

  let W = 1, H = 1, quality = 1
  const resize = (q = quality) => {
    quality = q
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight
    const sharp = Math.min(devicePixelRatio || 1, BUDGET.density[tier], Math.sqrt(BUDGET.pixels[tier] / (W * H)))
    renderer.setPixelRatio(sharp * quality)
    renderer.setSize(W, H, false)
    camera.aspect = W / H; camera.updateProjectionMatrix()
  }

  // Where the cream background finishes. scroll.ts works it out from the page layout
  let out = LAST + 0.6
  // Where the bottle is on screen, so the drag area can sit right on top of it
  const spot = { x: 0, y: 0, w: 0, h: 0 }

  // Made once and reused, so scrolling never has to stop for memory clean-up
  const from = new THREE.Vector3(), to = new THREE.Vector3(), pos = new THREE.Vector3(), scl = new THREE.Vector3()
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler()

  function render(v: View) {
    const { t, now, time, px, py } = v
    // Tall screens put the bottle up top and the text underneath
    const tall = W / H < 0.85
    // Which two scenes we're between, and how far through
    const seg = clamp(Math.floor(t), 0, LAST - 1)
    const e = smootherstep(clamp(t - seg, 0, 1), 0.08, 0.92)
    const lineup = smootherstep(t, 3.2, 3.95), sway = 1 - lineup
    const A = SCENES[seg], B = SCENES[seg + 1]
    // Little phones lose more of the screen to text, so step back and lift the bottle
    const squeeze = tall ? 1 - smoothstep(H, 540, 780) : 0
    const pose = (n: 'x' | 'y' | 'z') => (tall ? lerp(A.phone[n], B.phone[n], e) + squeeze * sway * { x: 0, y: 0.42, z: 1.7 }[n] : lerp(A[n], B[n], e))
    const at = (n: keyof Pick<SceneKey, 'rx' | 'ry' | 'rz' | 'cap'>) => lerp(A[n], B[n], e)
    const during = (c: number, w: number) => smoothstep(t, c - w, c - w * 0.35) * (1 - smoothstep(t, c + w * 0.35, c + w))
    // The ending: background goes cream while the bottles lift away. The colour uses
    // the real scroll position, so it's always finished before the next section shows
    const paper = smootherstep(now, LAST + 0.14, out), leave = Math.max(0, t - LAST - 0.18) / 0.62

    const U = wall.uniforms, heat = v.heat * during(3, 0.8)
    U.edge.value.copy(COL[seg].edge).lerp(COL[seg + 1].edge, e)
    U.glow.value.copy(COL[seg].glow).lerp(COL[seg + 1].glow, e).lerp(heat < 0 ? MILD : FIERCE, Math.abs(heat) * 0.75)
    U.edge.value.lerp(PAPER, paper); U.glow.value.lerp(PAPER, paper)
    U.slats.value = (1 - 0.55 * lineup) * (1 - paper)
    U.plain.value = lineup
    U.pan.value = Math.sin(time * 0.12) * 0.08 + t * 0.12
    U.asp.value = W / H

    // Pull back a touch in the middle of each move, like a camera on a crane
    const breathe = Math.sin(Math.PI * e) * 0.28 * (1 - lineup)
    camera.position.set(px * 0.26, py * 0.16, pose('z') + breathe)
    camera.lookAt(px * 0.05, 0, 0)

    // Main bottle
    const jolt = v.shake * v.shake
    holder.position.set(pose('x'), pose('y') + Math.sin(time * 0.8) * 0.035 * sway + Math.sin(time * 41) * 0.06 * jolt, 0)
    holder.rotation.set(at('rx') - py * 0.05, 0, at('rz') + Math.sin(time * 0.5) * 0.015 * sway + Math.sin(time * 33) * 0.1 * jolt)
    hero.group.rotation.y = at('ry') + px * 0.18 + Math.sin(time * 0.35) * 0.06 * sway + v.spin * sway
    const cap = at('cap') * (1 - v.cap), lift = smoothstep(cap, 0.25, 1)
    hero.cap.position.set(0.34 * lift, 1.3 + cap * 0.1 + lift * 0.42 + Math.sin(time * 0.9) * 0.02 * lift, 0)
    hero.cap.rotation.set(0.25 * lift, -cap * 5, -0.55 * lift)
    pos.copy(holder.position).project(camera)
    U.c.value.set(pos.x * 0.9, tall ? 0.35 : 0.05)
    spot.x = (pos.x * 0.5 + 0.5) * W; spot.y = (0.5 - pos.y * 0.5) * H
    spot.h = (3 / (2 * TAN * camera.position.z)) * H; spot.w = spot.h * 0.34
    shade.mesh.position.set(holder.position.x + 0.5, holder.position.y - 0.3, -1.4)
    shade.mesh.rotation.z = holder.rotation.z
    shade.opacity.value = (tall ? 0.34 : 0.55) * (1 - lineup)

    // Headline. Sized to the screen, then it splits apart and fades as you scroll
    const go = rise(clamp(t / 0.6, 0, 1)), onScreen = t < 0.6
    words.shake.mesh.visible = words.it.mesh.visible = words.on.mesh.visible = onScreen
    if (onScreen) {
      const Z = -1.7, hh = TAN * (camera.position.z - Z), hw = hh * camera.aspect
      const room = Math.min(1, (H - 90) / (H * 0.885)) // less space to play with once the menu is taken off
      const em = Math.min((1.8 * hw) / words.shake.w, tall ? 9 : hh * 0.8 * room), em2 = em * (tall ? 0.74 : 0.86)
      // Always starts just under the menu, however short the screen is
      const y1 = Math.min(tall ? 0.735 : 0.45, 1 - 172 / H - (em * 0.39) / hh), half = (em * words.shake.w) / 2
      const y2 = tall ? y1 - 0.285 : y1 - (em * 0.5 + em2 * 0.42) / hh
      const put = (w: typeof words.shake, x: number, y: number, size: number) => { w.mesh.position.set(x + px * 0.05, y * hh + py * 0.03, Z); w.mesh.scale.set(w.w * size, w.h * size, 1); w.mesh.material.opacity = 1 - smoothstep(go, 0.1, 0.75) }
      put(words.shake, 0, y1 + go * 0.12, em)
      put(words.it, -half + (words.it.w * em2) / 2 - go * hw * 1.5, y2, em2)
      put(words.on, half - (words.on.w * em2) / 2 + go * hw * 1.7, y2, em2)
    }

    // The sauce travels from the bottom to the top between the first two scenes
    const head = lerp(0.8, 1.5, smoothstep(t, 0.05, 0.95)), tail = lerp(0.02, 1.45, smoothstep(t, 0.1, 1.0))
    if (t < 1.02) sauce.update(tail, Math.min(head, 1.5), time)
    else sauce.group.visible = false

    pop.visible = lift > 0.01
    if (pop.visible) {
      popSeeds.forEach((d, i) => {
        const up = lift * (0.08 + d.h * 0.62), w = lift * d.out * (0.12 + d.h * 0.42)
        // The cap floats off to the right, so send the drops left to stay out of its way
        const cx = Math.cos(d.a) * w
        pos.set(cx > 0 ? cx * 0.4 - d.h * 0.2 * lift : cx - d.h * 0.14 * lift, 1.2 + up + Math.sin(time * 0.9 + d.p) * 0.015, Math.sin(d.a) * w)
        const hidden = pos.distanceTo(hero.cap.position) < 0.27
        const s = (hidden ? 0 : d.s * smoothstep(lift, d.h * 0.4, d.h * 0.4 + 0.4)) + 1e-5
        q.setFromEuler(eu.set(d.p, 0, -pos.x * 1.6))
        pop.setMatrixAt(i, m4.compose(pos, q, scl.set(s, s * d.long, s)))
      })
      pop.instanceMatrix.needsUpdate = true
    }

    // Peppers
    const ringIn = during(2, 0.95), halfW = TAN * camera.aspect
    // Shrink anything floating behind the text so you can still read it. The text
    // swaps sides each scene, so this does too
    const side = -Math.cos(t * Math.PI), dodge = (1 - smoothstep(t, 3.4, 3.8)) * smoothstep(t, 0.25, 0.7)
    const opening = 1 - smoothstep(t, 0.25, 0.6), title = smoothstep(t, 3.4, 3.8)
    const clear = () => {
      const x = pos.x / (halfW * (camera.position.z - pos.z)), y = pos.y / (TAN * (camera.position.z - pos.z))
      const box = tall
        ? 1 - smoothstep(y, -0.15, 0.1)
        : smoothstep(x * side, -0.14, 0.04) * (1 - smoothstep(x * side, 0.93, 1.05)) * (1 - smoothstep(Math.abs(y), 0.56, 0.74)) * smoothstep(Math.abs(side), 0.3, 0.75)
      // The menu along the top, the text in the bottom corners of the first scene, and
      // the heading over the row of bottles
      const top = smoothstep(y, 0.8, 0.9) * (1 - smoothstep(y, 0.97, 1.06)) * smoothstep(Math.abs(x), 0.2, 0.34)
      const corners = tall ? smoothstep(-y, 0.4, 0.55) : smoothstep(-y, 0.5, 0.64) * smoothstep(Math.abs(x), 0.2, 0.34)
      const heading = title * smoothstep(y, 0.5, 0.62) * (1 - smoothstep(Math.abs(x), 0.5, 0.75) * (tall ? 0 : 1))
      return 1 - Math.min(1, Math.max(box * dodge, top, corners * opening, heading))
    }
    for (const l of layers) {
      // The pepper you picked comes forward and the other kind steps back
      const pick = l.kind === 'other' ? -Math.abs(v.pepper) : l.kind === 'piquin' ? v.pepper : -v.pepper
      const chosen = 1 + ringIn * (pick > 0 ? pick * 0.6 : pick * 0.72)
      // The ones that circle the bottle are only out for one scene, so skip them the rest of the time
      l.mesh.count = ringIn > 0 ? l.seeds.length : l.field
      l.mesh.visible = paper < 1
      if (l.mesh.visible) for (let i = 0; i < l.mesh.count; i++) {
        const d = l.seeds[i]
        q.setFromEuler(eu.set(d.e.x + time * d.v * 0.5 + t * d.v * 3, d.e.y + time * d.v * 0.4, d.e.z + t * d.v * 2))
        let s: number
        if (d.ring) {
          const a = d.a + t * 1.7 + time * 0.07, R = lerp(3.4, tall ? 1.05 : 1.3, ringIn) + d.v * 0.7
          pos.set(Math.sin(a) * R, d.y * 0.2 + Math.sin(a) * 0.42, Math.cos(a) * R).applyQuaternion(q2.setFromEuler(eu.set(0.85, 0, 0.2))).add(holder.position)
          s = d.s * ringIn * 0.62 * clear() * chosen + 1e-5
        } else {
          // Closer things move further when you scroll, same as looking out a car window
          const depth = camera.position.z - d.z, par = 5.2 / depth
          pos.set((d.x / 4.6) * halfW * depth * 1.05, wrap(d.y + t * par * 1.15 + time * 0.012, 3.1), d.z)
          s = d.s * (1 - 0.35 * lineup) * (1 - paper) * clear() * chosen + 1e-5
        }
        l.mesh.setMatrixAt(i, m4.compose(pos, q, scl.set(s, s, s)))
      }
      l.mesh.instanceMatrix.needsUpdate = true
    }

    near.forEach((n) => {
      n.m.visible = paper < 1
      if (!n.m.visible) return
      const hh = TAN * n.d, y = wrap(n.y * 1.2 + t * 1.5 * (2 / n.d) + time * 0.01, 1.75)
      n.m.position.set(camera.position.x * (1 - n.d * 0.1) + n.side * hh * camera.aspect * (tall ? 1.0 : 0.96), y * hh + camera.position.y, camera.position.z - n.d)
      n.m.scale.setScalar(n.s * hh * 1.7 * (tall ? 0.7 : 1)); n.m.rotation.z = n.rot + t * 0.5 * n.side
      n.m.material.opacity = 0.96 * (1 - paper) * (tall ? 1 - 0.85 * opening : 1)
    })

    // Row of bottles: the main one is in the middle and the rest slide in from the
    // sides, then they all move along as you scroll or drag
    const travel = Math.max(0, t - LAST) * 1.5 + v.row * lineup, gap = tall ? 1.15 : 1.42
    const place = (o: THREE.Object3D, slot: number) => {
      const u = wrap(slot - travel, COUNT / 2)
      const spread = 1 + (1 - lineup) * 1.6
      o.position.set(u * gap * spread, -0.24 - u * u * 0.06 + rise(leave - Math.abs(u) * 0.07) * 5.6 + Math.sin(time * 0.7 + slot * 1.7) * 0.04, 0.55 - Math.abs(u) * 0.62)
      o.rotation.set(0.04, -u * 0.42 + px * 0.12, -u * 0.15 + Math.sin(slot * 2.4) * 0.05)
    }
    const half = halfW * 1.25 * camera.position.z
    line.forEach((b, i) => {
      b.group.visible = i ? lineup > 0.001 : lineup > 0.5
      if (!b.group.visible) return
      place(b.group, i)
      // Skip any that are off the screen
      if (Math.abs(b.group.position.x) > half + 0.6 || b.group.position.y > 4.2) b.group.visible = false
    })
    hero.group.visible = lineup <= 0.5
    if (lineup > 0) {
      from.copy(holder.position)
      const rz = holder.rotation.z, rx = holder.rotation.x, ry = hero.group.rotation.y
      place(holder, 0)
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
    sign.position.set(0, lerp(-5.6, tall ? -1.8 : -1.42, lineup) - 5 * rise(leave * 1.25), -2.6)
    sign.rotation.z = -t * 0.55 - time * 0.03

    renderer.render(scene, camera)
  }

  // Draw every scene once while the loading screen is still up. Otherwise the
  // graphics card sets things up the first time you scroll to them, and it hitches
  const warm = async () => {
    // Lets the graphics card prepare everything side by side where it can, without freezing the page
    await renderer.compileAsync(scene, camera)
    // A tiny picture sets things up just as well as a full one
    renderer.setPixelRatio(0.25)
    const stops = [0, 0.5, 1, 2, 3, 3.5, 4]
    for (const [i, t] of stops.entries()) {
      render({ ...REST, t, now: t })
      opts.onProgress?.(0.6 + (0.4 * (i + 1)) / stops.length)
      await new Promise((done) => setTimeout(done))
    }
    resize()
  }

  // Hands all the graphics memory back
  const dispose = () => {
    const bin = new Set<{ dispose(): void }>([env, ...(grain ? [grain] : []), ...Object.values(tex), ...softTex])
    scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh || o instanceof THREE.Light) bin.add(o)
      if (!(o instanceof THREE.Mesh)) return
      bin.add(o.geometry)
      for (const m of [o.material].flat() as THREE.Material[]) {
        bin.add(m)
        if (m instanceof THREE.MeshBasicMaterial) for (const x of [m.map, m.alphaMap]) if (x) bin.add(x)
      }
    })
    bin.forEach((b) => b.dispose())
    renderer.dispose()
  }

  resize()
  return { render, warm, resize, dispose, spot, setOut: (n: number) => { out = n }, renderer, scene, camera, parts: { holder, hero, shade, wall, near, words } }
}
