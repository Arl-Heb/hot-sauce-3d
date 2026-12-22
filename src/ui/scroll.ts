import Lenis from 'lenis'
import { LAST } from '../config'

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]

// Looks after everything to do with scrolling: where you are, which text shows,
// what colour the menu is, and gliding to sections
export function makeScroll(opts: { calm: MediaQueryList; onChange: () => void }) {
  const { calm } = opts
  const track = document.getElementById('track')!, after = document.getElementById('after')!
  const header = document.querySelector('header')!, gauge = document.getElementById('gauge')!
  const stops = all('.stop'), light = all('.inside, .end'), links = all('.links a') as HTMLAnchorElement[]
  const stageEl = document.getElementById('stage')!

  // Measure the page once and remember it. Asking the browser for sizes while
  // scrolling makes it redo the layout every time, which is a big cause of jank
  type Box = { top: number; bottom: number }
  const box = (e: Element): Box => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY } }
  let vh = 1, unit = 1, afterTop = 1, end = 1, boxes: Box[] = [], lightBoxes: Box[] = [], linkTops: number[] = []
  const state = { t: 0, visible: true, out: LAST + 0.6 }
  let y = scrollY, turned = scrollY, away = false, ink: boolean | undefined, current = -2, read = -1
  const faded: number[] = [], phone = matchMedia('(max-width: 820px)')

  function measure() {
    vh = stops[0].querySelector<HTMLElement>('.pin')!.offsetHeight
    unit = stops[0].offsetHeight
    boxes = stops.map(box); lightBoxes = light.map(box)
    linkTops = links.map((a) => box(document.querySelector(a.hash)!).top)
    afterTop = box(after).top
    end = document.documentElement.scrollHeight - innerHeight
    state.out = (afterTop - vh * 0.75) / unit // a quarter of the way up the screen
    update()
  }

  function update() {
    y = scrollY
    state.t = Math.max(0, y / unit)
    const visible = y < afterTop + vh * 0.3 // the top of the cream section is see-through
    if (visible !== state.visible) { state.visible = visible; stageEl.style.visibility = visible ? 'visible' : 'hidden' }
    // Fade each bit of text in and out as its scene comes and goes. Only touch the
    // page when the number has really changed
    if (!calm.matches) boxes.forEach((b, i) => {
      const stop = b.bottom - vh, last = i === boxes.length - 1
      const o = Math.round(clamp01(Math.min(i ? (y - b.top) / (vh * 0.34) + 1 : 1, last ? 1 - (y - stop + vh * 0.55) / (vh * 0.25) : 1 - (y - stop) / (vh * 0.38))) * 200) / 200
      if (faded[i] === o) return
      // Faded out buttons shouldn't be clickable or in the tab order
      if ((o === 0) !== (faded[i] === 0)) stops[i].querySelector('.copy')?.classList.toggle('gone', o === 0)
      stops[i].style.setProperty('--o', String((faded[i] = o)))
    })
    // The menu gets out of the way going down and comes back going up. On phones that's
    // from the start, since there's less room. On bigger screens it waits until after the 3D.
    // It needs a proper move in one direction, so a shaky thumb doesn't set it off
    if (away ? y > turned : y < turned) turned = y
    const hide = y > (phone.matches ? vh * 0.12 : afterTop - vh * 0.3) && (away ? turned - y < 30 : y - turned > 60)
    if (hide !== away) { header.classList.toggle('away', (away = hide)); turned = y }
    // Swap the menu to dark text when it's over a light section
    const isInk = (at: number) => (state.t > 3.5 && at < afterTop && !document.documentElement.classList.contains('flat')) || lightBoxes.some((b) => b.top < at && b.bottom > at)
    const next = isInk(y + 40)
    if (next !== ink) header.classList.toggle('ink', (ink = next))
    gauge.classList.toggle('ink', isInk(y + vh - 60))
    const done = Math.round(clamp01(y / end) * 200) / 200
    if (done !== read) gauge.style.setProperty('--read', String((read = done)))
    // Underline whichever menu link you're in
    let here = -1
    linkTops.forEach((top, i) => { if (y > top - vh * 0.4) here = i })
    if (here !== current) {
      links[current]?.removeAttribute('aria-current')
      links[(current = here)]?.setAttribute('aria-current', 'true')
    }
  }

  // Lenis turns the chunky steps of a mouse wheel into one smooth glide. Touch is
  // left alone because phones already do this better than any library
  let lenis: Lenis | null = null
  const setup = () => {
    lenis?.destroy()
    lenis = calm.matches ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 })
    track.classList.toggle('fade', !calm.matches)
    if (calm.matches) { faded.length = 0; document.querySelectorAll('.gone').forEach((e) => e.classList.remove('gone')) }
    update(); opts.onChange()
  }
  calm.addEventListener('change', setup)
  addEventListener('scroll', opts.onChange, { passive: true })
  addEventListener('wheel', opts.onChange, { passive: true })

  const goTo = (target: HTMLElement, jump = false, then?: () => void) => {
    const focus = () => { target.tabIndex = -1; target.focus({ preventScroll: true }) } // so the keyboard carries on from here
    if (!lenis) { target.scrollIntoView(); focus(); then?.(); return }
    // Lenis can miss a scroll that lands on the same frame as its last one, and then
    // it glides from the wrong place. So tell it where the page really is first
    const from = scrollY, to = target.getBoundingClientRect().top + from
    lenis.scrollTo(from, { immediate: true, force: true })
    lenis.scrollTo(to, { immediate: jump, force: true, duration: 1.8, easing: (k) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2), onComplete: () => then?.() })
    focus(); opts.onChange()
  }
  // Menu links glide to their section
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    const target = a && document.querySelector<HTMLElement>(a.hash)
    if (!a || !target || e.defaultPrevented || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    history.replaceState(null, '', a.hash === '#top' ? location.pathname + location.search : a.hash)
    goTo(target, a.classList.contains('skip'))
  })

  setup(); measure()
  // Fonts and pictures can change the page height, so measure again when they do
  new ResizeObserver(measure).observe(document.body)

  return {
    state, measure, goTo,
    // Moves the glide along. Says whether it's still going
    frame(now: number) { lenis?.raf(now); update(); return Boolean(lenis?.isScrolling) },
    hold(on: boolean) { if (on) lenis?.stop(); else lenis?.start() },
  }
}
export type Scroll = ReturnType<typeof makeScroll>
