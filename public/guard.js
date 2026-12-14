class Guard extends AudioWorkletProcessor {
  constructor() {
    super()
    this.limit = 0.65
    this.gain = 1
    this.count = this.sum = this.peak = 0
    this.port.onmessage = (e) => (this.limit = e.data)
  }
  process([input], [out]) {
    let a = input[0],
      b = out[0]
    if (!a) return true
    for (let i = 0; i < b.length; i++) {
      let x = Number.isFinite(a[i]) ? a[i] : 0
      this.gain = Math.min(
        this.gain + 0.00002,
        this.limit / (Math.abs(x) || 1e-9),
        1,
      )
      b[i] = x * this.gain
      this.sum += b[i] * b[i]
      this.peak = Math.max(this.peak, Math.abs(b[i]))
      if (Math.abs(x) >= 1) this.clip = true
    }
    this.count += b.length
    if (this.count >= sampleRate / 12) {
      this.port.postMessage({
        peak: this.peak,
        rms: Math.sqrt(this.sum / this.count),
        clip: !!this.clip,
        limiting: this.gain < 0.999,
      })
      this.count = this.sum = this.peak = 0
      this.clip = false
    }
    return true
  }
}
registerProcessor('guard', Guard)
