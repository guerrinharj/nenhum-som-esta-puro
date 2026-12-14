import { clamp } from './core'
import { handURL } from './hand-url.mjs'

export async function cachedHandModel() {
  return globalThis.caches
    ?.match('/hand.task')
    .then((r) => r?.arrayBuffer())
    .catch(() => undefined)
}
export function checkHandModel(bytes: ArrayBuffer) {
  const header = new TextDecoder().decode(bytes.slice(0, 256))
  if (
    !header.includes('hand_detector.tflite') &&
    !header.includes('hand_landmarks_detector.tflite')
  )
    throw Error('Selecione o arquivo hand_landmarker.task do MediaPipe.')
  return new Uint8Array(bytes)
}
export async function cacheHandModel(bytes: ArrayBuffer) {
  checkHandModel(bytes)
  const cache = await caches.open('nenhum-hand-v1')
  await cache.put('/hand.task', new Response(bytes))
}
export async function loadHandModel(signal: AbortSignal) {
  const cached = await cachedHandModel()
  if (cached) return checkHandModel(cached)
  if (
    import.meta.env.DEV ||
    (await (await fetch('/offline.json', { signal })).json()).includes(
      'hand.task',
    )
  ) {
    const local = await fetch('/hand.task', { signal })
    if (local.ok && !local.headers.get('content-type')?.includes('html'))
      return checkHandModel(await local.arrayBuffer())
  }
  try {
    const response = await fetch(handURL, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok) throw Error()
    const bytes = await response.arrayBuffer()
    const model = checkHandModel(bytes)
    await cacheHandModel(bytes).catch(() => {})
    return model
  } catch {
    throw Error(
      'Modelo de mãos indisponível. Importe hand_landmarker.task em Menu → Tracking.',
    )
  }
}

// The apparent palm width controls reach. It is not a metric depth reading.
export function handFrame(result, c) {
  const seen = new Set()
  const people = result.landmarks.map((landmarks, i) => {
    const palm = [0, 5, 9, 13, 17].map((n) => landmarks[n])
    const x = palm.reduce((sum, p) => sum + p.x, 0) / 5
    const y = palm.reduce((sum, p) => sum + p.y, 0) / 5
    const width = Math.hypot(
      landmarks[5].x - landmarks[17].x,
      landmarks[5].y - landmarks[17].y,
    )
    const reach = clamp((width - 0.055) / 0.19)
    const horizontal = (c.mirror ? 1 - x : x) - 0.5
    let side =
      result.handedness[i]?.[0]?.categoryName === 'Left'
        ? 'rightHand'
        : 'leftHand'
    if (seen.has(side)) side = side === 'leftHand' ? 'rightHand' : 'leftHand'
    seen.add(side)
    return {
      joints: {
        [side]: [
          horizontal * c.width,
          clamp(1 - y) * c.height,
          (0.5 - reach) * c.length,
          1,
        ],
      },
    }
  })
  return { people, timestamp: Date.now() }
}

export function applyHands(visitor, tracks, c) {
  const result = { ...visitor }
  const used = new Set()
  for (const track of tracks) {
    for (const side of ['left', 'right']) {
      const pt = track.joints[side + 'Hand']
      if (!pt || used.has(side)) continue
      used.add(side)
      const [x, y, z, confidence] = pt
      const target = [
        clamp((1.65 * x) / c.width, -0.9, 0.9),
        clamp(0.65 + (1.65 * y) / c.height, 0.65, 2.2),
        clamp(0.59 - (0.62 * z) / c.length, 0.25, 0.91),
      ]
      result[side] = target.map(
        (v, i) => visitor[side][i] + (v - visitor[side][i]) * confidence,
      )
    }
  }
  return result
}
