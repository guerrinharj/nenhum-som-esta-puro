import { normalize, seq, clamp, hz } from './core'
import type { Project } from './core'
export class Engine {
  ctx: AudioContext & { setSinkId?: (id: string) => Promise<void> }
  guard: AudioWorkletNode
  dry: GainNode
  master: GainNode
  wet: GainNode
  con: ConvolverNode
  merger: ChannelMergerNode
  token: symbol
  limit: number
  bank: { o: OscillatorNode; g: GainNode }[]
  routes: { gain: GainNode; delay: DelayNode }[]
  private goals = new WeakMap<AudioParam, number>()
  private ramp(param: AudioParam, v: number, t = 0.025) {
    if (this.goals.get(param) === v) return
    this.goals.set(param, v)
    param.setTargetAtTime(v, this.ctx.currentTime, t)
  }
  meter = { peak: 0, rms: 0, clip: false, limiting: false }
  mute = false
  solo = 0
  async start(cfg: Project) {
    if (this.ctx) return this.ctx.resume()
    let c = (this.ctx = new AudioContext())
    try {
      await c.resume()
      await c.audioWorklet.addModule('/guard.js')
      const bus = c.createGain(),
        master = (this.master = c.createGain()),
        dry = (this.dry = c.createGain()),
        wet = (this.wet = c.createGain()),
        con = (this.con = c.createConvolver())
      master.gain.value = wet.gain.value = 0
      bus.connect(dry).connect(master)
      bus.connect(con).connect(wet).connect(master)
      this.guard = new AudioWorkletNode(c, 'guard', { outputChannelCount: [1] })
      this.guard.port.onmessage = (e) => (this.meter = e.data)
      master.connect(this.guard)
      let start = c.currentTime + 0.05
      this.bank = seq(32, (i) => {
        let o = c.createOscillator(),
          g = c.createGain()
        g.gain.value = 0
        o.frequency.value = hz(i + 1, cfg.f0)
        o.connect(g).connect(bus)
        o.start(start)
        return { o, g }
      })
      this.routes = seq(4, () => {
        let delay = c.createDelay(0.2),
          gain = c.createGain()
        this.guard.connect(delay).connect(gain)
        return { delay, gain }
      })
      this.route(cfg)
      await this.acoustics(cfg)
    } catch (e) {
      await c.close()
      this.ctx = null
      this.routes = null
      this.master = null
      this.con = null
      throw e
    }
  }
  route(cfg: Project) {
    if (!this.routes) return
    let c = this.ctx,
      d = c.destination
    if (d.maxChannelCount < 4) cfg.quad = false
    let n = cfg.quad ? 4 : 2
    this.merger?.disconnect()
    d.channelCount = n
    d.channelInterpretation = 'discrete'
    this.merger = c.createChannelMerger(n)
    this.routes.forEach(({ gain }, i) => {
      gain.disconnect()
      if (i < n)
        gain.connect(this.merger, 0, cfg.quad ? cfg.outputs[i].channel - 1 : i)
    })
    this.merger.connect(d)
  }
  async acoustics(cfg: Project) {
    if (!this.con) return
    let c = this.ctx,
      token = (this.token = Symbol())
    let b
    if (cfg.ir) {
      b = await c.decodeAudioData(await (await fetch(cfg.ir)).arrayBuffer())
      if (![1, 2, 4].includes(b.numberOfChannels))
        throw Error('WAV precisa de 1, 2 ou 4 canais')
    } else {
      let sr = c.sampleRate,
        p = Math.round((cfg.pre * sr) / 1000)
      b = c.createBuffer(1, p + Math.ceil(sr * cfg.rt), sr)
      let data = b.getChannelData(0),
        last = 0
      for (let i = p; i < data.length; i++) {
        last = last * cfg.damping + (1 - cfg.damping) * (Math.random() * 2 - 1)
        data[i] = last * Math.exp((-6.908 * (i - p)) / sr / cfg.rt)
      }
      for (let t of [0.007, 0.013, 0.019, 0.031])
        data[p + Math.floor(t * sr)] += cfg.early * 6
    }
    if (token === this.token) this.con.buffer = b
  }
  update(cfg, a, p) {
    if (!this.routes) return
    let amps = normalize(a)
    this.bank.forEach(({ o, g }, i) => {
      let f = hz(i + 1, cfg.f0)
      this.ramp(o.frequency, Math.min(f, this.ctx.sampleRate / 2))
      this.ramp(g.gain, f >= this.ctx.sampleRate / 2 ? 0 : amps[i])
    })
    if (this.limit !== cfg.ceiling)
      this.guard.port.postMessage((this.limit = cfg.ceiling))
    this.ramp(
      this.master.gain,
      this.mute ? 0 : cfg.volume,
      this.mute ? 0.003 : 0.15,
    )
    let mix = cfg.bypass ? 0 : cfg.wet
    this.ramp(this.wet.gain, mix)
    this.ramp(this.dry.gain, 1 - mix)
    let pan = p ? clamp((2 * p.x) / cfg.width, -1, 1) * Math.cos(p.yaw) : 0
    this.routes.forEach(({ gain, delay }, i) => {
      let r = cfg.outputs[i]
      this.ramp(delay.delayTime, r.ms / 1000)
      this.ramp(
        gain.gain,
        this.mute || (this.solo && this.solo !== i + 1)
          ? 0
          : r.level *
              (cfg.quad || this.solo
                ? 1
                : Math.sqrt(0.68 + (i ? 1 : -1) * pan * 0.3)),
        this.mute ? 0.003 : 0.025,
      )
    })
  }
  panic() {
    this.mute = !this.mute
    if (this.master && this.mute) {
      this.ramp(this.master.gain, 0, 0.003)
      this.routes?.forEach(({ gain }) => this.ramp(gain.gain, 0, 0.003))
    }
  }
}
