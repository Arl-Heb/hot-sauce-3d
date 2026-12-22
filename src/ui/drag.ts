// Makes something you can grab and pull sideways, by mouse, finger or arrow keys.
// It never blocks scrolling: up and down still belong to the page
export function makeDrag(el: HTMLElement, on: { move: (dx: number) => void; release?: (speed: number) => void; tap?: () => void; key: (dir: 1 | -1) => void }) {
  let id = -1, x0 = 0, y0 = 0, x = 0, speed = 0, last = 0, pulling = false
  el.addEventListener('pointerdown', (e) => {
    if (id !== -1 || e.button) return
    id = e.pointerId; x = x0 = e.clientX; y0 = e.clientY; speed = 0; last = e.timeStamp; pulling = false
    el.setPointerCapture(id)
  })
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return
    const dx = e.clientX - x
    // Wait for a proper pull, so a wobbly tap doesn't count
    if (!pulling && Math.abs(e.clientX - x0) < 6) return
    pulling = true
    const dt = Math.max(1, e.timeStamp - last)
    speed = speed * 0.6 + (dx / dt) * 0.4
    x = e.clientX; last = e.timeStamp
    on.move(dx)
  })
  const stop = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    id = -1
    if (pulling) on.release?.(e.type === 'pointerup' && e.timeStamp - last < 90 ? speed : 0)
    else if (e.type === 'pointerup' && Math.abs(e.clientY - y0) < 10) on.tap?.()
  }
  el.addEventListener('pointerup', stop)
  el.addEventListener('pointercancel', stop)
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); on.key(e.key === 'ArrowRight' ? 1 : -1) }
    else if ((e.key === 'Enter' || e.key === ' ') && on.tap) { e.preventDefault(); on.tap() }
  })
}
