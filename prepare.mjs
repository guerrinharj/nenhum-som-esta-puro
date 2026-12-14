import { handURL } from './hand-url.mjs'
import { cpSync, existsSync, writeFileSync } from 'node:fs'
cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'public/wasm', {
  recursive: true,
})
if (process.argv.includes('--model') && !existsSync('public/hand.task')) {
  const r = await fetch(handURL)
  if (!r.ok) throw Error(r.statusText)
  writeFileSync('public/hand.task', new Uint8Array(await r.arrayBuffer()))
}
