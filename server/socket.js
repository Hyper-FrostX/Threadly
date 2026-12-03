import { Server } from 'socket.io'
import { env } from './config/env.js'
import { corsOptions } from './config/cors.js'
import { authenticate, cookieToken } from './services/sessionService.js'
import { bindRealtime, isOnline, sessionRoom, userRoom } from './services/realtime.js'
import { publishPresence, publishTyping, sendMessage } from './services/messageService.js'
import { httpError } from './utils/httpError.js'
import { Session } from './models/index.js'

export function attachSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: corsOptions, maxHttpBufferSize: 16_384,
    allowRequest: (req, callback) => callback(null, !req.headers.origin || env.clientUrls.includes(req.headers.origin)),
  })
  bindRealtime(io)
  const limits = new Map()
  const trim = setInterval(() => {
    for (const [key, bucket] of limits) if (bucket.until <= Date.now()) limits.delete(key)
  }, 60_000)
  trim.unref()
  httpServer.on('close', () => clearInterval(trim))

  function rateLimit(key, maximum, duration) {
    const now = Date.now()
    const bucket = limits.get(key)
    if (!bucket || bucket.until <= now) limits.set(key, { count: 1, until: now + duration })
    else if (++bucket.count > maximum) throw httpError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.')
  }

  io.use(async (socket, next) => {
    try {
      rateLimit('connect:' + socket.handshake.address, 120, 60_000)
      const token = typeof socket.handshake.auth.token === 'string' ? socket.handshake.auth.token : cookieToken(socket.request.headers.cookie)
      socket.data.auth = await authenticate(token)
      next()
    } catch {
      next(new Error('Sign in to connect.'))
    }
  })

  const report = (promise) => promise.catch(() => console.error('Presence update failed'))
  io.on('connection', (socket) => {
    const { userId, sessionId, expiresAt } = socket.data.auth
    const wasOnline = isOnline(userId)
    socket.join([userRoom(userId), sessionRoom(sessionId)])
    if (!wasOnline) report(publishPresence(userId, true))

    // Reauthenticate long-lived connections and cap the timer to Node's interval range.
    const timer = setInterval(() => {
      if (expiresAt <= new Date()) socket.disconnect(true)
    }, 10_000)
    timer.unref()
    socket.on('disconnect', () => {
      clearInterval(timer)
      if (!isOnline(userId)) report(publishPresence(userId, false))
    })

    const handle = (event, maximum, duration, operation) => {
      socket.on(event, async (payload, acknowledge) => {
        const reply = typeof acknowledge === 'function' ? acknowledge : () => {}
        try {
          if (expiresAt <= new Date() || !await Session.exists({ _id: sessionId, userId })) {
            socket.disconnect(true)
            throw httpError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
          }
          rateLimit(event + ':' + userId, maximum, duration)
          reply({ ok: true, data: await operation(payload) })
        } catch (error) {
          if (!error.status) console.error('Socket request failed', error.name, error.code || '')
          reply({ ok: false, code: error.status ? error.code : 'REQUEST_ERROR', message: error.status ? error.message : 'The server could not complete the request.' })
        }
      })
    }
    handle('message:send', 30, 10_000, (input) => sendMessage(userId, input))
    handle('message:typing', 40, 10_000, (input) => publishTyping(userId, socket.id, input))
  })
  return io
}
