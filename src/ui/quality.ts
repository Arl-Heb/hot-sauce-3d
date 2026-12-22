import { SMALL, type Tier } from '../config.ts'

// Decides which version of the 3D to load. Real graphics cards say who they are,
// so ask, instead of guessing from the screen size alone
export function pickTier(): Tier | 'none' {
  // ?tier=high, low or none in the address forces one, handy for testing
  const forced = new URLSearchParams(location.search).get('tier')
  if (forced === 'high' || forced === 'low' || forced === 'none') return forced
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return 'none'
  // Browsers only allow so many of these at once, so give it straight back when done
  const done = () => gl.getExtension('WEBGL_lose_context')?.loseContext()
  // Small screens get the light version whatever card they have, so no need to ask
  if (matchMedia(SMALL).matches) { done(); return 'low' }
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  const textures = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  done()
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  const weak = /swiftshader|llvmpipe|software|basic render|mali|adreno|powervr|apple a\d/i.test(card)
  return weak || memory <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4 || textures < 8192 ? 'low' : 'high'
}

// Watches how long frames take and says when to change the resolution. It's
// quick to drop, slow to climb back, and stops trying after it's been wrong twice,
// otherwise it would flick between two sizes forever
export class Quality {
  step = 0
  // True when even the lowest setting is a struggle
  drowning = false
  #avg = 1 / 60
  #frames = 0
  #good = 0
  #climbs = 0
  #steps: readonly number[]
  constructor(steps: readonly number[]) { this.#steps = steps }

  // dt is seconds since the last frame, resting means nothing is being scrolled.
  // Gives back the new resolution when it should change, otherwise undefined
  frame(dt: number, resting: boolean): number | undefined {
    if (dt > 0.6) return // switched tabs, not a slow frame
    this.#avg += (dt - this.#avg) * 0.06
    this.#frames++
    this.#good = this.#avg < 0.0182 ? this.#good + dt : 0
    if (this.#frames < 45) return
    // Changing size costs a frame, so wait for a pause unless it's really bad
    if ((this.#avg > 0.021 && resting) || this.#avg > 0.034) {
      // Really struggling, so skip a step instead of crawling down one at a time
      const down = this.#avg > 0.045 ? 2 : 1
      if (this.step < this.#steps.length - 1) return this.#go(Math.min(this.step + down, this.#steps.length - 1))
      this.drowning = this.#avg > 0.07
    } else if (this.step > 0 && this.#good > 6 && resting && this.#climbs < 2) {
      this.#climbs++
      return this.#go(this.step - 1)
    }
  }

  #go(step: number) {
    this.step = step
    this.#frames = 0; this.#good = 0; this.#avg = 1 / 60
    return this.#steps[step]
  }
}
