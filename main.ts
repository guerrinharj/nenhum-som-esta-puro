/// <reference types="vite/client" />
import './style.css'
import { applyHands, cacheHandModel } from './hands'
import { handURL } from './hand-url.mjs'
import {
  defaults,
  person,
  sum,
  evolve,
  pure,
  draw,
  note,
  clamp,
  seq,
} from './core'
import { storage, download, validate, archive, vector } from './project'
import { Engine } from './audio'
import * as providers from './tracking'
const $ = (s) => document.querySelector(s),
  bus = new BroadcastChannel('nenhum-spectrum')
if (location.search === '?projection') {
  document.body.innerHTML = '<canvas class="art"></canvas>'
  let canvas = $('canvas'),
    data
  function paint() {
    canvas.width = innerWidth * devicePixelRatio
    canvas.height = innerHeight * devicePixelRatio
    if (data) draw(canvas, data)
  }
  bus.onmessage = (e) => {
    if (e.data.a) {
      data = e.data
      paint()
    }
  }
  window.onresize = paint
  canvas.onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : canvas.requestFullscreen()
  paint()
  bus.postMessage('ready')
} else init().catch(error)
let notice
function error(e) {
  $('#notice').textContent = e.message || String(e)
  $('#notice').hidden = false
  clearTimeout(notice)
  notice = setTimeout(() => ($('#notice').hidden = true), 5500)
}
async function init() {
  let c = defaults()
  try {
    let saved = await storage()
    if (saved) Object.assign(c, validate(saved))
  } catch (e) {
    error(e)
  }
  let timer
  function save() {
    clearTimeout(timer)
    timer = setTimeout(() => storage(c).catch(error), 230)
  }
  let engine = new Engine(),
    people = [person()],
    id = 1,
    p = people[0],
    paused = false,
    live = false,
    tab = '',
    chosen = 2,
    preset = '',
    frames = [],
    camIndex = 0
  let provider,
    virtual = new providers.VirtualTrackingProvider(),
    fusion = new providers.Fusion(c),
    a = pure(),
    detail = {},
    poses = [],
    keys = new Set(),
    last = '',
    fps = 0,
    cost = 0,
    devices = []
  const { room } = await import('./room')
  let scene = room(
    $('#scene'),
    c,
    (target, key) => {
      if (live) return
      if (key) {
        p = people.find((v) => v.id === key)
        panel('Corpo')
      } else if (p && !paused) {
        p.mode = 'Manual'
        p.target = target
        sync()
      }
    },
    () => {
      if (tab === 'Corpo') panel(tab)
    },
  )
  const action = (id, fn) =>
    ($('#' + id).onclick = async () => {
      try {
        await fn()
      } catch (e) {
        error(e)
      }
    })
  let cameraEnabled = false,
    tracked = [],
    frozen = []
  async function connect() {
    provider?.stop()
    provider = null
    fusion = new providers.Fusion(c)
    tracked = []
    const source = live ? c.source : 'Webcam'
    if (source === 'Webcam' && !cameraEnabled) return
    provider = new providers[source + 'TrackingProvider']()
    const session = fusion,
      current = provider
    try {
      await current.start(
        (frame) => {
          const people = frame.people.flatMap(({ id, joints }) =>
            ['leftHand', 'rightHand']
              .filter((k) => joints[k])
              .map((k) => ({
                id: id == null ? undefined : id + '-' + k,
                joints: { [k]: joints[k] },
              })),
          )
          session.push({ ...frame, people })
        },
        c,
        frames,
      )
    } catch (e) {
      current.stop()
      current.status = e.message
      if (current === provider && live) throw e
    }
  }
  let lock
  async function wake() {
    if (live && !document.hidden && (!lock || lock.released))
      try {
        lock = await navigator.wakeLock?.request('screen')
      } catch {}
  }
  function mode(v) {
    live = v
    preset = ''
    keys.clear()
    panel('')
    sync()
    if (live) {
      wake()
      camera('Galeria')
    } else {
      lock?.release()
      camera('Pessoa')
    }
    connect().catch(error)
  }
  action('hands', async () => {
    if (live && c.source !== 'Webcam') {
      panel('Tracking')
      return
    }
    cameraEnabled =
      !cameraEnabled ||
      !!provider?.closed ||
      (!provider?.stream?.active && !!provider?.status?.startsWith('Câmera'))
    await connect()
  })
  action('simulation', () => mode(false))
  action('installation', () => mode(true))
  const menu = $('#menu')
  document.addEventListener('click', (e) => {
    if (
      !menu.contains(e.target) ||
      (e.target as Element).closest('#menu button')
    )
      menu.open = false
  })
  for (const key of [
    'Space',
    'Harmonics',
    'Tracking',
    'Acoustics',
    'Audio routing',
    'Settings',
  ]) {
    const button = document.createElement('button')
    button.textContent = key
    button.onclick = () => panel(key)
    $('#tools').append(button)
  }
  action('projection', () =>
    window.open('?projection', 'nenhum-art', 'popup,width=1100,height=650'),
  )
  async function startAudio() {
    if (!engine.ctx) {
      c.volume = Math.min(0.065, c.volume)
      if (c.quad) engine.solo = 0
    }
    await engine.start(c)
    engine.ctx.onstatechange = sync
    sync()
  }
  action('start', async () => {
    if (engine.ctx?.state === 'running') engine.panic()
    else await startAudio()
    if (tab === 'Audio routing') panel(tab)
    sync()
  })
  action('panic', () => {
    engine.panic()
    sync()
  })
  action('expand', () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen(),
  )
  action('hide', () => {
    $('footer').hidden = !$('footer').hidden
    const hidden = $('footer').hidden
    $('#hide').textContent = hidden ? '⌃' : '⌄'
    $('#hide').title = hidden ? 'Expandir monitor' : 'Recolher monitor'
    $('#hide').setAttribute('aria-expanded', String(!hidden))
  })
  action('marks', () => {
    c.marks = !c.marks
    save()
    sync()
  })
  action('body', () => panel(tab === 'Corpo' ? '' : 'Corpo'))
  action('add', () => add())
  function add() {
    const visitor = person(++id, ((id % 3) - 1) * 1.3, 1.45)
    visitor.mode = 'Auto walk'
    people.push(visitor)
    if (!p) p = visitor
    if (tab === 'Corpo') panel(tab)
    else sync()
  }
  action('auto', () => {
    if (!p) return add()
    p.mode = p.mode === 'Auto walk' ? 'Manual' : 'Auto walk'
    p.target = null
    sync()
    if (tab === 'Corpo') panel(tab)
  })
  action('pause', () => {
    paused = !paused
    sync()
  })
  function camera(v) {
    $('#view').value = v
    scene.camera(v)
    sync()
  }
  $('#view').onchange = (e) => {
    camera(e.target.value)
    e.target.blur()
  }
  $('#volume').oninput = (e) => {
    c.volume = +e.target.value
    save()
    sync()
  }
  function sync() {
    $('#simulation').classList.toggle('active', !live)
    $('#installation').classList.toggle('active', live)
    $('#handsHint').hidden =
      $('#view').value !== 'Pessoa' || p?.mode !== 'Manual' || paused
    $('#sim').hidden = live
    $('#live').hidden = !live
    $('#mode').textContent = live ? '02　/　Installation' : '01　/　Simulation'
    $('#start').textContent =
      engine.ctx?.state === 'running'
        ? engine.mute
          ? '▶　Retomar áudio'
          : 'Ⅱ　Silenciar'
        : '▶　Iniciar áudio'
    $('#panic').classList.toggle('on', engine.mute)
    $('#panic').textContent = engine.mute ? '↺　Retomar' : '■　Panic'
    $('#marks').textContent = (c.marks ? '◎' : '○') + '　Campos'
    $('#auto').classList.toggle('on', p?.mode === 'Auto walk')
    $('#pause').textContent = paused ? '▶' : 'Ⅱ'
    $('#volume').value = c.volume
    $('#db').textContent = db(c.volume) + ' dB'
    $('#frequency').textContent = c.f0 + ' Hz'
    $('#pitch').textContent = note(c.f0) + '　/　H01'
    $('#preset').textContent = preset
  }
  function db(v) {
    return v > 1e-6 ? (20 * Math.log10(v)).toFixed(1) : '−∞'
  }
  let bars = seq(32, (i) => {
    let el = document.createElement('button')
    el.textContent = String(i + 1).padStart(2, '0')
    el.onclick = () => {
      chosen = i + 1
      panel('Harmonics')
    }
    $('#bars').append(el)
    return el
  })
  function panel(name) {
    tab = name
    sync()
    $('aside').hidden = !name
    if (!name) return
    let root = $('#content')
    root.replaceChildren()
    function el(tag, t = '', parent = root) {
      let x = document.createElement(tag)
      x.textContent = t
      parent.append(x)
      return x
    }
    function btn(t, fn, on = false, parent = root) {
      let b = el('button', t, parent)
      b.classList.toggle('on', on)
      b.onclick = async () => {
        try {
          await fn()
        } catch (e) {
          error(e)
        }
      }
      return b
    }
    let title = el('h2', name)
    btn('×', () => panel(''), false, title)
    function control(
      obj,
      key,
      text,
      min = 0,
      max = 1,
      step = 0.01,
      cb = () => {},
      opts = null,
      range = false,
    ) {
      let lab = el('label', text),
        v = obj[key],
        x = el(opts ? 'select' : 'input', '', lab)
      if (opts) for (let o of opts) el('option', String(o), x)
      else if (typeof v === 'boolean') {
        x.type = 'checkbox'
        x.checked = v
      } else if (typeof v === 'number') {
        x.type = range ? 'range' : 'number'
        x.min = min
        x.max = max
        x.step = step
      }
      x.value = v
      x[range ? 'oninput' : 'onchange'] = () => {
        if (typeof v === 'number' && !opts && !range && !x.value) {
          x.value = obj[key]
          return
        }
        obj[key] =
          typeof v === 'boolean'
            ? x.checked
            : typeof v === 'number'
              ? clamp(+x.value, min, max)
              : x.value
        if (step === 1 && typeof v === 'number') obj[key] = Math.round(obj[key])
        x.value = obj[key]
        if (opts) x.blur()
        save()
        sync()
        cb()
      }
      return x
    }
    const select = (o, k, t, list, cb = () => {}) =>
      control(o, k, t, -Infinity, Infinity, 1, cb, list)
    const num = (o, k, t, min, max, step = 0.01, cb = () => {}) =>
      control(o, k, t, min, max, step, cb)
    const slider = (o, k, t, min, max, cb = () => {}) =>
      control(o, k, t, min, max, 0.01, cb, null, true)
    const sub = (t) => el('h3', t),
      row = () => {
        let r = el('div')
        r.className = 'row'
        return (t, fn, on = false) => btn(t, fn, on, r)
      }
    function file(t, accept, fn) {
      btn(t, () => {
        let input = document.createElement('input')
        input.type = 'file'
        input.accept = accept
        input.onchange = async () => {
          try {
            if (input.files[0]) await fn(input.files[0])
          } catch (e) {
            error(e)
          }
        }
        input.click()
      })
    }
    function diag() {
      el('pre').id = 'diag'
    }
    if (name === 'Corpo') {
      let r = row()
      for (let v of people)
        r(
          'V' + v.id,
          () => {
            p = v
            panel(name)
          },
          p === v,
        )
      r('+', add)
      if (!p) return
      r('Remover', () => {
        people = people.filter((v) => v !== p)
        p = people[0]
        panel(name)
      })
      sub('Visitante ' + p.id)
      el(
        'p',
        'Em primeira pessoa, arraste na metade esquerda ou direita da sala. Use a roda para ajustar a extensão. Nas outras vistas, arraste os pontos das mãos.',
      )
      select(
        p,
        'mode',
        'Movimento',
        ['Manual', 'Imóvel', 'Auto walk', 'Gestos'],
        () => {
          p.target = null
        },
      )
      num(p, 'x', 'X (m)', -c.width / 2, c.width / 2)
      num(p, 'z', 'Z (m)', -c.length / 2, c.length / 2)
      slider(p, 'yaw', 'Rotação', -3.14, 3.14)
      slider(p, 'bend', 'Agachar', 0, 0.46)
      for (let [side, t] of [
        ['left', 'Esquerda'],
        ['right', 'Direita'],
      ]) {
        sub('Mão ' + t)
        slider(p[side], 0, 'Lateral', -0.93, 0.93)
        slider(p[side], 1, 'Elevação', 0.65, 2.2)
        slider(p[side], 2, 'Extensão', -0.45, 0.91)
      }
      let actions = row()
      for (let [text, h] of [
        ['Erguer braços', 2.16],
        ['Relaxar', 0.85],
      ] as const)
        actions(text, () => {
          p.left = [-0.3, h, 0.08]
          p.right = [0.3, h, 0.08]
          panel(name)
        })
    } else if (name === 'Space') {
      sub('Sala em metros')
      for (let [k, t, min] of [
        ['width', 'Largura', 5],
        ['length', 'Comprimento', 5],
        ['height', 'Altura', 2.5],
      ]) {
        let old = c[k]
        num(c, k, t, min, 40, 0.1, () => {
          let axis = { width: 'x', length: 'z', height: 'y' }[k]
          for (let f of c.fields) {
            f[axis] *= c[k] / old
            if (k === 'height' && f.surface === 'ceiling')
              f.h = Math.max(0.2, c.height - 1.56)
          }
          old = c[k]
          scene.rebuild()
        })
      }
      control(c, 'marks', 'Demarcações')
      control(c, 'volumes', 'Volumes 3D')
      num(c, 'rings', 'Anéis', 1, 8, 1, scene.rebuild)
      num(c, 'ink', 'Traço relativo', 0.25, 5, 0.25, scene.rebuild)
      sub('Produção vetorial')
      num(c, 'scale', 'Escala 1 /', 1, 500, 1)
      let r = row()
      for (let pdf of [false, true])
        r('Planta ' + (pdf ? 'PDF' : 'SVG'), () => vector(c, null, pdf))
      el(
        'p',
        'Selecione um componente em Harmonics para exportar a demarcação individual.',
      )
    } else if (name === 'Harmonics') {
      let r = row()
      for (let k of [...Object.keys(c.presets), 'Corporal'])
        r(
          k,
          () => {
            preset = k === 'Corporal' ? '' : k
            panel(name)
          },
          k === (preset || 'Corporal'),
        )
      sub('Banco compartilhado')
      num(c, 'f0', 'Fundamental Hz', 20, 500, 0.1, scene.rebuild)
      num(c, 'limit', 'Limite acumulado', 1, 120)
      let state = { n: chosen }
      select(
        state,
        'n',
        'Harmônico',
        seq(32, (i) => i + 1),
        () => {
          chosen = state.n
          panel(name)
        },
      )
      diag()
      let table = el('details')
      el('summary', 'Monitor • 32 componentes', table)
      el('pre', '', table).id = 'harmonics'
      if (chosen === 1) return
      let f = c.fields[chosen - 2]
      sub(f.id + ' • Campo')
      control(f, 'enabled', 'Ativo')
      control(f, 'visible', 'Visível')
      select(
        f,
        'surface',
        'Superfície',
        ['floor', 'left', 'right', 'front', 'back', 'ceiling'],
        scene.rebuild,
      )
      select(
        f,
        'shape',
        'Volume',
        ['sphere', 'cylinder', 'box', 'plane'],
        scene.rebuild,
      )
      select(f, 'joint', 'Articulações', [
        'feet',
        'arms',
        'hands',
        'leftHand',
        'rightHand',
        'knees',
        'shoulders',
        'hip',
        'body',
        'head',
      ])
      for (let [k, t] of Object.entries({
        x: 'X',
        y: 'Y',
        z: 'Z',
        r: 'Raio',
        w: 'Largura',
        d: 'Comprimento',
        h: 'Profundidade',
      }))
        num(
          f,
          k,
          t + ' (m)',
          'xyz'.includes(k) ? -40 : 0.05,
          40,
          0.01,
          scene.rebuild,
        )
      num(f, 'max', 'Intensidade', 0, 12)
      num(f, 'curve', 'Expoente', 0.1, 6)
      for (let k of ['smooth', 'attack', 'release'])
        num(f, k, k + ' (s)', 0.01, 10)
      let exportRow = row()
      for (let pdf of [false, true])
        exportRow(pdf ? 'PDF' : 'SVG', () => vector(c, f, pdf))
    } else if (name === 'Tracking') {
      select(c, 'source', 'Fonte', [
        'Webcam',
        'WebSocket',
        'DepthCamera',
        'Mock',
        'Recorded',
      ])
      control(c, 'url', 'Bridge local')
      control(c, 'bones', 'Articulações')
      control(c, 'mirror', 'Espelhar webcam')
      file('Abrir replay JSON', '.json', async (f) => {
        frames = JSON.parse(await f.text())
        c.source = 'Recorded'
        panel(name)
      })
      btn('Aplicar e conectar', () => {
        cameraEnabled = true
        mode(true)
      })
      sub('Somente mãos')
      file('Importar modelo de mãos', '.task', async (file) => {
        await cacheHandModel(await file.arrayBuffer())
        cameraEnabled = true
        if (live) c.source = 'Webcam'
        await connect()
        panel(name)
      })
      const link = el('a', 'Baixar Hand Landmarker')
      link.href = handURL
      link.target = '_blank'
      link.rel = 'noreferrer'

      diag()
      sub('Calibração')
      let r = row()
      c.cameras.forEach((m, i) =>
        r(
          'CAM ' + m.id,
          () => {
            camIndex = i
            panel(name)
          },
          i === camIndex,
        ),
      )
      r('+', () => {
        camIndex = c.cameras.length
        c.cameras.push({ ...defaults().cameras[0], id: String(camIndex) })
        save()
        panel(name)
      })
      let m = c.cameras[camIndex]
      for (let k of ['x', 'y', 'z']) num(m, k, k + ' (m)', -50, 50)
      num(m, 'yaw', 'Rotação °', -360, 360)
      num(m, 'gain', 'Escala', 0.01, 100)
      sub('Câmera na planta')
      for (let k of ['X', 'Y', 'Z']) num(m, 'mount' + k, k + ' (m)', -40, 40)
      num(m, 'heading', 'Direção °', -360, 360)
      num(m, 'range', 'Alcance m', 0.1, 50)
      num(m, 'fov', 'Abertura °', 1, 175)
      el(
        'p',
        'Webcam monocular • profundidade aproximada. Nenhuma imagem é salva.',
      )
    } else if (name === 'Acoustics') {
      control(c, 'bypass', 'Bypass')
      slider(c, 'wet', 'Wet / dry', 0, 1)
      el(
        'p',
        c.ir
          ? 'WAV importado • substitui a síntese da sala'
          : 'IR sintética • aproximação acústica',
      )
      if (!c.ir)
        for (let [k, t, min, max] of [
          ['rt', 'RT60 s', 0.2, 10],
          ['pre', 'Pré-delay ms', 0, 200],
          ['damping', 'Damping', 0, 0.99],
          ['early', 'Reflexões', 0, 1],
        ])
          num(c, k, t, min, max, 0.01, () => engine.acoustics(c))
      file('Importar WAV', '.wav', async (f) => {
        let old = c.ir
        try {
          let reader = new FileReader()
          let result = await new Promise<string>((ok, no) => {
            reader.onload = () => ok(String(reader.result))
            reader.onerror = no
            reader.readAsDataURL(f)
          })
          c.ir = 'data:audio/wav;base64,' + result.split(',')[1]
          let check = await new OfflineAudioContext(
            1,
            1,
            44100,
          ).decodeAudioData(await f.arrayBuffer())
          if (![1, 2, 4].includes(check.numberOfChannels))
            throw Error('WAV precisa de 1, 2 ou 4 canais')
          await engine.acoustics(c)
          save()
          panel(name)
        } catch (e) {
          c.ir = old
          throw e
        }
      })
      btn('IR sintética', () => {
        c.ir = ''
        engine.acoustics(c)
        save()
        panel(name)
      })
    } else if (name === 'Audio routing') {
      num(c, 'ceiling', 'Limiter • pico', 0.05, 0.9)
      diag()
      btn('Listar dispositivos', async () => {
        devices = (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === 'audiooutput',
        )
        panel(name)
      })
      for (let d of devices)
        btn(d.label || 'Padrão', async () => {
          if (!engine.ctx?.setSinkId)
            throw Error('Selecione a interface no sistema e inicie o áudio')
          await engine.ctx.setSinkId(d.deviceId)
          engine.route(c)
          panel(name)
        })
      control(c, 'quad', '4 canais discretos', 0, 1, 1, () => {
        if (!(engine.ctx?.destination.maxChannelCount >= 4)) {
          c.quad = false
          error('Inicie o áudio com interface de 4 canais')
        }
        engine.solo = 0
        engine.route(c)
        panel(name)
      })
      c.outputs.slice(0, c.quad ? 4 : 2).forEach((o, i) => {
        sub('Saída ' + (i + 1))
        let old = o.channel
        if (c.quad)
          select(o, 'channel', 'Canal', [1, 2, 3, 4], () => {
            let other = c.outputs.find(
              (v) => v !== o && v.channel === o.channel,
            )
            if (other) other.channel = old
            engine.route(c)
            panel(name)
          })
        slider(o, 'level', 'Ganho', 0, 1)
        num(o, 'ms', 'Compensação ms', 0, 200)
        btn(
          'Isolar saída ' + (i + 1),
          () => {
            engine.solo = engine.solo === i + 1 ? 0 : i + 1
            panel(name)
          },
          engine.solo === i + 1,
        )
      })
    } else {
      sub('Projeção')
      num(c, 'line', 'Espessura px', 0.3, 12)
      slider(c, 'span', 'Largura', 0.1, 1)
      sub('Projeto local')
      if (import.meta.env.DEV)
        el(
          'p',
          'O ZIP inclui o aplicativo executável apenas no build de produção.',
        )
      btn('Salvar', async () => {
        await storage(c)
        error('Salvo no navegador')
      })
      btn('JSON', () =>
        download('nenhum.json', JSON.stringify(c), 'application/json'),
      )
      btn('Pacote ZIP', async () => {
        if (!(await archive(c))) error('Pacote sem modelo de webcam')
      })
      file('Importar projeto', '.json,.zip', async (f) => {
        let txt = f.name.endsWith('.zip')
          ? new TextDecoder().decode(
              (await import('fflate')).unzipSync(
                new Uint8Array(await f.arrayBuffer()),
                { filter: (x) => x.name === 'project.json' },
              )['project.json'],
            )
          : await f.text()
        let obj = validate(JSON.parse(txt))
        clearTimeout(timer)
        await storage(obj)
        location.reload()
      })
      sub('Diagnóstico')
      diag()
    }
  }
  function move(dt, time) {
    if (paused || live) return
    for (let v of people) {
      let dx = 0,
        dz = 0
      if (v === p && v.mode === 'Manual') {
        let held = (a, b) => +(keys.has(a) || keys.has(b))
        v.yaw += dt * 1.8 * (held('q', 'q') - held('e', 'e'))
        dx = held('d', 'arrowright') - held('a', 'arrowleft')
        dz = held('s', 'arrowdown') - held('w', 'arrowup')
        if (dx || dz) v.target = null
        if ($('#view').value === 'Pessoa')
          [dx, dz] = [
            dx * Math.cos(v.yaw) + dz * Math.sin(v.yaw),
            dz * Math.cos(v.yaw) - dx * Math.sin(v.yaw),
          ]
      }
      if (v.mode === 'Auto walk' && !v.target)
        v.target = [
          (Math.random() - 0.5) * c.width * 0.96,
          (Math.random() - 0.5) * c.length * 0.96,
        ]
      if (v.mode === 'Gestos' || v.mode === 'Auto walk') {
        v.left[1] = 1.47 + 0.68 * Math.sin(time + v.id)
        v.right[1] = 1.47 + 0.68 * Math.cos(time * 0.77 + v.id)
      }
      if (v.target && ['Auto walk', 'Manual'].includes(v.mode)) {
        dx = v.target[0] - v.x
        dz = v.target[1] - v.z
        if (Math.hypot(dx, dz) < 0.06) {
          v.target = null
          dx = dz = 0
        } else v.yaw = Math.atan2(-dx, -dz)
      }
      let speed = (Math.min(dt, 0.08) * 1.95) / (Math.hypot(dx, dz) || 1)
      v.step = dx || dz ? 0.24 * Math.sin(time * 9) : 0
      v.x = clamp(v.x + dx * speed, 0.18 - c.width / 2, c.width / 2 - 0.18)
      v.z = clamp(v.z + dz * speed, 0.18 - c.length / 2, c.length / 2 - 0.18)
    }
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      menu.open = false
      panel('')
    }
    if (!['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
      keys.add(e.key.toLowerCase())
      if (e.key.startsWith('Arrow')) e.preventDefault()
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  window.onblur = () => keys.clear()
  document.onvisibilitychange = () => {
    if (!document.hidden) {
      wake()
      engine.ctx?.resume().catch(error)
    }
  }
  bus.onmessage = (e) => {
    if (e.data === 'ready') bus.postMessage({ a, line: c.line, span: c.span })
  }
  navigator.mediaDevices?.addEventListener('devicechange', () => {
    if (engine.ctx) {
      engine.route(c)
      sync()
    }
  })
  let lastRender = 0
  let previous = performance.now(),
    count = 0,
    since = previous,
    elapsed = 0
  function tick() {
    let now = performance.now(),
      dt = Math.min(0.2, (now - previous) / 1000)
    previous = now
    move(dt, now / 1000)
    tracked = fusion.read()
    if (live) poses = tracked
    else {
      if (!paused) frozen = tracked
      poses = virtual.read(
        people.map((v) =>
          v === p && v.mode === 'Manual' ? applyHands(v, frozen, c) : v,
        ),
      )
    }
    let result = sum(c, poses, live)
    detail = result.detail
    let target = result.values
    if (preset)
      target = pure().map((x, i) => (c.presets[preset].includes(i + 1) ? 8 : x))
    evolve(a, target, c, dt)
    engine.update(c, a, live ? null : p)
    let signature = a.join(',') + '|' + c.line + '|' + c.span
    if (signature !== last) {
      last = signature
      let data = { a, line: c.line, span: c.span }
      scene.project(data)
      bus.postMessage(data)
    }
    elapsed += performance.now() - now
  }
  function render(now) {
    if (live && now - lastRender < 32) {
      requestAnimationFrame(render)
      return
    }
    lastRender = now
    scene.render(
      poses,
      a,
      live ? null : p,
      tab === 'Harmonics' ? chosen : 0,
      (tab === 'Corpo' || $('#view').value === 'Pessoa') &&
        !paused &&
        p?.mode === 'Manual',
    )
    count++
    if (now - since >= 1000) {
      fps = Math.round((count * 1000) / (now - since))
      cost = Math.round((elapsed * 100) / (now - since))
      since = now
      elapsed = count = 0
    }
    requestAnimationFrame(render)
  }
  function monitor() {
    let n = a.slice(1).filter((x) => x > 0.001).length
    $('#stats').textContent =
      poses.length +
      (live
        ? poses.length === 1
          ? ' mão'
          : ' mãos'
        : poses.length === 1
          ? ' visitante'
          : ' visitantes') +
      '　/　' +
      n +
      ' ativos　/　' +
      fps +
      ' FPS'
    const status = provider?.status || 'Câmera desligada'
    $('#hands').hidden = live && c.source !== 'Webcam'
    $('#hands').textContent = provider?.closed
      ? status + ' • tentar novamente'
      : status
    $('#hands').title = status + ' • clique para ligar ou desligar'
    $('#live').textContent = c.source === 'Webcam' ? '' : status
    let m = engine.meter
    $('#meter').style.setProperty(
      '--pk',
      clamp((60 + Number(db(m.peak))) / 60) * 100 + '%',
    )
    $('#reading').textContent =
      'PK ' +
      db(m.peak) +
      '　RMS ' +
      db(m.rms) +
      (m.clip ? ' CLIP' : m.limiting ? ' LIM' : ' dB')
    bars.forEach((b, i) => {
      b.style.setProperty(
        '--v',
        Math.min(100, 3 + Math.log2(1 + a[i]) * 31) + '%',
      )
      b.title =
        'H' +
        (i + 1) +
        ' · ' +
        (i + 1) * c.f0 +
        ' Hz · ' +
        note((i + 1) * c.f0) +
        ' · ' +
        a[i].toFixed(3)
      b.classList.toggle('active', tab === 'Harmonics' && chosen === i + 1)
    })
    if ($('#harmonics')?.parentElement.open)
      $('#harmonics').textContent = bars.map((b) => b.title).join('\n')
    let diag = $('#diag')
    if (!diag) return
    let audio = engine.ctx
    diag.textContent =
      tab === 'Harmonics'
        ? bars[chosen - 1].title +
          '\n' +
          Object.entries(detail)
            .map(([id, v]) => 'V' + id + '　+' + v[chosen - 1].toFixed(3))
            .join('\n')
        : [
            fps +
              ' FPS • cálculo ' +
              cost +
              '% • ' +
              poses.length +
              (live ? ' mãos' : ' corpos'),
            provider?.status || 'Virtual',
            live
              ? 'Latência ' +
                fusion.latency +
                ' ms • idade ' +
                (fusion.last ? Date.now() - fusion.last : 0) +
                ' ms'
              : '',
            (audio?.state || 'Áudio desligado') +
              ' • ' +
              (audio?.sampleRate || 0) +
              ' Hz',
            (audio?.destination.channelCount || 0) +
              ' canais / máx. ' +
              (audio?.destination.maxChannelCount || 0) +
              ' • solo ' +
              (engine.solo || '—'),
            $('#reading').textContent,
            ...poses.map(
              (o) =>
                'V' +
                o.id +
                ' • confiança ' +
                Math.round(
                  100 *
                    (o.joints.hip ??
                      o.joints.leftHand ??
                      o.joints.rightHand)[3],
                ) +
                '%',
            ),
          ]
            .filter(Boolean)
            .join('\n')
  }
  sync()
  function unlockAudio(event: Event) {
    if (event.target === $('#start') || engine.ctx?.state !== 'suspended') return
    engine.ctx.resume().catch(error)
  }
  window.addEventListener('click', unlockAudio)
  window.addEventListener('keydown', unlockAudio)
  startAudio().catch(error).finally(() => {
    window.removeEventListener('click', unlockAudio)
    window.removeEventListener('keydown', unlockAudio)
  })
  connect().catch(error)
  window.addEventListener('pagehide', () => provider?.stop())
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) connect().catch(error)
  })
  tick()
  monitor()
  setInterval(tick, 25)
  setInterval(monitor, 150)
  requestAnimationFrame(render)
}
