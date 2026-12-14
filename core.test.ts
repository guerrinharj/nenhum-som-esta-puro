import { it, expect, vi } from 'vitest'
import {
  defaults,
  pose,
  person,
  sum,
  normalize,
  hz,
  evolve,
  wave,
  pure,
  response,
  note,
} from './core'
import { Fusion, WebSocketTrackingProvider } from './tracking'
import { storage, validate } from './project'
import { Engine } from './audio'
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
it('H1 a H32 sem temperamento', () => {
  for (let n = 1; n <= 32; n++) expect(hz(n)).toBe(110 * n)
  expect(note(550)).toBe('C#5 -14¢')
})
it('soma três corpos e respeita o limite', () => {
  let c = defaults(),
    p = pose(person(1, c.fields[0].x, c.fields[0].z)),
    group = [p, { ...p, id: 2 }, { ...p, id: 3 }]
  let one = sum(c, [p]).values[1]
  expect(one).toBeGreaterThan(8)
  expect(sum(c, group).values[1]).toBeCloseTo(one * 3)
  c.fields[0].max = 12
  expect(sum(c, group).values[1]).toBe(48)
})
it('parede, mãos independentes, confiança e teto', () => {
  let c = defaults(),
    p = pose(person(1, -3.6, 0))
  p.joints.leftHand = [-4, 1.45, 0, 1]
  p.joints.rightHand = [-4, 1.45, 0, 0.5]
  c.fields[8].joint = 'hands'
  expect(sum(c, [p]).values[9]).toBe(12)
  p.joints.leftHand = [-3, 2.1, -3, 1]
  let v = sum(c, [p]).values
  expect(v[9]).toBe(4)
  expect(v[16]).toBeGreaterThan(0)
})
it('limites das formas', () => {
  let f = defaults().fields[0]
  for (let shape of ['plane', 'box', 'cylinder', 'sphere']) {
    f.shape = shape
    expect(response(f, [f.x, 0, f.z, 1])).toBe(8)
    expect(response(f, [f.x + 3, 0, f.z, 1])).toBe(0)
  }
})
it('normaliza energia sem alterar proporções', () => {
  let a = normalize([1, 8, 48])
  expect(Math.hypot(...a)).toBeCloseTo(0.7)
  expect(a[2] / a[0]).toBeCloseTo(48)
})
it('retorna à senoide e estabiliza exatamente', () => {
  let a = pure(),
    c = defaults()
  a[1] = 48
  for (let i = 0; i < 300; i++) evolve(a, pure(), c, 0.025)
  expect(a).toEqual(pure())
})
it('projeção invariável sob volume, reverb e tempo', () => {
  let c = defaults(),
    p = pose(person(1, c.fields[0].x, c.fields[0].z)),
    before = wave(sum(c, [p]).values)
  c.volume = 0
  c.wet = 1
  c.rt = 9
  expect(wave(sum(c, [p]).values)).toEqual(before)
  expect(Math.max(...before)).toBeCloseTo(1)
})
it('limiter real processa sobrecarga sem clip digital', () => {
  let Guard
  vm.runInNewContext(readFileSync('public/guard.js', 'utf8'), {
    sampleRate: 48000,
    AudioWorkletProcessor: class {
      port = { postMessage() {} }
    },
    registerProcessor: (n, K) => (Guard = K),
  })
  let g = new Guard(),
    out = new Float32Array(128)
  for (let i = 0; i < 300; i++) {
    g.process([[Float32Array.from(out, (_, j) => 12 * Math.sin(j))]], [[out]])
    expect(out.every((x) => Math.abs(x) <= 0.65001)).toBe(true)
  }
})
it('osciladores iniciam juntos uma vez e panic silencia o master', async () => {
  let starts = []
  function node() {
    let param = () => ({
      setTargetAtTime(v) {
        this.value = v
      },
    })
    return {
      connect: (n) => n,
      disconnect() {},
      gain: param(),
      frequency: param(),
      delayTime: param(),
      port: { postMessage() {} },
      start: (t) => starts.push(t),
    }
  }
  class Context {
    currentTime = 1
    destination = { maxChannelCount: 2 }
    audioWorklet = { addModule: async () => {} }
    sampleRate = 48000
    resume() {}
    createGain = node
    createOscillator = node
    createConvolver = node
    createDelay = node
    createChannelMerger = node
    createBuffer = (n, len) => ({ getChannelData: () => new Float32Array(len) })
  }
  vi.stubGlobal('AudioContext', Context)
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      constructor() {
        return node()
      }
    },
  )
  let e = new Engine(),
    c = defaults()
  await e.start(c)
  for (let i = 0; i < 5000; i++) {
    let a = pure()
    a[2] = i % 12
    e.update(c, a, null)
  }
  expect(starts).toHaveLength(32)
  expect(new Set(starts).size).toBe(1)
  e.panic()
  expect(e.master.gain.value).toBe(0)
  e.panic()
  e.update(c, pure(), null)
  expect(e.master.gain.value).toBe(c.volume)
  vi.unstubAllGlobals()
})
it('IndexedDB salva, reabre e valida', async () => {
  let c = defaults()
  expect(c).toMatchObject({ width: 8, length: 8, height: 3.5 })
  c.width = c.length = 14
  c.f0 = 111
  await storage(c)
  expect(validate(await storage())).toEqual(c)
  c.fields[0].max = 99
  expect(() => validate(c)).toThrow()
})
it('funde câmeras, conserva ID e perde confiança sob oclusão', () => {
  let c = defaults()
  c.cameras.push({ ...c.cameras[0], id: '1', x: 1 })
  let t = new Fusion(c)
  t.push({ people: [pose(person())] }, 0)
  t.push({ camera: 1, people: [pose(person(4, -1))] }, 20)
  expect(t.read(30)).toHaveLength(1)
  expect(t.read(900)[0].joints.hip[3]).toBeLessThan(0.5)
  t.push({ people: [pose(person())] }, 910)
  expect(t.read(920)[0].id).toBe(1)
  expect(t.read(2500)).toHaveLength(0)
})
it('reconecta WebSocket e respeita stop', () => {
  vi.useFakeTimers()
  let count = 0
  vi.stubGlobal(
    'WebSocket',
    class {
      constructor() {
        count++
      }
      close() {
        this.onclose()
      }
    },
  )
  let t = new WebSocketTrackingProvider()
  t.start(() => {}, defaults())
  t.socket.close()
  vi.advanceTimersByTime(1500)
  expect(count).toBe(2)
  t.stop()
  vi.advanceTimersByTime(2000)
  expect(count).toBe(2)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
it('estabilidade numérica em oito horas simuladas', () => {
  let c = defaults(),
    a = pure(),
    target = sum(c, [pose(person(1, c.fields[0].x, c.fields[0].z))]).values
  for (let i = 0; i < 8 * 3600 * 40; i++) evolve(a, target, c, 0.025)
  expect(a).toEqual(target)
})
import { handFrame, applyHands, checkHandModel } from './hands'
it('mãos sem rosto ou quadril controlam o visitante e soltam após oclusão', () => {
  const c = defaults(),
    v = person(),
    fusion = new Fusion(c)
  const points = Array.from({ length: 21 }, () => ({ x: 0.75, y: 0.1 }))
  points[5] = { x: 0.85, y: 0.1 }
  points[17] = { x: 0.65, y: 0.1 }
  const frame = handFrame(
    { landmarks: [points], handedness: [[{ categoryName: 'Right' }]] },
    c,
  )
  expect(Object.keys(frame.people[0].joints)).toEqual(['leftHand'])
  fusion.push(frame, 1000)
  const visitor = applyHands(v, fusion.read(1000), c)
  expect(visitor.left[1]).toBeGreaterThan(2)
  expect(visitor.right).toEqual(v.right)
  expect(visitor.z).toBe(v.z)
  expect(applyHands(v, fusion.read(2400), c)).toEqual(v)
})
it('Installation usa apenas mãos para todos os campos', () => {
  const c = defaults(),
    p = pose(person(1, c.fields[0].x, c.fields[0].z))
  delete p.joints.leftHand
  delete p.joints.rightHand
  expect(sum(c, [p], true).values).toEqual(pure())
  p.joints.rightHand = [c.fields[0].x, 0.01, c.fields[0].z, 1]
  expect(sum(c, [p], true).values[1]).toBeGreaterThan(7)
})
it('rejeita o modelo corporal no importador das mãos', () => {
  expect(() =>
    checkHandModel(new TextEncoder().encode('pose_detector.tflite').buffer),
  ).toThrow()
})
