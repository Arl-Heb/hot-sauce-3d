import type { Scroll } from './scroll'

// Full screen menu for phones. A real <dialog> looks after the hard parts: Escape
// closes it, and the keyboard and screen readers can't wander off behind it
export function makeMenu(scroll: Scroll) {
  const menu = document.getElementById('menu') as HTMLDialogElement
  const open = document.querySelector<HTMLButtonElement>('.menu-button')!, close = menu.querySelector<HTMLButtonElement>('.menu-close')!
  const set = (on: boolean) => {
    open.setAttribute('aria-expanded', String(on))
    document.documentElement.classList.toggle('menu-open', on)
    scroll.hold(on)
  }
  open.addEventListener('click', () => { menu.showModal(); set(true) })
  close.addEventListener('click', () => menu.close())
  menu.addEventListener('close', () => set(false))
  // Close first, then the page glides to wherever the link goes
  menu.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) { set(false); menu.close() } }, true)
  // Turning the phone or widening the window brings the normal links back
  matchMedia('(min-width: 821px)').addEventListener('change', (e) => { if (e.matches && menu.open) menu.close() })
}
