export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b))
export const seq = <T>(n: number, f: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => f(i))
export type Project = ReturnType<typeof defaults>
export const pure = () => seq(32, (i) => +!i)
export const hz = (n, f = 110) => n * f
export function note(h) {
  let m = 69 + 12 * Math.log2(h / 440),
    k = Math.round(m)
  return (
    'C C# D D# E F F# G G# A A# B'.split(' ')[k % 12] +
    (Math.floor(k / 12) - 1) +
    ' ' +
    (m >= k ? '+' : '') +
    Math.round((m - k) * 100) +
    '¢'
  )
}
export const defaults = () => ({
  width: 8,
  length: 8,
  height: 3.5,
  f0: 110,
  limit: 48,
  volume: 0.065,
  ceiling: 0.65,
  rt: 2.4,
  pre: 25,
  wet: 0.25,
  damping: 0.6,
  early: 0.35,
  bypass: false,
  ir: '',
  line: 2,
  span: 0.96,
  ink: 1,
  rings: 2,
  scale: 20,
  marks: true,
  volumes: false,
  bones: false,
  quad: false,
  outputs: seq(4, (i) => ({ channel: i + 1, level: 1, ms: 0 })),
  source: 'Webcam',
  url: 'ws://127.0.0.1:8765',
  cameras: [
    {
      id: '0',
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      gain: 1,
      mountX: 0,
      mountZ: 3.75,
      mountY: 2.4,
      heading: 0,
      range: 7.5,
      fov: 85,
    },
  ],
  mirror: true,
  presets: {
    PURE: [],
    MAJOR: [4, 5, 6],
    DOMINANT: [4, 5, 6, 7],
    EXTENDED: [4, 5, 6, 7, 9, 11, 13],
    METALLIC: [17, 19, 23, 27, 31],
    'FULL SPECTRUM': seq(31, (i) => i + 2),
  },
  fields: seq(31, (i) => {
    const n = i + 2,
      floor = n <= 8,
      wall = n > 8 && n <= 16,
      j = n - 17
    let [x, z] = floor
      ? [
          [-2.3, -2.1],
          [0, -2.3],
          [2.3, -2.1],
          [-1.4, 0.09],
          [1.4, 0.09],
          [-2.6, 2.3],
          [2.6, 2.3],
        ][i]
      : wall
        ? [
            [-4, -2.3],
            [-4, 0],
            [-4, 2.3],
            [4, -2.3],
            [4, 0],
            [4, 2.3],
            [-1.7, 4],
            [1.7, 4],
          ][n - 9]
        : [((j % 4) - 1.5) * 2, (Math.floor(j / 4) - 1.5) * 2]
    return {
      id: 'F' + n,
      n,
      x,
      z,
      y: floor ? 0 : wall ? 1.45 : 3.5,
      surface: floor
        ? 'floor'
        : wall
          ? x === -4
            ? 'left'
            : x === 4
              ? 'right'
              : 'back'
          : 'ceiling',
      shape: wall ? 'sphere' : 'cylinder',
      r: floor ? 0.9 : wall ? 0.66 : 1.29,
      w: 3,
      d: 3,
      h: floor ? 0.55 : wall ? 1 : 1.94,
      max: 8,
      curve: 1,
      smooth: 0.04,
      attack: 0.09,
      release: 0.35,
      joint: floor ? 'feet' : wall ? 'arms' : 'hands',
      enabled: true,
      visible: true,
    }
  }),
})
export const person = (id = 1, x = 0, z = 2.65) => ({
  id,
  x,
  z,
  yaw: 0,
  bend: 0,
  left: [-0.29, 1.34, 0.57],
  right: [0.29, 1.34, 0.57],
  mode: 'Manual',
  target: null,
  step: 0,
})
export function pose(p) {
  const joints: Record<string, number[]> = {},
    a = p.yaw,
    c = Math.cos(a),
    s = Math.sin(a),
    b = p.bend
  function put(k, x, y, z = 0) {
    joints[k] = [p.x + c * x - s * z, y, p.z - s * x - c * z, 1]
  }
  put('hip', 0, 0.94 - b)
  put('head', 0, 1.68 - b, b * 0.6)
  put('body', 0, 1.25 - b, b * 0.4)
  for (let side of ['left', 'right']) {
    let sign = side === 'left' ? -1 : 1,
      [x, y, z] = p[side],
      stride = sign * p.step
    put(side + 'Shoulder', sign * 0.195, 1.45 - b, b * 0.45)
    put(side + 'Hand', x, y - b, z)
    put(
      side + 'Elbow',
      (x + sign * 0.25) / 2,
      (y + 1.45) / 2 - b - 0.06,
      z * 0.5 - 0.09 + b * 0.2,
    )
    put(side + 'Knee', sign * 0.11, 0.5 - b * 0.45, b + 0.035 + stride * 0.45)
    put(side + 'Foot', sign * 0.135, 0.075 + Math.max(0, stride) * 0.3, stride)
  }
  return { id: p.id, joints, timestamp: Date.now() }
}
export function response(f, [x, y, z, q = 1]) {
  x -= f.x
  y -= f.y
  z -= f.z
  if (f.surface === 'ceiling') y = -y
  if (f.surface === 'left') [x, y] = [y, x]
  if (f.surface === 'right') [x, y] = [y, -x]
  if (f.surface === 'back') [y, z] = [-z, y]
  if (f.surface === 'front') [y, z] = [z, y]
  const rho = Math.hypot(x, z) / f.r
  const dist =
    f.shape === 'sphere'
      ? Math.hypot(x, y, z) / f.r
      : Math.max(
          f.shape === 'cylinder'
            ? rho
            : Math.max((Math.abs(x) * 2) / f.w, (Math.abs(z) * 2) / f.d),
          y < 0 ? 1 : y / f.h,
        )
  return f.max * clamp(q) * clamp(1 - dist) ** f.curve
}
export function sum(cfg: Project, people, handsOnly = false) {
  let values = pure(),
    detail = Object.create(null)
  for (let p of people) {
    let contributions = (detail[p.id] = pure().fill(0))
    for (let f of cfg.fields)
      if (f.enabled) {
        for (let side of ['left', 'right']) {
          let names = {
            feet: ['Foot'],
            hands: ['Hand'],
            arms: ['Hand', 'Elbow'],
            knees: ['Knee'],
            shoulders: ['Shoulder'],
          }[f.joint]
          if (handsOnly && f.joint !== 'leftHand' && f.joint !== 'rightHand')
            names = ['Hand']
          let pts = names
            ? names.map((k) => p.joints[side + k])
            : side === 'left'
              ? [p.joints[f.joint]]
              : []
          let v = Math.max(
            0,
            ...pts.filter(Boolean).map((pt) => response(f, pt)),
          )
          contributions[f.n - 1] += v
          values[f.n - 1] = Math.min(cfg.limit, values[f.n - 1] + v)
        }
      }
  }
  return { values, detail }
}
export function evolve(
  a: number[],
  target: number[],
  cfg: Project,
  dt: number,
) {
  for (let f of cfg.fields) {
    let i = f.n - 1,
      d = target[i] - a[i]
    a[i] =
      Math.abs(d) < 0.00005
        ? target[i]
        : a[i] +
          d * (1 - Math.exp(-dt / (f.smooth + (d > 0 ? f.attack : f.release))))
  }
  return a
}
export function normalize(a) {
  const energy = Math.hypot(...a)
  return a.map((x) => (x * 0.7) / energy)
}
let basis: Float32Array[] = []
let size = 0
export function wave(a: number[], N = 3072) {
  if (size !== N) {
    basis = []
    size = N
  }
  let out = new Float32Array(N + 1),
    peak = 0
  for (let j = 0; j < a.length; j++)
    if (a[j]) {
      if (!basis[j]) {
        basis[j] = new Float32Array(N + 1)
        for (let i = 0; i <= N; i++)
          basis[j][i] = Math.sin((6 * Math.PI * (j + 1) * i) / N)
      }
      for (let i = 0; i <= N; i++) out[i] += a[j] * basis[j][i]
    }
  for (let x of out) peak = Math.max(peak, Math.abs(x))
  return out.map((x) => x / peak)
}
export function draw(canvas, { a, line, span }) {
  let g = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  g.fillStyle = 'black'
  g.fillRect(0, 0, w, h)
  g.beginPath()
  let v = wave(a, Math.max(3072, w))
  v.forEach((x, i) =>
    g.lineTo(
      w * ((1 - span) / 2 + (span * i) / (v.length - 1)),
      h * (0.5 - 0.395 * x),
    ),
  )
  g.strokeStyle = 'white'
  g.lineWidth = (line * w) / 1920
  g.stroke()
}
