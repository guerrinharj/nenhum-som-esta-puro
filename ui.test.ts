// @vitest-environment jsdom
import { it, vi, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import 'fake-indexeddb/auto'
let frames = []
vi.mock('three', async (original) => ({
  ...(await original()),
  WebGLRenderer: class {
    setPixelRatio() {}
    getPixelRatio() {
      return 1
    }
    setSize() {}
    render(scene, camera) {
      camera.updateMatrixWorld()
      scene.updateMatrixWorld()
      frames.push(camera.position.clone())
    }
  },
}))
it('navega na sala, desloca por teclado e raycast e sincroniza projeção', async () => {
  document.body.innerHTML = readFileSync('index.html', 'utf8')
    .split('<body>')[1]
    .split('<script')[0]
  let $ = (s) => document.querySelector(s),
    button = (t) =>
      [...document.querySelectorAll('button')].find((b) => b.textContent === t)
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy({}, { get: (o, k) => o[k] || (() => {}) })
  let canvas = $('#scene')
  Object.defineProperties(canvas, {
    clientWidth: { value: 1280 },
    clientHeight: { value: 700 },
  })
  canvas.getBoundingClientRect = () => ({
    width: 1280,
    height: 700,
    top: 0,
    left: 0,
  })
  let channel = new BroadcastChannel('nenhum-spectrum'),
    received
  channel.onmessage = (e) => (received = e.data.a)
  const start = vi
    .spyOn(
      (await import('./tracking')).WebcamTrackingProvider.prototype,
      'start',
    )
    .mockResolvedValue(undefined)
  const audio = vi.spyOn((await import('./audio')).Engine.prototype, 'start')
    .mockImplementation(async function () {
      this.ctx = { state: 'running' } as AudioContext
    })
  await import('./main')
  await vi.waitFor(() =>
    expect(frames.length, $('#notice').textContent).toBeGreaterThan(0),
  )
  expect(audio).toHaveBeenCalledTimes(1)
  expect($('#start').textContent).toContain('Silenciar')
  audio.mockRestore()
  expect($('footer').hidden).toBe(true)
  $('#hide').click()
  expect($('footer').hidden).toBe(false)
  expect(start).not.toHaveBeenCalled()
  $('#hands').click()
  expect(start).toHaveBeenCalledTimes(1)
  start.mockRestore()
  channel.postMessage('ready')
  await vi.waitFor(() => expect(received[0]).toBe(1))
  let view = $('#view')
  expect(view.value).toBe('Pessoa')
  expect(frames.at(-1).y).toBeCloseTo(1.63)
  for (const [kind, y] of [
    ['pointerdown', 440],
    ['pointermove', 190],
    ['pointerup', 190],
  ])
    canvas.dispatchEvent(new MouseEvent(kind, { clientX: 300, clientY: y }))
  canvas.dispatchEvent(new WheelEvent('wheel', { clientX: 900, deltaY: -100 }))
  $('#body').click()
  let sliders = [...document.querySelectorAll('aside input[type=range]')].map(
    (el) => +el.value,
  )
  expect(sliders[3]).toBeGreaterThan(2)
  expect(sliders[6]).toBeCloseTo(1.34)
  expect(sliders[7]).toBeGreaterThan(0.57)
  button('Relaxar').click()
  $('#body').click()
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'w', bubbles: true }),
  )
  await vi.waitFor(() => expect(frames.at(-1).z).toBeLessThan(2.6))
  document.body.dispatchEvent(
    new KeyboardEvent('keyup', { key: 'w', bubbles: true }),
  )
  view.value = 'Topo'
  view.dispatchEvent(new Event('change'))
  await vi.waitFor(() => expect(frames.at(-1).y).toBe(50))
  for (let kind of ['pointerdown', 'pointerup'])
    canvas.dispatchEvent(new MouseEvent(kind, { clientX: 525, clientY: 355 }))
  await vi.waitFor(() => expect(received[4]).toBeGreaterThan(0.01), {
    timeout: 3500,
  })
  $('#add').click()
  expect($('aside').hidden).toBe(true)
  $('#body').click()
  expect(button('V1').classList.contains('on')).toBe(true)
  button('V2').click()
  expect($('aside select').value).toBe('Auto walk')
  button('V1').click()
  button('Erguer braços').click()
  button('Remover').click()
  button('Remover').click()
  expect(button('V1')).toBeFalsy()
  for (let name of [
    'Space',
    'Tracking',
    'Audio routing',
    'Acoustics',
    'Settings',
    'Harmonics',
  ]) {
    button(name).click()
    expect($('h2').textContent).toContain(name)
  }
  button('MAJOR').click()
  await vi.waitFor(() => expect(received[3]).toBeGreaterThan(1))
  button('Corporal').click()
  $('#panic').click()
  expect($('#panic').classList.contains('on')).toBe(true)
  channel.close()
}, 9000)
it('exporta SVG e PDF com dimensão de produção em milímetros', async () => {
  const { vector } = await import('./project'),
    { defaults } = await import('./core')
  const { PDFDocument } = await import('pdf-lib')
  let c = defaults()
  c.scale = 1
  let result
  URL.createObjectURL = (blob) => {
    result = blob
    return 'blob:test'
  }
  URL.revokeObjectURL = () => {}
  let spy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {})
  const read = async () =>
    new Promise((ok, no) => {
      let reader = new FileReader()
      reader.onload = () => ok(reader.result)
      reader.onerror = no
      reader.readAsArrayBuffer(result)
    })
  await vector(c, c.fields[0], false)
  const svg = new TextDecoder().decode(await read())
  expect(Number(svg.match(/width="([\d.]+)mm"/)?.[1])).toBeCloseTo(1900)
  await vector(c, c.fields[0], true)
  let doc = await PDFDocument.load(new Uint8Array(await read()))
  expect((doc.getPages()[0].getWidth() * 25.4) / 72).toBeCloseTo(1900)
  c.scale = 20
  await vector(c, null, false)
  expect(new TextDecoder().decode(await read())).toContain('CAM 0')
  spy.mockRestore()
})
