import type { View } from '../three/stage'
import { FOLLOW, LAST } from '../config'
import { makeDrag } from './drag'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const TAU = Math.PI * 2, BOTTLES = 9

const PEPPERS = {
  both: 'Arbol is the long, slim one. Piquin is the tiny one. They go in together with garlic and spices.',
  arbol: 'Long, slim and bright red. On its own it runs from about 15,000 to 65,000 Scoville units.',
  piquin: 'Small enough to lose in your palm, and a lot hotter than it looks.',
}
// Cholula, bell pepper and habanero numbers are from McCormick's Cholula FAQ
const HEAT = [
  { name: 'Bell pepper', range: '0 to 100', warmth: -1 },
  { name: 'Cholula Original', range: '1,000 to 2,000', warmth: 0 },
  { name: 'Jalapeño', range: '2,500 to 8,000', warmth: 0.3 },
  { name: 'Arbol pepper', range: '15,000 to 65,000', warmth: 0.65 },
  { name: 'Habanero', range: '200,000 to 300,000', warmth: 1 },
]

type Hands = Pick<View, 'spin' | 'shake' | 'cap' | 'pepper' | 'heat' | 'row'>

// All the bits you can play with. want is where each thing is heading, and live
// is where it's got to, so everything eases instead of jumping
export function makeExplore(calm: MediaQueryList, onChange: () => void) {
  const live: Hands = { spin: 0, shake: 0, cap: 0, pepper: 0, heat: 0, row: 0 }
  const want = { ...live }
  let coast = 0, grabbedAt = 0, t = 0

  // Turn the bottle
  const grab = $('grab')
  const describe = () => {
    const deg = ((Math.round((want.spin / TAU) * 360) % 360) + 360) % 360
    grab.setAttribute('aria-valuenow', String(deg))
    grab.setAttribute('aria-valuetext', deg < 45 || deg > 315 ? 'Label facing you' : deg < 135 ? 'Turned right' : deg <= 225 ? 'Back of the bottle' : 'Turned left')
  }
  const turn = (by: number) => { want.spin += by; grabbedAt = t; describe(); onChange() }
  const shake = () => { if (!calm.matches) live.shake = 1; onChange() }
  makeDrag(grab, {
    move: (dx) => { coast = 0; turn(dx * 0.0095) },
    release: (speed) => { coast = calm.matches ? 0 : Math.max(-9, Math.min(9, speed * 9.5)); onChange() },
    tap: shake,
    key: (dir) => turn((dir * TAU) / 12),
  })

  // Slide the row of bottles, settling on whichever one is closest
  const slide = $('slide')
  const settle = (n: number) => {
    want.row = Math.round(n)
    const i = (((want.row % BOTTLES) + BOTTLES) % BOTTLES) + 1
    slide.setAttribute('aria-valuenow', String(i)); slide.setAttribute('aria-valuetext', `Bottle ${i} of ${BOTTLES} in the middle`)
    onChange()
  }
  makeDrag(slide, {
    move: (dx) => { want.row -= dx / Math.max(120, innerWidth * 0.17); onChange() },
    release: (speed) => settle(want.row - speed * 0.9),
    key: (dir) => settle(want.row + dir),
  })

  // Cap on, cap off
  const cap = $('cap')
  cap.addEventListener('click', () => {
    want.cap = want.cap ? 0 : 1
    cap.textContent = want.cap ? 'Take the cap off' : 'Put the cap back on'
    onChange()
  })

  // Pick a pepper, or press it again to go back to both
  const picks = [...document.querySelectorAll<HTMLButtonElement>('[data-pepper]')], note = $('pepper-note')
  picks.forEach((b) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true'
    picks.forEach((o) => o.setAttribute('aria-pressed', String(on && o === b)))
    const kind = b.dataset.pepper as 'arbol' | 'piquin'
    want.pepper = !on ? 0 : kind === 'piquin' ? 1 : -1
    note.textContent = PEPPERS[on ? kind : 'both']
    onChange()
  }))

  // Heat scale
  const range = $<HTMLInputElement>('heat-range'), out = $<HTMLOutputElement>('heat-out')
  const showHeat = () => {
    const h = HEAT[Number(range.value)]
    want.heat = h.warmth
    const b = document.createElement('b'), s = document.createElement('span')
    b.textContent = h.name; s.textContent = `${h.range} Scoville units`
    out.replaceChildren(b, s)
    range.setAttribute('aria-valuetext', `${h.name}, ${s.textContent}`)
    onChange()
  }
  range.addEventListener('input', showHeat)
  // Each tap moves on to the next one, then round to the start again
  $('heat-next').addEventListener('click', () => { range.value = String((Number(range.value) + 1) % HEAT.length); showHeat() })
  showHeat() // browsers remember the slider when you reload

  let place = ''
  return {
    live, shake,
    // Moves everything along by one frame. Says whether anything is still moving
    frame(dt: number, scrollT: number) {
      t = scrollT
      if (coast) { want.spin += coast * dt; coast *= Math.exp(-2.4 * dt); if (Math.abs(coast) < 0.05) { coast = 0; describe() } }
      // Scrolling on brings the label back round to the front
      if (want.spin && Math.abs(t - grabbedAt) > 0.55) { coast = 0; const home = Math.round(want.spin / TAU) * TAU; live.spin -= home; want.spin = 0; describe() }
      if (want.row && t < LAST - 0.9) { live.row -= want.row; want.row = 0; settle(0) }
      let moving = coast !== 0 || live.shake > 0
      for (const k of ['spin', 'row', 'cap', 'pepper', 'heat'] as const) {
        const gap = want[k] - live[k]
        if (calm.matches || Math.abs(gap) < 0.0005) { live[k] = want[k]; continue }
        live[k] += gap * (1 - Math.exp(-(k === 'spin' || k === 'row' ? FOLLOW.spin : FOLLOW.choice) * dt))
        moving = true
      }
      live.shake = Math.max(0, live.shake - dt / 0.9)
      return moving
    },
    // Keeps the grab area on top of the bottle
    follow(spot: { x: number; y: number; w: number; h: number }, visible: boolean) {
      const show = visible && t < LAST - 0.6
      if (grab.hidden === show) grab.hidden = !show
      if (!show) return
      const next = `${Math.round(spot.x - spot.w / 2)}px,${Math.round(spot.y - spot.h / 2)}px,${Math.round(spot.w)},${Math.round(spot.h)}`
      if (next === place) return
      place = next
      const [x, y, w, h] = next.split(',')
      grab.style.transform = `translate(${x}, ${y})`; grab.style.width = `${w}px`; grab.style.height = `${h}px`
    },
  }
}
