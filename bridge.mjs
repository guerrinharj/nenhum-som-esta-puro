import { WebSocketServer } from 'ws'
import { createInterface } from 'node:readline'
const server = new WebSocketServer({
  host: '127.0.0.1',
  port: 8765,
  verifyClient: ({ origin }) =>
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin),
})
createInterface({ input: process.stdin }).on('line', (line) => {
  try {
    if (!Array.isArray(JSON.parse(line).people)) return
    for (let client of server.clients)
      if (client.readyState === 1 && !client.bufferedAmount) client.send(line)
  } catch {
    console.error('JSON inválido')
  }
})
