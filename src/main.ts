import '@fontsource/holtwood-one-sc'
import '@fontsource-variable/archivo'
import './style.css'
import posterUrl from './assets/poster.webp'
import posterTallUrl from './assets/poster-tall.webp'
import stillA from './assets/still-a.webp'
import stillB from './assets/still-b.webp'
import { createStage, damp, LAST } from './stage'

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
$<HTMLImageElement>('still-a').src = stillA
$<HTMLImageElement>('still-b').src = stillB
$<HTMLImageElement>('poster').src = innerWidth / innerHeight < 0.85 ? posterTallUrl : posterUrl

const stageEl = $('stage'), canvas = $<HTMLCanvasElement>('c'), loader = $('loader'), header = document.querySelector('header')!
const after = $('after'), track = $('track')
const stops = [...document.querySelectorAll<HTMLElement>('.stop')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

// How far you've scrolled, counted in scenes: 0 is the first one and LAST is the
// row of bottles
let scrollT = 0, stageVisible = true
function readScroll() {
  const y = scrollY, vh = stops[0].querySelector<HTMLElement>('.pin')!.offsetHeight
  scrollT = Math.max(0, y / stops[0].offsetHeight)
  stageVisible = after.getBoundingClientRect().top > 0
  stageEl.style.visibility = stageVisible ? 'visible' : 'hidden'
  // Fade each bit of text in and out as its scene comes and goes
  if (!calm.matches) stops.forEach((s, i) => {
    const top = s.offsetTop, end = top + s.offsetHeight - vh
    const o = Math.min(i ? (y - top) / (vh * 0.34) + 1 : 1, i === LAST ? 1 : 1 - (y - end) / (vh * 0.38))
    s.style.setProperty('--o', Math.max(0, Math.min(1, o)).toFixed(3))
  })
  // Swap the menu to dark text when it's over a light section
  const mid = after.offsetTop, h = 40
  const paperTop = scrollT > LAST - 0.5 && y + h < mid
  const under = [...document.querySelectorAll<HTMLElement>('.inside, .end')].some((e) => { const r = e.getBoundingClientRect(); return r.top < h && r.bottom > h })
  header.classList.toggle('ink', paperTop || under)
}
track.classList.toggle('fade', !calm.matches)
addEventListener('scroll', readScroll, { passive: true })
addEventListener('resize', readScroll)
readScroll()

// Loads the 3D scene and starts the loop that draws it
async function start() {
  const narrow = innerWidth < 820
  // Phones and older laptops get the lighter version
  const high = !narrow && (navigator.hardwareConcurrency ?? 8) > 4
  // The spinning sign is drawn with this font, so wait for it (but not forever)
  await Promise.race([document.fonts.load('100px "Holtwood One SC"'), new Promise((r) => setTimeout(r, 1500))])
  const stage = await createStage(canvas, { high, onProgress: (k) => loader.style.setProperty('--k', String(k)) })

  let dpr = Math.min(devicePixelRatio || 1, narrow ? 1.75 : 2)
  const size = () => { stage.renderer.setPixelRatio(dpr); stage.resize() }
  size()
  let seenW = innerWidth
  // Phones fire a resize every time the address bar hides, so ignore those or the
  // picture jumps around
  addEventListener('resize', () => { if (innerWidth !== seenW || !narrow) { seenW = innerWidth; size() } })

  // The bottle turns slightly towards the mouse. Touch is left out on purpose
  const aim = { x: 0, y: 0 }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = 1 - (e.clientY / innerHeight) * 2 } }, { passive: true })

  let t = scrollT, px = 0, py = 0, last = performance.now(), time = 0, slow = 0, frames = 0, shown = -1
  stage.render(t, 0)
  stageEl.classList.add('on'); loader.classList.add('done')
  const tick = (now: number) => {
    requestAnimationFrame(tick)
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.05); last = now
    // Don't waste battery drawing something nobody can see
    if (!stageVisible || document.hidden) return
    if (calm.matches) { // reduced motion: only move when they scroll
      if (shown !== scrollT) stage.render((shown = scrollT), 0)
      return
    }
    time += dt
    t = damp(t, scrollT, 5.5, dt); px = damp(px, aim.x, 3, dt); py = damp(py, aim.y, 3, dt)
    stage.render(t, time, px, py)
    // If the device can't keep up, drop the resolution a bit
    if (++frames > 20 && raw < 0.5) {
      slow = slow * 0.95 + raw * 0.05
      if (slow > 0.026 && dpr > 0.8 && frames > 60) { dpr = Math.max(0.8, dpr * 0.8); frames = 0; slow = 0; size() }
    }
  }
  requestAnimationFrame(tick)
  canvas.addEventListener('webglcontextlost', flat)
}

// If 3D doesn't work on this device, show a still picture instead
function flat() {
  stageEl.classList.add('flat'); stageEl.classList.remove('on'); loader.classList.add('done')
}

start().catch((e) => { console.warn('3D scene unavailable, showing the still image.', e); flat() })
