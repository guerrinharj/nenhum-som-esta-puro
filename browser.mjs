import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  args: [
    '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
try {
  let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  // Browser smoke test runs without a real camera or network access.
  await ctx.addInitScript(() =>
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined }),
  )
  let errors = []
  ctx.on('page', (p) => {
    p.on('pageerror', (e) => {
      console.log(e)
      errors.push(e.message)
    })
    p.on('console', (m) => {
      if (['error', 'warning'].includes(m.type()))
        console.log(m.text().slice(0, 400))
      if (m.type() === 'error') errors.push(m.text())
    })
  })
  await ctx.route('**/*', (route) => {
    let path = new URL(route.request().url()).pathname
    try {
      let body = readFileSync('dist' + (path === '/' ? '/index.html' : path))
      route.fulfill({
        body,
        contentType: path.endsWith('.js')
          ? 'text/javascript'
          : path.endsWith('.css')
            ? 'text/css'
            : path.endsWith('.wasm')
              ? 'application/wasm'
              : 'text/html',
      })
    } catch {
      route.fulfill({ status: 404 })
    }
  })
  let page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  await page.goto('http://localhost:5173/')
  await page.waitForSelector('#bars button', { state: 'attached' })
  let click = (s) => page.locator(s).click()
  let button = (t) => page.getByRole('button', { name: t, exact: true }).click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'sala.png' })
  assert(await page.locator('footer').isHidden())
  await page.waitForFunction(() =>
    document.querySelector('#start').textContent.includes('Silenciar'),
  )
  await page.waitForFunction(
    () => !document.querySelector('#reading').textContent.includes('∞'),
  )
  await click('#panic')
  await page.waitForFunction(() =>
    document.querySelector('#reading').textContent.includes('∞'),
  )
  await click('#panic')
  await click('#hide')
  const popup = ctx.waitForEvent('page')
  await click('#menu summary')
  await click('#projection')
  let art = await popup
  await art.waitForSelector('canvas.art')
  let pixels = () => art.locator('canvas').evaluate((c) => c.toDataURL())
  await page.waitForTimeout(700)
  let first = await pixels()
  await click('#menu summary')
  await button('Acoustics')
  await page.locator('#content input[type=checkbox]').check()
  await page.locator('#volume').fill('0.025')
  await page.waitForTimeout(450)
  assert.equal((await pixels()) === first, true)
  await click('#menu summary')
  await button('Harmonics')
  await button('MAJOR')
  await page.waitForTimeout(2500)
  assert.equal((await pixels()) === first, false)
  await art.screenshot({ path: 'projecao.png' })
  await art.close()
  await button('Corporal')
  await page.keyboard.press('Escape')
  await page.selectOption('#view', 'Topo')
  let b = await page.locator('#scene').boundingBox()
  await page.mouse.click(
    b.x + b.width / 2 - (b.height * 1.4) / 8.64,
    b.y + b.height * 0.51,
  )
  await page.waitForFunction(
    () =>
      parseFloat(
        document
          .querySelector('#bars button:nth-child(5)')
          .title.split('·')
          .pop(),
      ) > 1,
  )
  await page.keyboard.down('w')
  await page.waitForTimeout(350)
  await page.keyboard.up('w')
  await click('#add')
  await click('#body')
  await button('Erguer braços')
  await page.screenshot({ path: 'editor.png' })
  await button('Remover')
  await button('Remover')
  await page.waitForFunction(() =>
    document.querySelector('#stats').textContent.includes('0 ativos'),
  )
  await click('#menu summary')
  await button('Tracking')
  await page.locator('#content select').first().selectOption('Mock')
  await button('Aplicar e conectar')
  await page.waitForFunction(() =>
    document.querySelector('#stats').textContent.includes('2 mãos'),
  )
  await page.waitForTimeout(450)
  await page.reload()
  await page.waitForSelector('#bars button', { state: 'attached' })
  assert.equal(await page.locator('#volume').inputValue(), '0.025')
  assert.deepEqual(errors, [])
  console.log('E2E concluído')
} finally {
  await browser.close()
}
