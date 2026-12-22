import { expect, test, type Page } from '@playwright/test'

// Fails the test if anything goes wrong in the background, even if the page looks fine
function watch(page: Page) {
  const bad: string[] = []
  page.on('pageerror', (e) => bad.push(`error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text()}`) })
  page.on('requestfailed', (r) => bad.push(`failed: ${r.url()}`))
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()}: ${r.url()}`) })
  return bad
}
const live = (page: Page) => expect(page.locator('html')).toHaveClass(/live/, { timeout: 90_000 })
const flat = (page: Page) => expect(page.locator('html')).toHaveClass(/flat/, { timeout: 30_000 })
// Jumps to a scene. 0 is the first one, 4 is the row of bottles
const scene = async (page: Page, t: number) => {
  await page.evaluate((n) => scrollTo(0, n * document.querySelector<HTMLElement>('.stop')!.offsetHeight), t)
  await page.waitForTimeout(700)
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const isPhone = (page: Page) => page.viewportSize()!.width <= 820

// Shows the browser's own warnings in the log, which is where 3D problems turn up
test.beforeEach(({ page }, info) => {
  page.on('console', (m) => { if (process.env.CI && m.type() === 'warning') console.log(`[${info.title}] ${m.text().slice(0, 400)}`) })
})

test.describe('with 3D', () => {
  test('loads cleanly and every picture turns up', async ({ page }) => {
    const bad = watch(page)
    await page.goto('/?tier=low'); await live(page)
    await expect(page.locator('#loader')).toBeHidden()
    for (const t of [1, 2, 3, 4, 5, 6]) await scene(page, t)
    await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(500)
    expect(await page.locator('#after img').evaluateAll((l) => (l as HTMLImageElement[]).every((i) => i.complete && i.naturalWidth > 0))).toBe(true)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(bad).toEqual([])
  })

  test('text holds still while its scene plays', async ({ page }) => {
    await page.goto('/?tier=low'); await live(page)
    for (const [t, id] of [[1.1, 'bottle'], [2.1, 'peppers'], [3.1, 'heat'], [4.2, 'table']] as const) {
      await scene(page, t)
      const top = await page.locator(`#${id} .pin`).evaluate((e) => e.getBoundingClientRect().top)
      expect(Math.abs(top)).toBeLessThan(1)
      await expect(page.locator(`#${id} h2`)).toBeVisible()
    }
    // Text from other scenes shouldn't be reachable while it's faded out
    await expect(page.locator('#cap')).toBeHidden()
  })

  test('scrolling back up gives exactly the same picture', async ({ page }) => {
    // With motion turned off nothing floats, so the pictures can be compared
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/?tier=low'); await live(page)
    const at = async (t: number) => {
      await scene(page, t); await page.waitForTimeout(800)
      // Copy the canvas on the same frame it's drawn, before the browser clears it
      return page.evaluate(() => new Promise<string>((done) => {
        dispatchEvent(new Event('scroll'))
        const c = document.getElementById('c') as HTMLCanvasElement
        let n = 0
        const look = () => { const u = c.toDataURL('image/jpeg', 0.6); if (u.length > 9000 || ++n > 60) done(u); else { dispatchEvent(new Event('scroll')); requestAnimationFrame(look) } }
        requestAnimationFrame(look)
      }))
    }
    const down = [await at(0.5), await at(1.5), await at(3.6)]
    const up = [await at(3.6), await at(1.5), await at(0.5)].reverse()
    expect(new Set(down).size).toBe(3)
    down.forEach((d, i) => { expect(d.length).toBeGreaterThan(9000); expect(up[i] === d).toBe(true) })
  })

  test('the bottle turns with the keyboard and by dragging', async ({ page }) => {
    await page.goto('/?tier=low'); await live(page)
    const grab = page.locator('#grab')
    await grab.focus()
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
    await expect(grab).toHaveAttribute('aria-valuenow', '60')
    await expect(page.locator('#loader')).toBeHidden()
    const b = (await grab.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height * 0.45
    await page.mouse.move(x, y); await page.mouse.down()
    await page.mouse.move(x + 60, y, { steps: 6 }); await page.waitForTimeout(200); await page.mouse.up()
    await expect(grab).not.toHaveAttribute('aria-valuenow', '60')
  })

  test('cap, peppers, heat scale and bottle row all respond', async ({ page }) => {
    await page.goto('/?tier=low'); await live(page)
    await scene(page, 1.05)
    await page.locator('#cap').click()
    await expect(page.locator('#cap')).toHaveText('Take the cap off')
    await scene(page, 2.05)
    const piquin = page.locator('[data-pepper=piquin]'), arbol = page.locator('[data-pepper=arbol]')
    await piquin.click(); await expect(page.locator('#pepper-note')).toContainText('hotter than it looks')
    await arbol.click(); await expect(piquin).toHaveAttribute('aria-pressed', 'false')
    await arbol.click(); await expect(page.locator('#pepper-note')).toContainText('go in together')
    await scene(page, 3.05)
    await expect(page.locator('#heat-range')).toBeVisible()
    await page.locator('#heat-range').focus(); await page.keyboard.press('ArrowRight')
    await expect(page.locator('#heat-out')).toContainText('Jalapeño')
    await expect(page.locator('#heat-range')).toHaveAttribute('aria-valuetext', /Jalapeño/)
    await scene(page, 4.1)
    await page.locator('#slide').focus(); await page.keyboard.press('ArrowRight')
    await expect(page.locator('#slide')).toHaveAttribute('aria-valuenow', '2')
  })

  test('comes back after the graphics card drops out', async ({ page }) => {
    await page.goto('/?tier=low'); await live(page)
    await page.evaluate(() => (document.getElementById('c') as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
    await flat(page)
    await expect(page.locator('#poster')).toBeVisible()
    await live(page)
    await expect(page.locator('#poster')).toBeHidden()
  })

  test('the full quality version runs too', async ({ page }) => {
    test.skip(isPhone(page), 'phones never get this one')
    const bad = watch(page)
    await page.goto('/?tier=high'); await live(page)
    await scene(page, 1); await scene(page, 4)
    expect(bad).toEqual([])
  })
})

test.describe('getting around', () => {
  test('links land where they say', async ({ page }) => {
    await page.goto('/?tier=none'); await flat(page)
    const links = isPhone(page) ? '#menu nav a' : '.links a'
    for (const hash of ['#eat', '#inside', '#heat', '#bottle']) {
      // The menu hides on the way down, so nudge up to bring it back like a person would
      // The last glide can still be finishing, so keep trying until it sticks
      await expect(async () => {
        await page.evaluate(() => scrollBy(0, -120))
        await expect(page.locator('header')).not.toHaveClass(/away/, { timeout: 1000 })
      }).toPass()
      if (isPhone(page)) await page.locator('.menu-button').click()
      await page.locator(`${links}[href="${hash}"]`).click()
      await expect.poll(() => page.locator(hash).evaluate((e) => Math.abs(Math.round(e.getBoundingClientRect().top))), { timeout: 15_000 }).toBeLessThanOrEqual(2)
      expect(await page.evaluate(() => document.activeElement?.id)).toBe(hash.slice(1))
    }
    // Every link on the page has to point at something real
    expect(await page.locator('a[href^="#"]').evaluateAll((l) => l.filter((a) => !document.querySelector((a as HTMLAnchorElement).hash)).length)).toBe(0)
  })

  test('a link still lands right if you scroll just as the last glide ends', async ({ page }) => {
    await page.goto('/?tier=none'); await flat(page)
    const off = (id: string) => page.locator(id).evaluate((e) => Math.abs(Math.round(e.getBoundingClientRect().top)))
    for (const nudge of [-40, -120, 90]) {
      await page.evaluate(() => document.querySelector<HTMLElement>('.links a[href="#inside"]')!.click())
      await expect.poll(() => off('#inside'), { timeout: 15_000 }).toBeLessThanOrEqual(1)
      await page.evaluate((n) => { scrollBy(0, n); document.querySelector<HTMLElement>('.links a[href="#eat"]')!.click() }, nudge)
      await expect.poll(() => off('#eat'), { timeout: 15_000 }).toBeLessThanOrEqual(2)
    }
  })

  test('phone menu works by tap and keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/?tier=none'); await flat(page)
    const open = page.locator('.menu-button'), menu = page.locator('#menu')
    await open.click(); await expect(menu).toBeVisible(); await expect(open).toHaveAttribute('aria-expanded', 'true')
    // Tabbing round should never leave the menu
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement?.closest('#menu')))).toBe(true) }
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden(); await expect(open).toHaveAttribute('aria-expanded', 'false'); await expect(open).toBeFocused()
  })

  test('skip link is the first stop and jumps past the 3D', async ({ page, browserName }) => {
    await page.goto('/?tier=none'); await flat(page)
    // Safari only tabs to links with Option held down
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(page.locator('.skip')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect.poll(() => page.locator('#inside').evaluate((e) => Math.abs(Math.round(e.getBoundingClientRect().top)))).toBeLessThanOrEqual(2)
  })

  test('menu hides going down the page and comes back going up', async ({ page }) => {
    await page.goto('/?tier=none'); await flat(page)
    const top = () => page.locator('header').evaluate((e) => Math.round(e.getBoundingClientRect().bottom))
    await page.evaluate(() => scrollTo(0, document.getElementById('eat')!.offsetTop + 9000)); await expect.poll(top).toBeLessThanOrEqual(0)
    await page.evaluate(() => scrollBy(0, -200)); await expect.poll(top).toBeGreaterThan(40)
  })

  test('ingredients open one at a time', async ({ page }) => {
    await page.goto('/?tier=none'); await flat(page)
    await page.getByText('Vinegar', { exact: true }).click()
    await expect(page.getByText('The tang')).toBeVisible()
    await expect(page.locator('.ledger details[open]')).toHaveCount(1)
  })
})

test.describe('when things go wrong', () => {
  test('no 3D support shows the picture and all the words', async ({ page }) => {
    const bad = watch(page)
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
    await page.goto('/'); await flat(page)
    await expect(page.locator('#poster')).toBeVisible(); await expect(page.locator('h1')).toBeVisible(); await expect(page.locator('#loader')).toBeHidden()
    await expect(page.locator('#grab')).toBeHidden()
    expect(bad).toEqual([])
  })
  test('small screens only download the small pictures', async ({ page }) => {
    const got: string[] = []
    page.on('request', (r) => { if (/webp/.test(r.url())) got.push(r.url().split('/').pop()!) })
    await page.setViewportSize({ width: 412, height: 915 })
    await page.goto('/'); await live(page)
    for (const name of ['label', 'neck', 'wood', 'sauce']) {
      const mine = got.filter((u) => u.startsWith(name))
      expect(mine.length, name).toBeGreaterThan(0)
      expect(mine.every((u) => u.startsWith(name + '-small')), name).toBe(true)
    }
  })
  test('a missing texture falls back to the picture', async ({ page }) => {
    await page.route(/label.*webp/, (r) => r.abort())
    await page.goto('/?tier=low'); await flat(page)
    await expect(page.locator('#loader')).toBeHidden(); await expect(page.locator('#poster')).toBeVisible()
  })
  test('a download that never finishes gives up after 20 seconds', async ({ page }) => {
    await page.route(/stage.*js/, () => {})
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.locator('#loader')).toBeVisible()
    await flat(page)
    await expect(page.locator('#loader')).toBeHidden()
  })
  test('the loading screen clears even if no scripts arrive', async ({ page }) => {
    await page.route(/\.js$/, (r) => r.abort())
    await page.goto('/')
    await expect(page.locator('#loader')).toBeVisible()
    await page.evaluate(() => document.getElementById('loader')!.getAnimations().forEach((a) => a.finish()))
    await expect(page.locator('#loader')).toBeHidden()
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator('.ledger summary')).toHaveCount(7)
  })
  test('motion turned off means no gliding and no fading', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/?tier=low'); await live(page)
    await expect(page.locator('html')).not.toHaveClass(/lenis/)
    await expect(page.locator('.rise')).toHaveCount(0)
    await scene(page, 2); await expect(page.locator('#t-peppers')).toHaveCSS('opacity', '1')
  })
})

test.describe('fits every screen', () => {
  for (const [w, h, name] of [[320, 568, 'small phone'], [430, 932, 'big phone'], [844, 390, 'phone on its side'], [768, 1024, 'tablet'], [1024, 768, 'tablet on its side'], [1440, 900, 'laptop'], [2560, 1080, 'ultrawide']] as const) {
    test(`${name} ${w}x${h}`, async ({ page }) => {
      // Faded text sits slightly lower, so turn that off to measure where it ends up
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/?tier=none'); await flat(page)
      expect(await sideways(page)).toBeLessThanOrEqual(0)
      // Every scene's text has to fit on the screen, since it can't be scrolled to
      const spill = await page.locator('.stop .copy').evaluateAll((l) => l.map((e) => { const p = e.closest('.pin')!.getBoundingClientRect(), c = e.getBoundingClientRect(); return { id: e.closest('section')!.id, over: Math.round(Math.max(p.top - c.top, c.bottom - p.bottom, -c.left, c.right - p.right)) } }).filter((x) => x.over > 0))
      expect(spill).toEqual([])
      // Big enough to tap
      const tiny = await page.locator('a, button, summary, input').evaluateAll((l) => l.filter((e) => (e as HTMLElement).offsetParent && !e.closest('.skip, #menu, footer') && e.getBoundingClientRect().height < 44).map((e) => `${e.textContent} ${Math.round(e.getBoundingClientRect().height)}`))
      expect(tiny).toEqual([])
    })
  }
})
