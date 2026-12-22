import '@fontsource/holtwood-one-sc/latin.css'
import '@fontsource-variable/besley/wght.css'
import './style.css'
import { BUDGET, FOLLOW } from './config'
import type { Stage } from './three/stage'
import { makeExplore } from './ui/explore'
import { makeMenu } from './ui/menu'
import { pickTier, Quality } from './ui/quality'
import { makeScroll } from './ui/scroll'

const root = document.documentElement, loader = document.getElementById('loader')!
const calm = matchMedia('(prefers-reduced-motion: reduce)')
// With ?tier= in the address nothing adapts and nothing times out, so tests and
// screenshots always come out the same
const forced = location.search.includes('tier=')
const ease = (from: number, to: number, speed: number, dt: number) => to + (from - to) * Math.exp(-speed * dt)

// One loop runs everything, so the text and the 3D always move on the same frame.
// It goes to sleep when there's nothing to draw, and wake() starts it again
let running = 0, nap = 0, stirred = 0
const handheld = matchMedia('(pointer: coarse)').matches
// True while a phone is ticking over at the slower rate
let resting = false
const wake = () => { if (!running && !document.hidden) { if (!resting) last = performance.now(); running = requestAnimationFrame(tick) } }
let last = performance.now(), time = 0, t = 0, px = 0, py = 0, dirty = true, stage: Stage | null = null
let quality = new Quality(BUDGET.steps)
const poke = () => { dirty = true; stirred = performance.now(); clearTimeout(nap); wake() }

const scroll = makeScroll({ calm, onChange: poke })
const explore = makeExplore(calm, poke)
makeMenu(scroll)
t = scroll.state.t

// The bottle turns slightly towards the mouse. Touch is left out on purpose
const aim = { x: 0, y: 0 }
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || calm.matches) return
  aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = 1 - (e.clientY / innerHeight) * 2
  poke()
}, { passive: true })
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(nap); cancelAnimationFrame(running); running = 0 } else poke() })

function tick(now: number) {
  running = 0
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, 0.05)
  last = now
  const gliding = scroll.frame(now), { state } = scroll
  const playing = explore.frame(dt, state.t)
  const drawing = stage && state.visible
  explore.follow(stage?.spot ?? { x: 0, y: 0, w: 0, h: 0 }, Boolean(drawing))
  if (stage && drawing) {
    const still = calm.matches
    t = still ? state.t : ease(t, state.t, FOLLOW.scroll, dt)
    px = still ? 0 : ease(px, aim.x, FOLLOW.pointer, dt); py = still ? 0 : ease(py, aim.y, FOLLOW.pointer, dt)
    const settling = Math.abs(state.t - t) > 0.0005
    // Normally it floats all the time. With motion turned off, or on something
    // really slow, it only redraws when you do something
    const idle = still || quality.drowning
    if (!idle) time += dt
    if (!idle || dirty || settling || playing || gliding) {
      dirty = false
      // Changing size wipes the canvas, so it has to happen before drawing, not after
      const size = still || forced || resting ? undefined : quality.frame(raw, !settling)
      if (size !== undefined) stage.resize(size)
      stage.setOut(state.out)
      stage.render({ t, now: state.t, time, px, py, ...explore.live })
    }
    if (settling || playing || gliding) wake()
    // Left alone for a second and a half? Slow down until it's touched again
    else if (!idle) { if (handheld && now - stirred > 1500) { resting = true; nap = window.setTimeout(wake, 1000 / BUDGET.restFps - 9) } else { resting = false; wake() } }
  }
  if (gliding || playing) wake()
}

// Sections below the 3D ease in as you reach them
if (!calm.matches && 'IntersectionObserver' in window) {
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target) }
  }), { rootMargin: '0px 0px -6% 0px' })
  document.querySelectorAll('.two figure, .two > div > *, #foods li, .macro h2, .macro p, .end .wrap > *').forEach((e) => { e.classList.add('rise'); seen.observe(e) })
}

document.getElementById('again')!.addEventListener('click', (e) => {
  e.preventDefault()
  scroll.goTo(document.getElementById('top')!, false, () => explore.shake())
})

// Phones fire a resize every time the address bar hides, so ignore those or the
// picture jumps around
let seenW = innerWidth, seenH = innerHeight
addEventListener('resize', () => {
  if (innerWidth === seenW && Math.abs(innerHeight - seenH) < 140) return
  seenW = innerWidth; seenH = innerHeight
  stage?.resize(); poke()
})

// If 3D doesn't work on this device, show a still picture instead
function flat() {
  root.classList.remove('live'); root.classList.add('flat')
  scroll.measure()
}

function shutDown() { stage?.dispose(); stage = null }

const later = (ms: number, why: string) => new Promise<never>((_, no) => setTimeout(() => no(new Error(why)), ms))

// Loads the 3D scene, then hands it to the loop above
let crashes = 0
async function start() {
  const tier = pickTier()
  if (tier === 'none') return flat()
  const canvas = document.getElementById('c') as HTMLCanvasElement
  let gaveUp = false
  const load = async () => {
    // The 3D code is its own file, so the page isn't held up downloading it.
    // The headline and sign are drawn with this font, so wait for it (but not forever)
    const [{ createStage }] = await Promise.all([
      import('./three/stage'),
      Promise.race([document.fonts.load('100px "Holtwood One SC"'), new Promise((r) => setTimeout(r, 2500))]),
    ])
    const s = await createStage(canvas, { tier, onProgress: (k) => loader.style.setProperty('--k', String(k)) })
    await s.warm()
    // Took too long and the still picture is already up, so clean up quietly
    if (gaveUp) { s.dispose(); throw new Error('Finished after giving up') }
    return s
  }
  try {
    const s = await (forced ? load() : Promise.race([load(), later(BUDGET.loadTimeout, 'The 3D took too long to load')]))
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      if (stage !== s) return
      // The graphics card dropped us, usually after sleep or a driver update. Show
      // the picture, then build it all again on a fresh canvas
      shutDown(); flat()
      if (++crashes > 3) return
      setTimeout(() => {
        const fresh = canvas.cloneNode() as HTMLCanvasElement
        canvas.replaceWith(fresh)
        void start()
      }, 700)
    })
    stage = s; quality = new Quality(BUDGET.steps); t = scroll.state.t
    s.setOut(scroll.state.out)
    s.render({ t, now: t, time, px: 0, py: 0, ...explore.live })
    root.classList.remove('flat'); root.classList.add('live')
    scroll.measure(); poke()
    // Fetch and unpack the big photos now the 3D is up, otherwise the page stutters right as they appear
    document.querySelectorAll<HTMLImageElement>('#after img').forEach((i) => { i.loading = 'eager'; void i.decode().catch(() => {}) })
  } catch (e) {
    gaveUp = true
    console.warn('3D scene unavailable, showing the still image.', e)
    flat()
  }
}
void start()
