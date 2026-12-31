import { createServer } from 'node:http'
import { ARRIVALS, STATUS, weatherReply } from '../flows/live.ts'

/**
 * Weather and trains for the explorer, answered on this computer with the same sample replies as the flows.
 * The explored app is built to ask here, so a run never reaches the real services.
 */
const HEADERS = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' }

/** The reply for one address, or null when the app has no business asking for it. */
function reply(url) {
  if (url.pathname === '/v1/forecast') return weatherReply()
  const [, root, line, kind] = url.pathname.split('/')
  if (root !== 'Line') return null
  if (kind === 'Status') return STATUS
  return kind === 'Arrivals' ? (ARRIVALS[line] ?? null) : null
}

/** Starts answering on `port`, on this computer only. */
export function serveLive(port) {
  const server = createServer((request, response) => {
    const body = reply(new URL(request.url ?? '/', 'http://127.0.0.1'))
    response.writeHead(body ? 200 : 404, { ...HEADERS, 'content-type': 'application/json' })
    response.end(JSON.stringify(body ?? { message: 'Not a sample address' }))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}
