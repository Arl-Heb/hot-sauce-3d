import '@fontsource/holtwood-one-sc'
import '@fontsource-variable/archivo'
import Lenis from 'lenis'
import './style.css'
import posterUrl from './assets/poster.webp'
import posterTallUrl from './assets/poster-tall.webp'
import stillA from './assets/still-a.webp'
import stillB from './assets/still-b.webp'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

// Ingredients and foods come from the McCormick product page. Edit them here
const INGREDIENTS: [string, string][] = [['Water', ''], ['Peppers', 'Arbol and piquin'], ['Salt', ''], ['Vinegar', ''], ['Garlic powder', ''], ['Spices', ''], ['Xanthan gum', 'For thickness']]
const FOODS = ['Eggs', 'Pizza', 'Rice and beans', 'Tacos', 'Drinks']
for (const [name, note] of INGREDIENTS) {
  const li = document.createElement('li'); li.textContent = name
  if (note) { const s = document.createElement('span'); s.textContent = note; li.append(s) }
  $('ingredients').append(li)
}
for (const f of FOODS) { const li = document.createElement('li'); li.textContent = f; $('foods').append(li) }

const stageEl = $('stage'), canvas = $<HTMLCanvasElement>('c'), loader = $('loader'), header = document.querySelector('header')!
const after = $('after'), track = $('track')
const stops = [...document.querySelectorAll<HTMLElement>('.stop')]
const light = [...document.querySelectorAll<HTMLElement>('.inside, .end')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

// Measure the page once and remember it. Asking the browser for sizes while
// scrolling makes it redo the layout every time, which is a big cause of jank
type Box = { top: number; bottom: number }
let vh = 1, unit = 1, afterTop = 1, boxes: Box[] = [], lightBoxes: Box[] = []
const box = (e: HTMLElement): Box => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY } }
let onMeasure = (_out: number) => {}
function measure() {
  vh = stops[0].querySelector<HTMLElement>('.pin')!.offsetHeight
  unit = stops[0].offsetHeight
  boxes = stops.map(box); lightBoxes = light.map(box)
  afterTop = box(after).top
  onMeasure((afterTop - vh * 0.75) / unit) // a quarter of the way up the screen
  update(scrollY)
}

// How far you've scrolled, counted in scenes: 0 is the first one, 4 is the row of
// bottles
let scrollT = 0, stageVisible = true, inked: boolean | undefined
const faded: number[] = []
function update(y: number) {
  scrollT = Math.max(0, y / unit)
  const show = y < afterTop + vh * 0.3 // the top of the cream section is see-through
  if (show !== stageVisible) { stageVisible = show; stageEl.style.visibility = show ? 'visible' : 'hidden' }
  // Fade each bit of text in and out as its scene comes and goes. Only touch the
  // page when the number has really changed
  if (!calm.matches) boxes.forEach((b, i) => {
    const end = b.bottom - vh, last = i === boxes.length - 1
    const o = Math.round(clamp01(Math.min(i ? (y - b.top) / (vh * 0.34) + 1 : 1, last ? 1 - (y - end + vh * 0.55) / (vh * 0.25) : 1 - (y - end) / (vh * 0.38))) * 200) / 200
    if (faded[i] !== o) stops[i].style.setProperty('--o', String((faded[i] = o)))
  })
  // Swap the menu to dark text when it's over a light section
  const at = y + 40
  const ink = (scrollT > 3.5 && at < afterTop && !stageEl.classList.contains('flat')) || lightBoxes.some((b) => b.top < at && b.bottom > at)
  if (ink !== inked) header.classList.toggle('ink', (inked = ink))
}
track.classList.toggle('fade', !calm.matches)
measure()
// Fonts and pictures can change the page height, so measure again when they do
new ResizeObserver(() => measure()).observe(document.body)

// Lenis turns the chunky steps of a mouse wheel into one smooth glide. Touch is
// left alone because phones already do this better than any library
const lenis = calm.matches ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 })
if (!lenis) addEventListener('scroll', () => update(scrollY), { passive: true })

// Menu links glide to their section
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]')
  const target = a && document.querySelector<HTMLElement>(a.hash)
  if (!a || !target || !lenis) return
  e.preventDefault()
  lenis.scrollTo(target, { immediate: a.classList.contains('skip'), duration: 1.8, easing: (k) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2) })
  target.tabIndex = -1; target.focus({ preventScroll: true }) // so the keyboard carries on from here
})

// One loop runs everything, so the text and the 3D always move on the same frame
let draw = (_now: number) => {}
requestAnimationFrame(function tick(now) {
  requestAnimationFrame(tick)
  if (lenis) { lenis.raf(now); update(scrollY) }
  draw(now)
})

// Sections below the 3D ease in as you reach them
if (!calm.matches) {
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target) }
  }), { rootMargin: '0px 0px -6% 0px' })
  document.querySelectorAll('.two > *, #foods li, .end .wrap > *').forEach((e) => { e.classList.add('rise'); seen.observe(e) })
}

// Unpack the big pictures early, otherwise the page stutters right as they appear
async function pictures() {
  for (const [id, src] of [['still-a', stillA], ['still-b', stillB]]) {
    const img = $<HTMLImageElement>(id); img.src = src
    await img.decode().catch(() => {})
  }
}

// Loads the 3D scene, then plugs it into the loop above
async function start() {
  const narrow = innerWidth < 820
  // Phones and older laptops get the lighter version
  const high = !narrow && (navigator.hardwareConcurrency ?? 8) > 4
  // The 3D code is its own file so the text shows up without waiting for it
  const [{ createStage, damp, setOut }] = await Promise.all([
    import('./stage'),
    // The spinning sign is drawn with this font, so wait for it (but not forever)
    Promise.race([document.fonts.load('100px "Holtwood One SC"'), new Promise((r) => setTimeout(r, 1500))]),
  ])
  onMeasure = setOut
  measure()
  const stage = await createStage(canvas, { high, onProgress: (k) => loader.style.setProperty('--k', String(k)) })
  await stage.warm()

  let seenW = innerWidth
  // Phones fire a resize every time the address bar hides, so ignore those or the
  // picture jumps around
  addEventListener('resize', () => { if (innerWidth !== seenW || !narrow) { seenW = innerWidth; stage.resize() } })

  // The bottle turns slightly towards the mouse. Touch is left out on purpose
  const aim = { x: 0, y: 0 }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = 1 - (e.clientY / innerHeight) * 2 } }, { passive: true })

  let t = scrollT, px = 0, py = 0, last = performance.now(), time = 0, avg = 1 / 60, frames = 0, quality = 1, shown = -1, lost = false
  stage.render(t, 0, 0, 0, scrollT)
  stageEl.classList.add('on'); loader.classList.add('done')
  void pictures()

  draw = (now) => {
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.05); last = now
    // Don't waste battery drawing something nobody can see
    if (!stageVisible || document.hidden || lost) return
    if (calm.matches) { // reduced motion: only move when they scroll
      if (shown !== scrollT) stage.render((shown = scrollT), 0)
      return
    }
    time += dt
    t = damp(t, scrollT, 9, dt); px = damp(px, aim.x, 3, dt); py = damp(py, aim.y, 3, dt)
    stage.render(t, time, px, py, scrollT)
    // If the device can't keep up, lower the resolution. Changing it costs a frame,
    // so wait for a pause in the scrolling unless things are really struggling
    if (raw < 0.25) avg += (raw - avg) * 0.06
    const still = Math.abs(scrollT - t) < 0.002
    if (++frames > 45 && quality > 0.6 && ((avg > 0.021 && still) || avg > 0.034)) {
      quality = Math.max(0.6, quality * 0.8); frames = 0; avg = 1 / 60
      stage.resize(quality)
    }
  }
  canvas.addEventListener('webglcontextlost', () => { lost = true; flat() })
}

// If 3D doesn't work on this device, show a still picture instead
function flat() {
  $<HTMLImageElement>('poster').src = innerWidth / innerHeight < 0.85 ? posterTallUrl : posterUrl
  stageEl.classList.add('flat'); stageEl.classList.remove('on'); loader.classList.add('done')
  track.classList.add('flat'); void pictures(); update(scrollY)
}

start().catch((e) => { console.warn('3D scene unavailable, showing the still image.', e); flat() })
