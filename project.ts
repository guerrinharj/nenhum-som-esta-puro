import { cachedHandModel } from './hands'
import { defaults } from './core'
export async function storage(write = null) {
  let db = await new Promise<IDBDatabase>((ok, no) => {
    let r = indexedDB.open('nenhum', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('state')
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
  return new Promise((ok, no) => {
    let t = db.transaction('state', write ? 'readwrite' : 'readonly'),
      s = t.objectStore('state'),
      req = write ? s.put(write, 1) : s.get(1)
    t.oncomplete = () => {
      ok(req.result)
      db.close()
    }
    t.onabort = () => no(t.error)
  })
}
export function validate(c) {
  function check(obj, ref) {
    for (let k of Object.keys(ref)) {
      if (
        typeof obj[k] !== typeof ref[k] ||
        (typeof ref[k] === 'number' && !Number.isFinite(obj[k]))
      )
        throw Error('Projeto inválido • ' + k)
      if (typeof ref[k] === 'object') check(obj[k], ref[k])
    }
  }
  check(c, defaults())
  for (const cam of c.cameras) check(cam, defaults().cameras[0])
  if (
    !['Webcam', 'WebSocket', 'DepthCamera', 'Recorded', 'Mock'].includes(
      c.source,
    ) ||
    c.width < 5 ||
    c.width > 40 ||
    c.length < 5 ||
    c.length > 40 ||
    c.height < 2.5 ||
    c.height > 40 ||
    c.limit < 1 ||
    c.limit > 120 ||
    c.damping < 0 ||
    c.damping > 0.99 ||
    c.early < 0 ||
    c.early > 1 ||
    c.line < 0.3 ||
    c.line > 12 ||
    c.span < 0.1 ||
    c.span > 1 ||
    !Number.isInteger(c.rings) ||
    c.rings < 1 ||
    c.fields.some(
      (f) =>
        !['floor', 'ceiling', 'left', 'right', 'back', 'front'].includes(
          f.surface,
        ) || !['sphere', 'box', 'plane', 'cylinder'].includes(f.shape),
    )
  )
    throw Error('Projeto fora dos limites')
  for (const list of Object.values(c.presets))
    if (
      !Array.isArray(list) ||
      list.some((n) => !Number.isInteger(n) || n < 2 || n > 32)
    )
      throw Error('Preset inválido')
  if (
    c.fields.length !== 31 ||
    c.fields.some(
      (f, i) =>
        f.n !== i + 2 ||
        f.max < 0 ||
        f.max > 12 ||
        Math.min(f.h, f.w, f.d, f.r, f.curve) <= 0 ||
        f.attack <= 0 ||
        f.release <= 0 ||
        f.smooth < 0,
    ) ||
    !c.cameras.length ||
    c.outputs.length !== 4 ||
    new Set(c.outputs.map((o) => o.channel)).size !== 4 ||
    c.outputs.some(
      (o) =>
        ![1, 2, 3, 4].includes(o.channel) ||
        o.level < 0 ||
        o.level > 1 ||
        o.ms < 0 ||
        o.ms > 200,
    ) ||
    c.volume < 0 ||
    c.volume > 0.35 ||
    c.ceiling < 0.05 ||
    c.ceiling > 0.9 ||
    c.rt < 0.2 ||
    c.rt > 10 ||
    c.pre < 0 ||
    c.pre > 200 ||
    c.wet < 0 ||
    c.wet > 1 ||
    c.rings > 8 ||
    c.scale < 1 ||
    c.f0 < 20 ||
    c.f0 > 500 ||
    (c.ir && !/^data:audio\/[\w.-]+;base64,/.test(c.ir))
  )
    throw Error('Parâmetros inválidos')
  return c
}
export function download(name, data, type = 'application/octet-stream') {
  let el = document.createElement('a')
  el.href = URL.createObjectURL(new Blob([data], { type }))
  el.download = name
  el.click()
  setTimeout(() => URL.revokeObjectURL(el.href), 30000)
}
export async function archive(c) {
  const { zipSync, strToU8 } = await import('fflate')
  let files = { 'project.json': strToU8(JSON.stringify(c)) }
  if (import.meta.env.PROD) {
    let manifest = await fetch('/offline.json')
    if (!manifest.ok) throw Error('Manifesto offline indisponível')
    for (let path of await manifest.json()) {
      let asset = await fetch('/' + path)
      if (!asset.ok) throw Error('Arquivo indisponível ' + path)
      files[path] = new Uint8Array(await asset.arrayBuffer())
    }
  }
  if (c.ir)
    files['impulso.wav'] = new Uint8Array(
      await (await fetch(c.ir)).arrayBuffer(),
    )
  for (let path of [
    ...['internal', 'nosimd_internal'].flatMap((s) =>
      ['js', 'wasm'].map((ext) => 'wasm/vision_wasm_' + s + '.' + ext),
    ),
  ]) {
    let r = await fetch('/' + path)
    if (r.ok && !r.headers.get('content-type')?.includes('html'))
      files[path] = new Uint8Array(await r.arrayBuffer())
  }
  if (import.meta.env.DEV) {
    let model = await fetch('/hand.task')
    if (model.ok && !model.headers.get('content-type')?.includes('html'))
      files['hand.task'] = new Uint8Array(await model.arrayBuffer())
  }
  if (!files['hand.task']) {
    const bytes = await cachedHandModel()
    if (bytes) files['hand.task'] = new Uint8Array(bytes)
  }
  download('nenhum.zip', zipSync(files, { level: 1 }))
  return !!files['hand.task']
}
export async function vector(c, field, pdf) {
  let { PDFDocument } = await import('pdf-lib'),
    doc = await PDFDocument.create()
  let round = (f) => ['sphere', 'cylinder'].includes(f.shape),
    width = (f) => (round(f) ? 2 * f.r : f.w),
    depth = (f) => (round(f) ? 2 * f.r : f.d)
  let w = field ? width(field) + 0.1 : c.width + 2,
    h = field ? depth(field) + 0.1 : c.length + 2,
    k = 1000 / c.scale,
    pt = (k * 72) / 25.4
  let page = doc.addPage([w * pt, h * pt]),
    stroke = 0.003 * c.ink
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w * k +
    'mm" height="' +
    h * k +
    'mm" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" fill="none" stroke="black" stroke-width="' +
    stroke +
    '">'
  function line(x, y, a, b) {
    page.drawLine({
      start: { x: x * pt, y: (h - y) * pt },
      end: { x: a * pt, y: (h - b) * pt },
      thickness: pt * stroke,
    })
    svg += '<path d="M' + x + ' ' + y + 'L' + a + ' ' + b + '"/>'
  }
  function rect(x, y, a, b) {
    line(x, y, x + a, y)
    line(x + a, y, x + a, y + b)
    line(x + a, y + b, x, y + b)
    line(x, y + b, x, y)
  }
  function label(x, y, t, size = 0.16) {
    page.drawText(t, { size: size * pt, x: x * pt, y: (h - y) * pt })
    svg +=
      '<text fill="black" stroke="none" font-family="Helvetica" font-size="' +
      size +
      '" x="' +
      x +
      '" y="' +
      y +
      '">' +
      t +
      '</text>'
  }
  for (let f of field ? [field] : c.fields) {
    let x = w / 2 + (field ? 0 : f.x),
      y = h / 2 + (field ? 0 : f.z),
      a = width(f),
      b = depth(f)
    if (!field && f.surface !== 'floor') {
      label(x - 0.25, y + 0.22, 'H' + f.n + ' @' + f.y, 0.12)
      continue
    }
    for (let i = 0; i < c.rings; i++) {
      let s = 1 - (i * 19) / 370
      if (round(f)) {
        let r = f.r * s
        page.drawCircle({
          x: x * pt,
          y: (h - y) * pt,
          size: r * pt,
          borderWidth: pt * stroke,
        })
        svg += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>'
      } else rect(x - (a * s) / 2, y - (b * s) / 2, a * s, b * s)
    }
    if (round(f))
      for (let i = 0; i < 120; i++) {
        let angle = (i * Math.PI) / 60,
          u = Math.sin(angle) * f.r,
          v = Math.cos(angle) * f.r,
          s = i % 10 ? 0.98 : 0.91
        line(x + u, y + v, x + s * u, y + s * v)
      }
    label(x - 0.13 * a, y, 'H' + String(f.n).padStart(2, '0'), a * 0.105)
    label(x - 0.08 * a, y + a * 0.073, f.n * c.f0 + ' Hz', a * 0.043)
  }
  if (!field) {
    rect(1, 1, c.width, c.length)
    label(
      0.5,
      0.55,
      'SALA    ' +
        c.width +
        ' x ' +
        c.length +
        ' x ' +
        c.height +
        ' m    1:' +
        c.scale,
      0.24,
    )
    line(w / 2 - c.width * 0.34, 1.06, w / 2 + c.width * 0.34, 1.06)
    label(w / 2 - 0.4, 1.32, 'TELA')
    let n = 0
    for (let s of [-1, 1])
      for (let t of [-1, 1]) {
        let x = w / 2 + s * c.width * 0.4,
          y = h / 2 + t * c.length * 0.41
        rect(x - 0.22, y - 0.2, 0.44, 0.4)
        label(x - 0.13, y + 0.05, 'S' + ++n)
      }
    for (let [i, m] of c.cameras.entries()) {
      let x = w / 2 + m.mountX,
        y = h / 2 + m.mountZ
      label(x, y, 'CAM ' + i + ' @' + m.mountY)
      let u = x,
        v = y
      for (let j = 0; j <= 30; j++) {
        let a = ((m.heading + (j / 30 - 0.5) * m.fov) * Math.PI) / 180,
          b = x + Math.sin(a) * m.range,
          d = y - Math.cos(a) * m.range
        line(u, v, b, d)
        u = b
        v = d
      }
      line(u, v, x, y)
    }
  }
  download(
    (field ? field.id : 'planta') + (pdf ? '.pdf' : '.svg'),
    pdf ? await doc.save() : svg + '</svg>',
    pdf ? 'application/pdf' : 'image/svg+xml',
  )
}
