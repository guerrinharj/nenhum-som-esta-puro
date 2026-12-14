import { handFrame, loadHandModel } from './hands'
import { pose, person, clamp } from './core'
export class TrackingProvider {
  closed = false
  timer: number
  status = 'Desligado'
  stop() {
    this.closed = true
    clearTimeout(this.timer)
    this.status = 'Desligado'
  }
}
export class VirtualTrackingProvider extends TrackingProvider {
  read(people) {
    return people.map(pose)
  }
}
export class MockTrackingProvider extends TrackingProvider {
  start(send) {
    let loop = () => {
      let p = person(1, 2 * Math.sin(performance.now() / 1600), 0)
      p.left[1] = 1.98
      send({ people: [pose(p)] })
      this.timer = setTimeout(loop, 50)
    }
    this.status = 'Mock • 20 Hz'
    loop()
  }
}
export class RecordedTrackingProvider extends TrackingProvider {
  start(send, c, frames) {
    if (!frames.length) throw Error('Sem registros')
    let i = 0
    let loop = () => {
      send({ ...frames[i], timestamp: Date.now() })
      i = (i + 1) % frames.length
      this.timer = setTimeout(loop, 50)
    }
    this.status = 'Replay'
    loop()
  }
}
export class WebSocketTrackingProvider extends TrackingProvider {
  socket: WebSocket
  start(send, c) {
    if (!/^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(c.url))
      throw Error('Use WebSocket local')
    let connect = () => {
      if (this.closed) return
      this.status = 'Conectando'
      let s = (this.socket = new WebSocket(c.url))
      s.onopen = () => (this.status = 'Conectado')
      s.onmessage = (e) => {
        try {
          send(JSON.parse(e.data))
          this.status = 'Conectado'
        } catch {
          this.status = 'Quadro inválido'
        }
      }
      s.onclose = () => {
        if (!this.closed) {
          this.status = 'Reconectando'
          this.timer = setTimeout(connect, 1200)
        }
      }
    }
    connect()
  }
  stop() {
    super.stop()
    this.socket?.close()
  }
}
export class DepthCameraTrackingProvider extends WebSocketTrackingProvider {}
export class WebcamTrackingProvider extends TrackingProvider {
  stream: MediaStream
  model: import('@mediapipe/tasks-vision').HandLandmarker
  abort = new AbortController()
  async start(send, c) {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error('Câmera indisponível • use localhost')
    this.status = 'Carregando modelo de mãos'
    const [{ FilesetResolver, HandLandmarker }, modelAssetBuffer] =
      await Promise.all([
        import('@mediapipe/tasks-vision'),
        loadHandModel(this.abort.signal),
      ])
    if (this.closed) return
    const model = await HandLandmarker.createFromOptions(
      await FilesetResolver.forVisionTasks('/wasm'),
      {
        baseOptions: { modelAssetBuffer },
        runningMode: 'VIDEO',
        numHands: 2,
      },
    )
    if (this.closed) return model.close()
    this.model = model
    let video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    let connect = async () => {
      if (this.closed) return
      try {
        this.status = 'Aguardando permissão da câmera'
        let stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 },
          audio: false,
        })
        if (this.closed) return stream.getTracks().forEach((t) => t.stop())
        video.srcObject = this.stream = stream
        await video.play()
        if (this.closed) return
        let last = -1
        const tick = () => {
          if (this.closed) return
          if (!stream.active) {
            this.status = 'Reconectando'
            this.timer = setTimeout(connect, 1500)
            return
          }
          if (video.readyState >= 2 && video.currentTime !== last) {
            last = video.currentTime
            try {
              const frame = handFrame(
                model.detectForVideo(video, performance.now()),
                c,
              )
              this.status =
                'Câmera ligada • ' +
                (frame.people.length === 1
                  ? '1 mão'
                  : frame.people.length + ' mãos')
              send(frame)
            } catch (e) {
              this.stop()
              this.status = 'Falha no tracking • tente novamente'
              return
            }
          }
          this.timer = setTimeout(tick, 40)
        }
        tick()
      } catch (e) {
        this.stream?.getTracks().forEach((t) => t.stop())
        if (this.closed) return
        this.status =
          e.name === 'NotAllowedError'
            ? 'Câmera bloqueada • permita no navegador'
            : 'Câmera indisponível'
        if (e.name === 'NotReadableError')
          this.timer = setTimeout(connect, 3000)
      }
    }
    await connect()
  }
  stop() {
    super.stop()
    this.abort.abort()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.model?.close()
  }
}
export class Fusion {
  tracks: {
    id: number
    time: number
    center: number[]
    sources: Map<
      string,
      { id: string | number; joints: Record<string, number[]>; time: number }
    >
  }[] = []
  serial = 0
  latency = 0
  last = 0
  constructor(public c: import('./core').Project) {}
  push(frame, now = Date.now()) {
    let camera = String(frame.camera ?? 0),
      cal = this.c.cameras.find((k) => k.id === camera)
    if (!cal) return
    let taken = new Set(),
      a = (cal.yaw * Math.PI) / 180,
      u = Math.cos(a),
      v = Math.sin(a)
    for (let p of frame.people) {
      let joints: Record<string, number[]> = {}
      for (let [k, pt] of Object.entries(p.joints)) {
        if (!Array.isArray(pt) || pt.length < 3 || !pt.every(Number.isFinite))
          continue
        let [x, y, z, q = 1] = pt
        joints[k] = [
          cal.x + cal.gain * (x * u - z * v),
          cal.y + y * cal.gain,
          cal.z + cal.gain * (x * v + z * u),
          clamp(q),
        ]
      }
      const center = joints.hip ?? joints.leftHand ?? joints.rightHand
      if (!center) continue
      const handOnly = !joints.hip
      let track,
        best = Infinity
      for (let t of this.tracks) {
        if (taken.has(t) || now - t.time > 1300) continue
        let same = t.sources.get(camera),
          dist = Math.hypot(
            ...center.slice(0, 3).map((x, i) => x - t.center[i]),
          )
        if (handOnly && same) {
          const side = joints.leftHand ? 'leftHand' : 'rightHand'
          if (!same.joints[side]) continue
          if (dist < best) {
            track = t
            best = dist
          }
          continue
        }
        let known = same && p.id != null && same.id === p.id
        if (same && p.id != null && !known && now - same.time < 300) continue
        if (
          dist < (known ? 2 : same ? 1 : 0.55) &&
          dist - (known ? 2 : 0) < best
        ) {
          track = t
          best = dist - (known ? 2 : 0)
        }
      }
      if (!track) {
        track = { id: ++this.serial, sources: new Map() }
        this.tracks.push(track)
      }
      taken.add(track)
      track.center = center
      track.time = now
      track.sources.set(camera, { id: p.id, joints, time: now })
    }
    this.latency = Math.max(0, now - (frame.timestamp || now))
    this.last = now
  }
  read(now = Date.now()) {
    this.tracks = this.tracks.filter((t) => now - t.time < 1300)
    return this.tracks.map((t) => {
      let joints: Record<string, number[]> = {}
      for (let s of t.sources.values())
        for (let [k, [x, y, z, q]] of Object.entries(s.joints)) {
          let confidence = q * clamp((1300 - now + s.time) / 1050)
          if (!joints[k] || confidence > joints[k][3])
            joints[k] = [x, y, z, confidence]
        }
      return { id: t.id, timestamp: t.time, joints }
    })
  }
}
